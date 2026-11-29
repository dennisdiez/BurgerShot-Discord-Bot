import { botEinstellungen, holeRegistrierung, merkeRegistrierung } from './einstellungen.js';
import {
  Client, Events, GatewayIntentBits, MessageFlags, SlashCommandBuilder,
} from 'discord.js';
import { maxMenge, rechnung } from './rechner.js';
import { aktuellePreise, aktuellerKatalog } from './datenbank.js';
import { statusmeldungen } from './status.js';
import { discordPreisliste } from './discord-preisliste.js';
import { erstellePreisEmbed } from './preis-embed.js';

const token = process.env.DISCORD_TOKEN?.trim();
const kanalId = process.env.DISCORD_STATUS_CHANNEL_ID?.trim();
const preiskanalId = process.env.DISCORD_PRICE_CHANNEL_ID?.trim();
if (preiskanalId && !/^\d{17,20}$/.test(preiskanalId)) {
  console.error('Bitte verwende eine gültige Discord-Kanal-ID für DISCORD_PRICE_CHANNEL_ID.');
  process.exit(1);
}
if (kanalId && !/^\d{17,20}$/.test(kanalId)) {
  console.error('Bitte verwende eine gültige Discord-Kanal-ID für DISCORD_STATUS_CHANNEL_ID.');
  process.exit(1);
}
if (!token) {
  console.error('Bitte trage DISCORD_TOKEN in den privaten Umgebungsvariablen ein.');
  process.exit(1);
}

function erstelleBefehl(sortiment, { name, plz }) {
  return new SlashCommandBuilder()
    .setName('burgershot')
    .setDescription(name + ' · Preisrechner für PLZ ' + plz)
    .addSubcommand(gruppe => gruppe
      .setName('preise')
      .setDescription('Zeigt die offizielle Speisekarte öffentlich im Kanal.'))
    .addSubcommand(gruppe => {
      gruppe.setName('rechnen').setDescription('Berechnet den Gesamtpreis für deine Bestellung.');
      for (const [id, name] of sortiment) {
        gruppe.addIntegerOption(option => option
          .setName(id)
          .setDescription('Menge für ' + name)
          .setMinValue(0)
          .setMaxValue(maxMenge));
      }
      return gruppe;
    });
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const status = statusmeldungen(client, kanalId);
let startmeldung = Promise.resolve();
let stoppt = false;
let preisTimer;
let dashboardServer;
let letzterPreisfehler;
let registrierterKatalog;

function fehlertext(fehler) {
  return String(fehler?.message ?? fehler).replaceAll(token, '[Token]');
}

async function registriereBefehl(einstellungen) {
  const { guild } = einstellungen;
  if (!guild) return;
  const sortiment = Object.values(aktuellerKatalog()).flat();
  const schluessel = JSON.stringify([einstellungen, sortiment.map(([id, name]) => [id, name])]);
  if (registrierterKatalog === schluessel) return;

  const botId = client.user.id;
  const bisher = holeRegistrierung.get(botId);
  const befehl = await client.application.commands.create(erstelleBefehl(sortiment, einstellungen).toJSON(), guild);
  merkeRegistrierung.run(botId, guild, befehl.id);
  registrierterKatalog = schluessel;
  if (bisher && bisher.guild !== guild) {
    try {
      await client.application.commands.delete(bisher.befehl, bisher.guild);
    } catch (fehler) {
      if (fehler.code !== 10063) console.error('Alter Slash-Befehl konnte nicht entfernt werden:', fehlertext(fehler));
    }
  }
}

function starteDiscordAktualisierung() {
  let synchronisieren;
  let preisServer;
  async function aktualisieren() {
    try {
      if (!client.isReady()) return;
      const einstellungen = botEinstellungen();
      if (preisServer !== einstellungen.guild) {
        preisServer = einstellungen.guild;
        synchronisieren = preiskanalId && preisServer ? discordPreisliste(client, preisServer, preiskanalId) : null;
      }
      const ergebnisse = await Promise.allSettled([
        registriereBefehl(einstellungen), synchronisieren?.(Date.now(), einstellungen),
      ]);
      const fehler = ergebnisse.find(ergebnis => ergebnis.status === 'rejected');
      if (fehler) throw fehler.reason;
      letzterPreisfehler = undefined;
    } catch (fehler) {
      const meldung = fehlertext(fehler);
      if (meldung !== letzterPreisfehler) {
        console.error('Discord-Speisekarte konnte nicht aktualisiert werden:', meldung);
        letzterPreisfehler = meldung;
      }
    } finally {
      if (!stoppt) preisTimer = setTimeout(aktualisieren, 10_000).unref();
    }
  }

  void aktualisieren();
}

client.once(Events.ClientReady, () => {
  if (stoppt) return;
  console.log('Discord-Verbindung hergestellt.');
  starteDiscordAktualisierung();
  startmeldung = status.gestartet().catch(fehler => {
    console.error('Startmeldung konnte nicht gesendet werden:', fehlertext(fehler));
  });
});

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'burgershot') return;
  const einstellungen = botEinstellungen();
  if (!einstellungen.guild || interaction.guildId !== einstellungen.guild) return;

  try {
    const katalog = aktuellerKatalog();
    const preise = aktuellePreise(katalog);
    if (interaction.options.getSubcommand() === 'preise') {
      await interaction.reply({ embeds: [erstellePreisEmbed(preise, katalog, einstellungen)], allowedMentions: { parse: [] } });
      return;
    }
    const sortiment = Object.values(katalog).flat();
    const mengen = Object.fromEntries(sortiment.map(([id]) => [id, interaction.options.getInteger(id)]));
    const auswahl = interaction.options.data?.find(option => option.name === 'rechnen')?.options ?? [];
    const entfernt = auswahl.some(option => option.value > 0 && !preise.has(option.name));
    const content = entfernt
      ? 'Die Speisekarte hat sich geändert. Wähle die Artikel bitte erneut aus.'
      : rechnung(mengen, interaction.createdAt, preise, sortiment, einstellungen.name);
    await interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  } catch (fehler) {
    console.error('Discord-Anfrage fehlgeschlagen:', fehlertext(fehler));
    if (!interaction.replied) {
      await interaction.reply({
        content: 'Die Anfrage konnte nicht verarbeitet werden. Bitte versuche es erneut.',
        flags: MessageFlags.Ephemeral,
      }).catch(antwortfehler => console.error('Fehlermeldung nicht zugestellt:', fehlertext(antwortfehler)));
    }
  }
});

