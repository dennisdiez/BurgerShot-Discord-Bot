import { aktuellePreise, aktuellerKatalog, db } from './datenbank.js';
import { erstellePreisEmbed, preisEmbedVergleich } from './preis-embed.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS discord_preisliste (
    bot TEXT NOT NULL,
    kanal TEXT NOT NULL,
    nachricht TEXT NOT NULL,
    PRIMARY KEY (bot, kanal)
  ) STRICT;
`);
const holeNachricht = db.prepare('SELECT nachricht FROM discord_preisliste WHERE bot = ? AND kanal = ?');
const merkeNachricht = db.prepare(`
  INSERT INTO discord_preisliste (bot, kanal, nachricht) VALUES (?, ?, ?)
  ON CONFLICT(bot, kanal) DO UPDATE SET nachricht = excluded.nachricht
`);

const pruefintervall = 60_000;
const unbekannteNachricht = 10008;

export function discordPreisliste(client, serverId, kanalId) {
  let letzterInhalt;
  let letztePruefung = 0;

  return async function synchronisieren(jetzt = Date.now(), einstellungen) {
    const katalog = aktuellerKatalog();
    const embed = erstellePreisEmbed(aktuellePreise(katalog), katalog, einstellungen);
    const inhaltsstand = preisEmbedVergleich(embed);
    if (inhaltsstand === letzterInhalt && jetzt - letztePruefung < pruefintervall) return;

    const kanal = await client.channels.fetch(kanalId);
    if (!kanal?.isSendable() || kanal.guildId !== serverId) {
      throw new Error('Der Preiskanal muss auf dem konfigurierten Server liegen und beschreibbar sein.');
    }

    const botId = client.user.id;
    const gespeichert = holeNachricht.get(botId, kanalId)?.nachricht;
    let nachricht;
    const inhalt = { embeds: [embed], allowedMentions: { parse: [] } };
    if (gespeichert) {
      try {
        nachricht = await kanal.messages.fetch({ message: gespeichert, force: true, cache: false });
        const bisher = nachricht.embeds[0]?.toJSON();
        if (nachricht.content || nachricht.embeds.length !== 1 || !bisher ||
            preisEmbedVergleich(bisher) !== inhaltsstand) {
          await nachricht.edit({ ...inhalt, content: null });
        }
      } catch (fehler) {
        if (fehler.code !== unbekannteNachricht) throw fehler;
        nachricht = null;
      }
    }
    if (!nachricht) {
      nachricht = await kanal.send(inhalt);
      merkeNachricht.run(botId, kanalId, nachricht.id);
    }

    letzterInhalt = inhaltsstand;
    letztePruefung = jetzt;
  };
}

