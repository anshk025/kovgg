import { REST, Routes } from 'discord.js';
import { commandDefinitions } from './commands/definitions.js';

async function register() {
  const token = process.env.DISCORD_BOT_TOKEN;
  const clientId = process.env.DISCORD_CLIENT_ID;
  const guildId = process.env.DISCORD_GUILD_ID;

  if (!token || !clientId) {
    throw new Error('DISCORD_BOT_TOKEN and DISCORD_CLIENT_ID must be set to register commands.');
  }

  const rest = new REST({ version: '10' }).setToken(token);
  const body = commandDefinitions.map((c) => c.toJSON());

  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
    console.log(`Registered ${body.length} KovaGG guild slash commands on guild ${guildId}.`);
  } else {
    await rest.put(Routes.applicationCommands(clientId), { body });
    console.log(`Registered ${body.length} KovaGG global slash commands.`);
  }
}

register().catch((err) => {
  console.error(err);
  process.exit(1);
});
