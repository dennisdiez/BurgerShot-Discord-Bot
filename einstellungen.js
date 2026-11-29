import { db } from './datenbank.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS bot_einstellungen (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    name TEXT NOT NULL,
    plz TEXT NOT NULL,
    guild TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS befehlsregistrierung (
    bot TEXT PRIMARY KEY,
    guild TEXT NOT NULL,
    befehl TEXT NOT NULL
  ) STRICT;
`);

const laden = db.prepare('SELECT name, plz, guild FROM bot_einstellungen WHERE id = 1');
const speichern = db.prepare(`
  INSERT INTO bot_einstellungen (id, name, plz, guild) VALUES (1, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET name = excluded.name, plz = excluded.plz, guild = excluded.guild
`);

export function gueltigeGuild(id) {
  return /^\d{17,20}$/.test(id);
}

export function botEinstellungen() {
  const einstellung = laden.get();
  if (einstellung) return einstellung;
  const guild = process.env.DISCORD_GUILD_ID?.trim() ?? '';
  return { name: 'BurgerShot', plz: '8092', guild: gueltigeGuild(guild) ? guild : '' };
}

export function speichereBotEinstellungen(name, plz, guild) {
  const titel = name.trim().replace(/\s+/gu, ' ');
  const postleitzahl = plz.trim();
  const server = guild.trim();
  if (titel.length < 2 || titel.length > 40 ||
      !/^[\p{L}\p{N}][\p{L}\p{N}\p{M} &'’().,+-]*$/u.test(titel)) return 'name';
  if (!/^\d{4,5}$/.test(postleitzahl)) return 'plz';
  if (!gueltigeGuild(server)) return 'guild';
  speichern.run(titel, postleitzahl, server);
  return 'gespeichert';
}

export const holeRegistrierung = db.prepare('SELECT guild, befehl FROM befehlsregistrierung WHERE bot = ?');
export const merkeRegistrierung = db.prepare(`
  INSERT INTO befehlsregistrierung (bot, guild, befehl) VALUES (?, ?, ?)
  ON CONFLICT(bot) DO UPDATE SET guild = excluded.guild, befehl = excluded.befehl
`);

