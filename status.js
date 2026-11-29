import { botEinstellungen } from './einstellungen.js';
import { db } from './datenbank.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS bot_status (
    bot TEXT NOT NULL,
    kanal TEXT NOT NULL,
    PRIMARY KEY (bot, kanal)
  ) STRICT;
`);
const bekannterStart = db.prepare('SELECT 1 FROM bot_status WHERE bot = ? AND kanal = ?');
const merkeStart = db.prepare('INSERT OR IGNORE INTO bot_status (bot, kanal) VALUES (?, ?)');

export function statusmeldungen(client, kanalId) {
  async function sende(symbol, text, profil) {
    if (!profil.guild) return false;
    const kanal = await client.channels.fetch(kanalId);
    if (!kanal?.isSendable()) throw new Error('Der Statuskanal ist für den Bot nicht beschreibbar.');
    if (kanal.guildId !== profil.guild) return false;
    await kanal.send({ content: symbol + ' **' + profil.name + '-Bot ' + text + '**', allowedMentions: { parse: [] } });
    return true;
  }

  return {
    async gestartet() {
      if (!kanalId) return;
      const botId = client.user.id;
      const bekannt = bekannterStart.get(botId, kanalId);
      const gesendet = await sende(bekannt ? '🔄' : '🟢',
        bekannt ? 'wurde neu gestartet.' : 'wurde gestartet.', botEinstellungen());
      if (gesendet) merkeStart.run(botId, kanalId);
    },
    async gestoppt() {
      if (kanalId && client.isReady()) await sende('🔴', 'wurde gestoppt.', botEinstellungen());
    },
  };
}