client.on(Events.Error, fehler => console.error('Discord-Verbindungsfehler:', fehlertext(fehler)));

async function beenden() {
  if (stoppt) return;
  stoppt = true;
  clearTimeout(preisTimer);
  dashboardServer?.close();
  let timer;
  try {
    await Promise.race([
      startmeldung.then(() => status.gestoppt()),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Discord antwortet nicht rechtzeitig.')), 5000);
      }),
    ]);
  } catch (fehler) {
    console.error('Stoppmeldung konnte nicht gesendet werden:', fehlertext(fehler));
  } finally {
    clearTimeout(timer);
    client.destroy();
  }
}

process.on('SIGINT', beenden);
process.on('SIGTERM', beenden);

// The hosted dashboard remains available if Discord is temporarily unavailable.
if (process.env.PUBLIC_URL?.trim()) {
  try {
    const { server } = await import('./dashboard.js');
    dashboardServer = server;
    if (stoppt) dashboardServer.close();
  } catch (fehler) {
    console.error('Dashboard-Start fehlgeschlagen:', fehlertext(fehler));
    if (!stoppt) process.exitCode = 1;
  }
}

if (!stoppt && !process.exitCode) {
  try {
    await client.login(token);
  } catch (fehler) {
    if (!stoppt) {
      console.error('Discord-Anmeldung fehlgeschlagen:', fehlertext(fehler));
      if (!dashboardServer) process.exitCode = 1;
      else console.error('Das Dashboard bleibt erreichbar. Prüfe die Discord-Konfiguration und starte den Dienst neu.');
    }
    client.destroy();
  }
}