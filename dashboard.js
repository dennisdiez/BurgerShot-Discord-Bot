import { botEinstellungen, speichereBotEinstellungen } from './einstellungen.js';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { preis } from './rechner.js';
import { aktuellePreise, aktuellerKatalog, erstelleProdukt, kategorien, loescheProdukt, maxPreis, maxProduktname, maxProdukte, speicherePreis } from './datenbank.js';
import {
  abmelden, aenderePasswort, aktualisiereKonto, anmelden, erstelleErstenAdmin, erstelleKonto,
  gueltigerName, gueltigesPasswort, rollen, sitzung, stelleAdminWiederHer, teamKonten,
} from './team.js';

const hostingUrl = process.env.PUBLIC_URL?.trim();
const host = hostingUrl ? '0.0.0.0' : process.env.DASHBOARD_HOST || '127.0.0.1';
const port = Number(hostingUrl ? process.env.PORT || 3000 : process.env.DASHBOARD_PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Ungültiger Dashboard-Port.');
}
let origin;
try {
  origin = new URL(hostingUrl || process.env.DASHBOARD_URL || 'http://127.0.0.1:' + port);
} catch {
  throw new Error('PUBLIC_URL oder DASHBOARD_URL ist ungültig.');
}
const sicher = origin.protocol === 'https:';
const lokal = !hostingUrl && origin.protocol === 'http:' &&
  origin.host === '127.0.0.1:' + port && host === '127.0.0.1';
if (origin.href !== origin.origin + '/' || (!sicher && !lokal)) {
  throw new Error('Die Dashboard-Adresse muss HTTPS verwenden oder der lokalen Loopback-Adresse entsprechen.');
}

const adminName = (process.env.DASHBOARD_ADMIN_USER || '').trim().toLowerCase();
const adminPasswort = process.env.DASHBOARD_ADMIN_PASSWORD || '';
await erstelleErstenAdmin(adminName, adminPasswort);
const wiederhergestellt = await stelleAdminWiederHer(
  process.env.DASHBOARD_ADMIN_RESET_ID?.trim(), adminName, adminPasswort,
);
if (wiederhergestellt) {
  console.log('Admin-Passwort einmalig zurückgesetzt. Benutzername: ' + wiederhergestellt);
}

const css = readFileSync(new URL('./dashboard.css', import.meta.url));
const logo = readFileSync(new URL('./logo.png', import.meta.url));
const cookieName = sicher ? '__Host-bs_session' : 'bs_session';
const escapeHtml = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const rollenOptionen = [...rollen].reverse();
const meldungen = new Map([
  ['preis', 'Preis gespeichert. Discord verwendet den neuen Betrag bei der nächsten Anfrage.'],
  ['konto', 'Teamkonto angelegt.'],
  ['produkt', 'Produkt gespeichert. Discord übernimmt es automatisch.'],
  ['einstellungen', 'Bot-Einstellungen gespeichert. Discord übernimmt die Änderung automatisch.'],
  ['geloescht', 'Produkt gelöscht. Discord übernimmt die Änderung automatisch.'],
  ['rolle', 'Teamkonto aktualisiert.'],
  ['passwort', 'Passwort geändert. Melde dich mit deinem neuen Passwort an.'],
]);

function cookie(token, dauer) {
  return cookieName + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
    dauer + (sicher ? '; Secure' : '');
}

function seite(inhalt, konto) {
  const profil = botEinstellungen();
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(profil.name)} · Dashboard</title><link rel="icon" href="/logo.png"><link rel="stylesheet" href="/dashboard.css"></head>
<body><header><div class="header-inner"><a class="marke" href="/"><img src="/logo.png" alt="" width="56" height="56">
<span>${escapeHtml(profil.name)}<small>Dashboard · PLZ ${escapeHtml(profil.plz)}</small></span></a>
${konto ? '<div class="profil"><span>' + escapeHtml(konto.name) + '</span><form method="post" action="/logout"><button class="secondary">Abmelden</button></form></div>' : ''}
</div></header><main>${inhalt}</main></body></html>`;
}

function nachricht(text, fehler = false) {
  return text ? '<p class="meldung' + (fehler ? ' fehler' : '') + '" role="' +
    (fehler ? 'alert' : 'status') + '">' + escapeHtml(text) + '</p>' : '';
}

function login(meldung = '', fehler = false) {
  return seite(`<section class="panel login"><img class="login-logo" src="/logo.png" alt="" width="112" height="112">
