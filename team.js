import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './datenbank.js';

const ableiten = promisify(scrypt);
const scryptOptionen = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const sitzungsDauer = 8 * 60 * 60;
const platzhalterHash = randomBytes(16).toString('hex') + ':' + randomBytes(64).toString('hex');

export const rollen = new Map([
  ['admin', 'Admin'],
  ['preise', 'Preise bearbeiten'],
  ['lesen', 'Nur lesen'],
]);

export function gueltigerName(name) {
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(name);
}

export function gueltigesPasswort(passwort) {
  return passwort.length >= 12 && passwort.length <= 128;
}

async function passwortHash(passwort) {
  const salz = randomBytes(16).toString('hex');
  const hash = await ableiten(passwort, salz, 64, scryptOptionen);
  return salz + ':' + hash.toString('hex');
}

async function pruefePasswort(passwort, gespeichert) {
  const [salz, hash] = gespeichert.split(':');
  const eingabe = await ableiten(passwort, salz, 64, scryptOptionen);
  return timingSafeEqual(eingabe, Buffer.from(hash, 'hex'));
}

const kontoSuchen = db.prepare('SELECT name, passwort, rolle FROM konten WHERE name = ?');
const kontoEinfuegen = db.prepare(`
  INSERT OR IGNORE INTO konten (name, passwort, rolle)
  SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM konten WHERE name = ? AND rolle = 'admin')
`);
const kontoListe = db.prepare('SELECT name, rolle FROM konten ORDER BY name');
const adminVorhanden = db.prepare("SELECT 1 FROM konten WHERE rolle = 'admin' LIMIT 1");
const tokenHash = token => createHash('sha256').update(token).digest('hex');

export async function erstelleErstenAdmin(name, passwort) {
  if (adminVorhanden.get()) return;
  if (!gueltigerName(name) || !gueltigesPasswort(passwort)) {
    throw new Error('Lege DASHBOARD_ADMIN_USER und DASHBOARD_ADMIN_PASSWORD (12–128 Zeichen) in .env fest.');
  }

  const hash = await passwortHash(passwort);
  db.prepare(`
    INSERT INTO konten (name, passwort, rolle)
    SELECT ?, ?, 'admin' WHERE NOT EXISTS (SELECT 1 FROM konten WHERE rolle = 'admin')
  `).run(name, hash);
}

export async function stelleAdminWiederHer(kennung, name, passwort) {
  if (!kennung) return;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(kennung)) {
    throw new Error('DASHBOARD_ADMIN_RESET_ID darf nur Buchstaben, Zahlen, Unterstrich und Bindestrich enthalten.');
  }

  db.exec('CREATE TABLE IF NOT EXISTS admin_resets (kennung TEXT PRIMARY KEY) STRICT');
  const verarbeitet = db.prepare('SELECT 1 FROM admin_resets WHERE kennung = ?');
  if (verarbeitet.get(kennung)) return;
  if (!gueltigesPasswort(passwort)) {
    throw new Error('Setze für die Admin-Wiederherstellung ein neues Passwort mit 12 bis 128 Zeichen.');
  }

  const hash = await passwortHash(passwort);
  db.exec('BEGIN IMMEDIATE');
  try {
    if (verarbeitet.get(kennung)) {
      db.exec('COMMIT');
      return;
    }
    const admins = db.prepare("SELECT name FROM konten WHERE rolle = 'admin' ORDER BY name").all();
    const ziel = admins.find(konto => konto.name === name) ?? (admins.length === 1 ? admins[0] : null);
    if (!ziel) throw new Error('Setze DASHBOARD_ADMIN_USER auf den Benutzernamen eines vorhandenen Admin-Kontos.');

    db.prepare('UPDATE konten SET passwort = ? WHERE name = ?').run(hash, ziel.name);
    db.prepare('DELETE FROM sitzungen WHERE name = ?').run(ziel.name);
    db.prepare('INSERT INTO admin_resets (kennung) VALUES (?)').run(kennung);
    db.exec('COMMIT');
    return ziel.name;
  } catch (fehler) {
    db.exec('ROLLBACK');
    throw fehler;
  }
}

export async function erstelleKonto(admin, name, passwort, rolle) {
  const hash = await passwortHash(passwort);
  if (kontoSuchen.get(admin)?.rolle !== 'admin') return 'verboten';
  return kontoEinfuegen.run(name, hash, rolle, admin).changes === 1 ? 'erstellt' : 'vergeben';
}

export function teamKonten() {
  return kontoListe.all();
}

export function aktualisiereKonto(admin, name, rolle) {
  if (name === admin) return false;
  if (rolle === 'entfernen') {
    return db.prepare(`
      DELETE FROM konten WHERE name = ?
      AND EXISTS (SELECT 1 FROM konten WHERE name = ? AND rolle = 'admin')
    `).run(name, admin).changes === 1;
  }
  return db.prepare(`
    UPDATE konten SET rolle = ? WHERE name = ?
    AND EXISTS (SELECT 1 FROM konten WHERE name = ? AND rolle = 'admin')
  `).run(rolle, name, admin).changes === 1;
}

export async function anmelden(name, passwort) {
  if (!gueltigerName(name) || !gueltigesPasswort(passwort)) return null;
  const konto = kontoSuchen.get(name);
  if (!await pruefePasswort(passwort, konto?.passwort ?? platzhalterHash) || !konto) return null;

  const token = randomBytes(32).toString('hex');
  const ablauf = Date.now() + sitzungsDauer * 1000;
  db.prepare('DELETE FROM sitzungen WHERE ablauf <= ?').run(Date.now());
  const result = db.prepare(`
    INSERT INTO sitzungen (token_hash, name, ablauf)
    SELECT ?, name, ? FROM konten WHERE name = ? AND passwort = ?
  `).run(tokenHash(token), ablauf, name, konto.passwort);
  return result.changes === 1 ? { token, maxAge: sitzungsDauer } : null;
}

export function sitzung(token) {
  return db.prepare(`
    SELECT konten.name, konten.rolle FROM sitzungen
    JOIN konten USING (name) WHERE token_hash = ? AND ablauf > ?
  `).get(tokenHash(token), Date.now());
}

export function abmelden(token) {
  db.prepare('DELETE FROM sitzungen WHERE token_hash = ?').run(tokenHash(token));
}

export async function aenderePasswort(name, bisher, neu) {
  const konto = kontoSuchen.get(name);
  if (!konto || !gueltigesPasswort(bisher) || !gueltigesPasswort(neu) ||
      !await pruefePasswort(bisher, konto.passwort)) return false;

  const neuerHash = await passwortHash(neu);
  db.exec('BEGIN IMMEDIATE');
  try {
    const aktualisiert = db.prepare('UPDATE konten SET passwort = ? WHERE name = ? AND passwort = ?')
      .run(neuerHash, name, konto.passwort).changes === 1;
    if (aktualisiert) db.prepare('DELETE FROM sitzungen WHERE name = ?').run(name);
    db.exec('COMMIT');
    return aktualisiert;
  } catch (fehler) {
    db.exec('ROLLBACK');
    throw fehler;
  }
}

