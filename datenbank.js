import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { artikel, produkte } from './rechner.js';

const datenordner = new URL('./data/', import.meta.url);
mkdirSync(datenordner, { recursive: true });
export const db = new DatabaseSync(new URL('burgershot.sqlite', datenordner));
db.exec(`
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS preise (
    produkt TEXT PRIMARY KEY,
    betrag INTEGER NOT NULL CHECK(betrag BETWEEN 0 AND 999999)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS geloeschte_standardprodukte (id TEXT PRIMARY KEY) STRICT;
  CREATE TABLE IF NOT EXISTS eigene_produkte (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kategorie TEXT NOT NULL CHECK(kategorie IN ('Essen', 'Desserts', 'Getränke')),
    betrag INTEGER NOT NULL CHECK(betrag BETWEEN 0 AND 999999)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS konten (
    name TEXT PRIMARY KEY,
    passwort TEXT NOT NULL,
    rolle TEXT NOT NULL CHECK(rolle IN ('admin', 'preise', 'lesen'))
  ) STRICT;
  CREATE TABLE IF NOT EXISTS sitzungen (
    token_hash TEXT PRIMARY KEY,
    name TEXT NOT NULL REFERENCES konten(name) ON DELETE CASCADE,
    ablauf INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS sitzungen_name ON sitzungen(name);
`);

const gespeichertePreise = db.prepare('SELECT produkt, betrag FROM preise');
const setzePreis = db.prepare(`
  INSERT INTO preise (produkt, betrag) VALUES (?, ?)
  ON CONFLICT(produkt) DO UPDATE SET betrag = excluded.betrag
`);

export const maxPreis = 999999;

export const maxProdukte = 25;
export const maxProduktname = 40;
export const kategorien = Object.keys(produkte);

const standardIds = new Set(artikel.map(([id]) => id));
const weitereProdukte = db.prepare('SELECT id, name, kategorie, betrag FROM eigene_produkte ORDER BY rowid');
const eigenesProdukt = db.prepare('SELECT 1 FROM eigene_produkte WHERE id = ?');
const geloeschteStandards = db.prepare('SELECT id FROM geloeschte_standardprodukte');
const standardGeloescht = db.prepare('SELECT 1 FROM geloeschte_standardprodukte WHERE id = ?');
const standardAusblenden = db.prepare('INSERT OR IGNORE INTO geloeschte_standardprodukte (id) VALUES (?)');
const eigenesProduktLoeschen = db.prepare('DELETE FROM eigene_produkte WHERE id = ?');
const preisLoeschen = db.prepare('DELETE FROM preise WHERE produkt = ?');
const produktEinfuegen = db.prepare(`
  INSERT INTO eigene_produkte (id, name, kategorie, betrag)
  SELECT ?, ?, ?, ? WHERE
    (SELECT count(*) FROM eigene_produkte) - (SELECT count(*) FROM geloeschte_standardprodukte) < ?
    AND (? = 0 OR EXISTS (SELECT 1 FROM geloeschte_standardprodukte WHERE id = ?))
  ON CONFLICT(id) DO NOTHING
`);

export function aktuellerKatalog() {
  const geloescht = new Set(geloeschteStandards.all().map(({ id }) => id));
  const katalog = Object.fromEntries(Object.entries(produkte)
    .map(([gruppe, liste]) => [gruppe, liste.filter(([id]) => !geloescht.has(id))]));
  for (const { id, name, kategorie, betrag } of weitereProdukte.all()) {
    katalog[kategorie].push([id, name, betrag]);
  }
  return katalog;
}

export function erstelleProdukt(name, kategorie, betrag) {
  const titel = name.trim().replace(/\s+/gu, ' ');
  if (titel.length < 2 || titel.length > maxProduktname ||
      !/^[\p{L}\p{N}][\p{L}\p{N}\p{M} &'’().,+-]*$/u.test(titel)) return 'name';
  if (!kategorien.includes(kategorie)) return 'kategorie';
  if (!Number.isInteger(betrag) || betrag < 0 || betrag > maxPreis) return 'preis';

  const id = titel.toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-').slice(0, 32).replace(/^-+|-+$/g, '');
  if (!id) return 'name';
  const istStandard = standardIds.has(id);
  const ergebnis = produktEinfuegen.run(id, titel, kategorie, betrag,
    maxProdukte - artikel.length, Number(istStandard), id);
  if (ergebnis.changes === 1) return 'erstellt';
  return eigenesProdukt.get(id) || (istStandard && !standardGeloescht.get(id)) ? 'doppelt' : 'limit';
}

export function aktuellePreise(katalog = aktuellerKatalog()) {
  const preise = new Map(Object.values(katalog).flat().map(([id, , betrag]) => [id, betrag]));
  for (const { produkt, betrag } of gespeichertePreise.all()) {
    if (preise.has(produkt)) preise.set(produkt, betrag);
  }
  return preise;
}

export function loescheProdukt(id) {
  db.exec('BEGIN IMMEDIATE');
  try {
    let geloescht = eigenesProduktLoeschen.run(id).changes === 1;
    if (standardIds.has(id)) {
      geloescht = standardAusblenden.run(id).changes === 1 || geloescht;
    }
    if (geloescht) preisLoeschen.run(id);
    db.exec('COMMIT');
    return geloescht;
  } catch (fehler) {
    db.exec('ROLLBACK');
    throw fehler;
  }
}

export function speicherePreis(id, betrag) {
  if ((!(standardIds.has(id) && !standardGeloescht.get(id)) && !eigenesProdukt.get(id)) || !Number.isInteger(betrag) || betrag < 0 || betrag > maxPreis) {
    return false;
  }
  setzePreis.run(id, betrag);
  return true;
}