<h1>Team-Anmeldung</h1>${nachricht(meldung, fehler)}
<form method="post" action="/login" class="felder">
<label>Benutzername<input name="name" autocomplete="username" required maxlength="32"></label>
<label>Passwort<input name="passwort" type="password" autocomplete="current-password" required maxlength="128"></label>
<button>Anmelden</button></form></section>`);
}

function optionen(aktuell, entfernbar = false) {
  return rollenOptionen.map(([id, label]) => '<option value="' + id + '"' +
    (id === aktuell ? ' selected' : '') + '>' + label + '</option>').join('') +
    (entfernbar ? '<option value="entfernen">Konto entfernen</option>' : '');
}

function teamBereich(konto) {
  const konten = teamKonten().map(a => {
    const name = escapeHtml(a.name);
    if (a.name === konto.name) return '<li class="team-zeile"><strong>' + name + '</strong><span>Admin · eigenes Konto</span></li>';
    return `<li class="team-zeile"><strong>${name}</strong><form method="post" action="/team/rolle">
<input type="hidden" name="name" value="${name}"><select name="rolle" aria-label="Rolle für ${name}">${optionen(a.rolle, true)}</select>
<button class="secondary">Übernehmen</button></form></li>`;
  }).join('');
  return `<section class="panel"><h3 class="panel-titel">Teamzugänge</h3><ul class="teamliste">${konten}</ul>
<h4 class="team-untertitel">Konto anlegen</h4><form class="felder" method="post" action="/team">
<label>Benutzername<input name="name" required minlength="3" maxlength="32" pattern="[a-zA-Z0-9][a-zA-Z0-9._\\-]{2,31}" autocomplete="off"></label>
<label>Startpasswort<input type="password" name="passwort" required minlength="12" maxlength="128" autocomplete="new-password"></label>
<label>Rolle<select name="rolle">${optionen('lesen')}</select></label><button>Konto anlegen</button></form></section>`;
}

function botEinstellungsFormular() {
  const { name, plz, guild } = botEinstellungen();
  return `<section id="bot-einstellungen" class="panel"><h3 class="panel-titel">Bot-Einstellungen</h3>
<form class="felder" method="post" action="/bot-einstellungen">
<div class="einstellungen-hauptfelder"><label>Anzeigename<input name="anzeigename" value="${escapeHtml(name)}" required minlength="2" maxlength="40"></label>
<label>PLZ<input name="plz" value="${escapeHtml(plz)}" required inputmode="numeric" pattern="[0-9]{4,5}" maxlength="5"></label></div>
<label>Discord-Server-ID (Guild-ID)<input name="guild" value="${escapeHtml(guild)}" required inputmode="numeric" pattern="[0-9]{17,20}" maxlength="20"></label>
<button>Einstellungen speichern</button></form></section>`;
}

function produktFormular() {
  const auswahl = kategorien.map(name => '<option>' + escapeHtml(name) + '</option>').join('');
  return `<section id="produkt-hinzufuegen" class="panel"><h3 class="panel-titel">Produkt hinzufügen</h3>
