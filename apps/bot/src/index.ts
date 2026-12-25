import { Client, Events, GatewayIntentBits } from 'discord.js';
import { handleOpsButton, handleSlashCommand } from './handlers/interactions.js';
import { startInternalEventServer } from './internal-server.js';

async function bootstrap() {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.DirectMessages],
  });

  client.once(Events.ClientReady, (readyClient) => {
    console.log(`[bot] Logged in as ${readyClient.user.tag}`);
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        await handleSlashCommand(client, interaction);
      } else if (interaction.isButton()) {
        await handleOpsButton(interaction);
      }
    } catch (err) {
      console.error('[bot] Interaction error:', err);
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction
          .reply({ content: 'An unexpected error occurred.', ephemeral: true })
          .catch(() => {});
      }
    }
  });

  startInternalEventServer(client);

  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) {
    console.warn(
      '[bot] DISCORD_BOT_TOKEN not set — internal event bridge is running in offline-Discord mode.'
    );
    return;
  }

  await client.login(token);
}

bootstrap().catch((err) => {
  console.error('[bot] Fatal startup error:', err);
  process.exit(1);
});
