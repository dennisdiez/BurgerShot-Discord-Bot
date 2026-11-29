import {
  Client, Events, GatewayIntentBits, MessageFlags, SlashCommandBuilder,
} from 'discord.js';
import { artikel, maxMenge, preis, preisliste, rechnung } from './rechner.js';

const token = process.env.DISCORD_TOKEN?.trim();
const serverId = process.env.DISCORD_GUILD_ID?.trim();
if (!token || !/^\d{17,20}$/.test(serverId ?? '')) {
  console.error('Bitte trage DISCORD_TOKEN und eine gültige DISCORD_GUILD_ID in .env ein.');
  process.exit(1);
}

const befehl = new SlashCommandBuilder()
  .setName('burgershot')
  .setDescription('BurgerShot-Preisrechner für PLZ 8092')
  .addSubcommand(gruppe => gruppe
    .setName('preise')
    .setDescription('Zeigt die Speisekarte mit Einzelpreisen.'))
  .addSubcommand(gruppe => {
    gruppe.setName('rechnen').setDescription('Berechnet den Gesamtpreis für deine Bestellung.');
    for (const [id, name, betrag] of artikel) {
      gruppe.addIntegerOption(option => option
        .setName(id)
        .setDescription(name + ' · ' + preis(betrag) + ' pro Stück')
        .setMinValue(0)
        .setMaxValue(maxMenge));
    }
    return gruppe;
  });

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

function fehlertext(fehler) {
  return String(fehler?.message ?? fehler).replaceAll(token, '[Token]');
}

client.once(Events.ClientReady, async bereit => {
  try {
    await bereit.application.commands.create(befehl.toJSON(), serverId);
    console.log('BurgerShot ist online. /burgershot ist auf dem konfigurierten Server registriert.');
  } catch (fehler) {
    console.error('Slash-Befehl konnte nicht registriert werden:', fehlertext(fehler));
    client.destroy();
    process.exitCode = 1;
  }
});

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'burgershot' ||
      interaction.guildId !== serverId) return;

  try {
    let content = preisliste();
    if (interaction.options.getSubcommand() === 'rechnen') {
      const mengen = Object.fromEntries(artikel.map(([id]) => [id, interaction.options.getInteger(id)]));
      content = rechnung(mengen, interaction.createdAt);
    }
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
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

try {
  await client.login(token);
} catch (fehler) {
  console.error('Der Bot konnte sich nicht anmelden:', fehlertext(fehler));
  client.destroy();
  process.exitCode = 1;
}