<form class="felder" method="post" action="/produkt">
<label>Produktname<input name="produktname" required minlength="2" maxlength="${maxProduktname}"></label>
<div class="produkt-hauptfelder"><label>Kategorie<select name="kategorie" required><option value="" selected disabled>Kategorie auswählen</option>${auswahl}</select></label>
<label>Preis in $<input name="betrag" type="number" min="0" max="${maxPreis}" step="1" required></label>
</div><button>Produkt speichern</button></form></section>`;
}

function dashboard(konto, meldung = '', fehler = false) {
  const katalog = aktuellerKatalog();
  const preise = aktuellePreise(katalog);
  const bearbeiten = konto.rolle === 'admin' || konto.rolle === 'preise';
  const karten = Object.entries(katalog).map(([gruppe, liste]) => {
    const zeilen = liste.map(([id, name]) => {
      const betrag = preise.get(id);
      const bedienung = bearbeiten
        ? `<form class="preisform" method="post" action="/preis"><input type="hidden" name="produkt" value="${id}">
<input type="number" name="betrag" value="${betrag}" min="0" max="${maxPreis}" step="1" required aria-label="Preis in Dollar für ${escapeHtml(name)}">
<span aria-hidden="true">$</span><button class="secondary">Speichern</button></form>`
        : '<strong>' + preis(betrag) + '</strong>';
      const loeschen = konto.rolle === 'admin'
        ? `<details class="produkt-loeschen"><summary>Löschen</summary>
<form method="post" action="/produkt/loeschen">
<input type="hidden" name="produkt" value="${id}">
<button class="gefahr" aria-label="${escapeHtml(name)} endgültig löschen">Endgültig löschen</button>
</form></details>` : '';
      return '<li class="produkt"><div class="produkt-titel">' + escapeHtml(name) + loeschen + '</div>' + bedienung + '</li>';
    }).join('');
    return '<section class="panel kategorie"><h2>' + escapeHtml(gruppe) + '</h2><ul>' + zeilen + '</ul></section>';
  }).join('');

  const passwort = `<section id="passwort" class="panel"><h3>Passwort ändern</h3>
<form class="felder" method="post" action="/passwort">
<label>Bisheriges Passwort<input type="password" name="bisher" required maxlength="128" autocomplete="current-password"></label>
<label>Neues Passwort<input type="password" name="neu" required minlength="12" maxlength="128" autocomplete="new-password"></label>
<button class="secondary">Passwort speichern</button></form></section>`;
  const verwaltung = konto.rolle === 'admin'
    ? `<section class="verwaltung" aria-labelledby="verwaltung-titel">
<h2 id="verwaltung-titel">Verwaltung</h2>
<div class="verwaltung-raster">
<div class="verwaltung-spalte">${botEinstellungsFormular()}${passwort}</div>
<div class="verwaltung-spalte">${produktFormular()}${teamBereich(konto)}</div>
</div></section>`
    : '<div class="eigenes-konto">' + passwort + '</div>';

  return seite(`<div class="titel"><div><h1>Speisekarte</h1><p>${preise.size} von ${maxProdukte} Produkten · Preise in $</p></div>
<div class="titel-aktionen"><span class="rolle">${rollen.get(konto.rolle)}</span>
${konto.rolle === 'admin' ? '<a class="produkt-link" href="#produkt-hinzufuegen">Produkt hinzufügen</a><a class="produkt-link link-zurueckhaltend" href="#bot-einstellungen">Bot-Einstellungen</a>' : ''}</div></div>${nachricht(meldung, fehler)}
<div class="karten">${karten}</div>${verwaltung}`, konto);
}

function antwort(res, status, content, typ = 'text/html; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': typ });
  res.end(content);
}

function weiter(res, ziel, sitzungsCookie) {
  const headers = { Location: ziel };
  if (sitzungsCookie) headers['Set-Cookie'] = sitzungsCookie;
  res.writeHead(303, headers);
  res.end();
}

async function formular(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    return null;
  }
  let laenge = 0;
  const teile = [];
  for await (const teil of req) {
    laenge += teil.length;
    if (laenge > 8192) {
      req.destroy();
      return null;
    }
    teile.push(teil);
  }
  return new URLSearchParams(Buffer.concat(teile).toString('utf8'));
}

const versuche = new Map();
let naechstesFenster = 0;
let laufendeAnmeldungen = 0;

async function anfrage(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // no-referrer would turn the Origin of same-origin browser form POSTs into null.
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  if (sicher) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  // Hosting-Proxys können Host umschreiben. Die konfigurierte Origin bleibt für POSTs verbindlich.
  if (!hostingUrl && req.headers.host !== origin.host) return antwort(res, 400, 'Ungültige Adresse.');
  const url = new URL(req.url, origin);
  if (url.origin !== origin.origin) return antwort(res, 400, 'Ungültige Adresse.');
  const pfad = url.pathname;

  if (req.method === 'GET' && pfad === '/dashboard.css') return antwort(res, 200, css, 'text/css; charset=utf-8');
  if (req.method === 'GET' && pfad === '/logo.png') return antwort(res, 200, logo, 'image/png');

  const token = (req.headers.cookie ?? '').split(';').map(wert => wert.trim())
    .find(wert => wert.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const konto = token && /^[a-f0-9]{64}$/.test(token) ? sitzung(token) : null;

  if (req.method === 'GET' && pfad === '/') {
    const meldung = meldungen.get(url.searchParams.get('ok'));
    return antwort(res, 200, konto ? dashboard(konto, meldung) : login(meldung));
  }
  if (req.method !== 'POST') return antwort(res, 404, 'Seite nicht gefunden.');
  if (req.headers.origin !== origin.origin) return antwort(res, 403, 'Diese Anfrage wurde abgelehnt.');

  const daten = await formular(req);
  if (!daten) {
    if (!res.destroyed) antwort(res, 400, 'Ungültiges Formular.');
    return;
  }
  const wert = name => daten.get(name) ?? '';
  const name = wert('name').trim().toLowerCase();
  if (pfad === '/login') {
    if (konto) return weiter(res, '/');
    const jetzt = Date.now();
    if (jetzt >= naechstesFenster) {
      versuche.clear();
      naechstesFenster = jetzt + 300_000;
    }
    const ip = req.socket.remoteAddress;
    const anzahl = versuche.get(ip) ?? 0;
    if (anzahl >= 25 || laufendeAnmeldungen >= 4 || (versuche.size >= 2048 && !anzahl)) {
      res.setHeader('Retry-After', '300');
      return antwort(res, 429, login('Zu viele Anmeldeversuche. Bitte warte ein paar Minuten.', true));
    }
    versuche.set(ip, anzahl + 1);
    laufendeAnmeldungen++;
    try {
      const anmeldung = await anmelden(name, wert('passwort'));
      if (!anmeldung) return antwort(res, 401, login('Benutzername oder Passwort ist ungültig.', true));
      const aktuell = versuche.get(ip) ?? 0;
      if (aktuell > 0) versuche.set(ip, aktuell - 1);
      return weiter(res, '/', cookie(anmeldung.token, anmeldung.maxAge));
    } finally {
      laufendeAnmeldungen--;
    }
  }

  const aktuell = konto && sitzung(token);
  if (!aktuell) return weiter(res, '/');
  const fehler = (status, meldung) => antwort(res, status, dashboard(aktuell, meldung, true));
  if (pfad === '/logout') {
    abmelden(token);
    return weiter(res, '/', cookie('', 0));
  }
  if (pfad === '/bot-einstellungen') {
    if (aktuell.rolle !== 'admin') return fehler(403, 'Nur Admins dürfen Bot-Einstellungen ändern.');
    const status = speichereBotEinstellungen(wert('anzeigename'), wert('plz'), wert('guild'));
    const gruende = {
      name: 'Gib einen gültigen Anzeigenamen mit 2 bis 40 Zeichen ein.',
      plz: 'Gib eine PLZ mit 4 oder 5 Ziffern ein.',
      guild: 'Gib die Discord-Server-ID mit 17 bis 20 Ziffern ein.',
    };
    if (status !== 'gespeichert') return fehler(400, gruende[status]);
    return weiter(res, '/?ok=einstellungen#bot-einstellungen');
  }
  if (pfad === '/produkt/loeschen') {
    if (aktuell.rolle !== 'admin') return fehler(403, 'Nur Admins dürfen Produkte löschen.');
    if (!loescheProdukt(wert('produkt'))) return fehler(404, 'Dieses Produkt ist nicht mehr in der Speisekarte.');
    return weiter(res, '/?ok=geloescht');
  }
  if (pfad === '/produkt') {
    if (aktuell.rolle !== 'admin') return fehler(403, 'Nur Admins dürfen Produkte anlegen.');
    const betrag = wert('betrag');
    const status = erstelleProdukt(wert('produktname'), wert('kategorie'),
      /^\d{1,6}$/.test(betrag) ? Number(betrag) : NaN);
    const gruende = {
      name: 'Gib einen gültigen Produktnamen mit 2 bis ' + maxProduktname + ' Zeichen ein.',
      kategorie: 'Wähle eine der vorhandenen Kategorien.',
      preis: 'Gib einen ganzen Preis zwischen 0 und 999.999 $ ein.',
      doppelt: 'Für diesen Namen gibt es schon ein Produkt.',
      limit: 'Die Speisekarte kann höchstens ' + maxProdukte + ' Produkte für Discord enthalten.',
    };
    if (status !== 'erstellt') return fehler(status === 'doppelt' || status === 'limit' ? 409 : 400, gruende[status]);
    return weiter(res, '/?ok=produkt');
  }
  if (pfad === '/preis') {
    if (aktuell.rolle === 'lesen') return fehler(403, 'Deine Rolle darf Preise nur ansehen.');
    const betrag = wert('betrag');
    if (!/^\d{1,6}$/.test(betrag) || !speicherePreis(wert('produkt'), Number(betrag))) {
      return fehler(400, 'Gib für ein vorhandenes Produkt einen ganzen Preis zwischen 0 und 999.999 $ ein.');
    }
    return weiter(res, '/?ok=preis');
  }
  if (pfad === '/passwort') {
    if (!await aenderePasswort(aktuell.name, wert('bisher'), wert('neu'))) {
      return fehler(400, 'Prüfe dein bisheriges Passwort. Das neue Passwort muss 12 bis 128 Zeichen haben.');
    }
    return weiter(res, '/?ok=passwort', cookie('', 0));
  }
  if (pfad === '/team' || pfad === '/team/rolle') {
    if (aktuell.rolle !== 'admin') return fehler(403, 'Nur Admins dürfen Teamzugänge verwalten.');
    const rolle = wert('rolle');
    if (!gueltigerName(name) || (!rollen.has(rolle) && !(pfad === '/team/rolle' && rolle === 'entfernen'))) {
      return fehler(400, 'Prüfe Benutzername und Rolle.');
    }
    if (pfad === '/team/rolle') {
      if (!aktualisiereKonto(aktuell.name, name, rolle)) return fehler(400, 'Das Konto konnte nicht geändert werden.');
      return weiter(res, '/?ok=rolle');
    }
    if (!gueltigesPasswort(wert('passwort'))) return fehler(400, 'Das Startpasswort muss 12 bis 128 Zeichen haben.');
    const ergebnis = await erstelleKonto(aktuell.name, name, wert('passwort'), rolle);
    if (ergebnis === 'verboten') return antwort(res, 403, 'Nur Admins dürfen Teamzugänge verwalten.');
    if (ergebnis === 'vergeben') return fehler(409, 'Der Benutzername ist bereits vergeben.');
    return weiter(res, '/?ok=konto');
  }
  return antwort(res, 404, 'Seite nicht gefunden.');
}

const server = createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, (req, res) => {
  anfrage(req, res).catch(fehler => {
    console.error('Dashboard-Anfrage fehlgeschlagen:', fehler.message);
    if (!res.headersSent && !res.destroyed) antwort(res, 500, 'Die Anfrage konnte nicht verarbeitet werden.');
  });
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, host, () => {
    server.off('error', reject);
    resolve();
  });
});
console.log('BurgerShot-Dashboard: ' + origin.origin);

export { server };

