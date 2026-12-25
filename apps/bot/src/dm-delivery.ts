import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  DiscordAPIError,
  EmbedBuilder,
  TextBasedChannel,
} from 'discord.js';
import { DiscordDmStatus } from '@kovagg/db';
import { BotEventPayload, formatINR } from '@kovagg/core';

const COLOR_OBSIDIAN_CRIMSON = 0xff4655;
const COLOR_DELIVERED = 0x22c55e;
const COLOR_WARNING = 0xf59e0b;

export async function dispatchOrderDm(
  client: Client,
  params: {
    buyerDiscordId: string | null;
    orderId: string;
    productTitle: string;
    amountPaise: number;
    creatorName: string | null;
    redeemCode: string;
  }
): Promise<DiscordDmStatus> {
  if (!params.buyerDiscordId || !client.isReady()) {
    return 'skipped';
  }

  try {
    const user = await client.users.fetch(params.buyerDiscordId);
    const embed = new EmbedBuilder()
      .setColor(COLOR_OBSIDIAN_CRIMSON)
      .setTitle(`Your ${params.productTitle} is ready`)
      .setDescription(
        `Your payment on **KovaGG** has been verified and fulfilled.\n\n**Redeem PIN**\n\`${params.redeemCode}\``
      )
      .addFields(
        { name: 'Order ID', value: `\`${params.orderId}\``, inline: true },
        { name: 'Amount Paid', value: formatINR(params.amountPaise), inline: true },
        {
          name: 'Creator Supported',
          value: params.creatorName || 'Direct (KovaGG)',
          inline: true,
        },
        {
          name: 'How to Redeem in Valorant',
          value:
            '1. Open Valorant and click the **VP** icon in the top-right.\n' +
            '2. Select **Prepaid Cards & Codes**.\n' +
            '3. Paste your PIN above and click **Submit**.',
        }
      )
      .setFooter({ text: 'Independent digital gift-card retailer. Not affiliated with Riot Games.' })
      .setTimestamp();

    await user.send({ embeds: [embed] });
    return 'sent';
  } catch (err) {
    if (err instanceof DiscordAPIError && err.code === 50007) {
      return 'failed_dm_closed';
    }
    console.error(`[bot:dm] Failed DM to ${params.buyerDiscordId} for ${params.orderId}:`, err);
    return 'failed_dm_closed';
  }
}

export async function dispatchRefundDm(
  client: Client,
  params: {
    buyerDiscordId: string | null;
    orderId: string;
    productTitle: string;
    amountPaise: number;
    reason: string;
  }
): Promise<void> {
  if (!params.buyerDiscordId || !client.isReady()) return;
  try {
    const user = await client.users.fetch(params.buyerDiscordId);
    const embed = new EmbedBuilder()
      .setColor(COLOR_WARNING)
      .setTitle(`Refund processed — ${params.orderId}`)
      .setDescription(
        `A refund of **${formatINR(params.amountPaise)}** for **${params.productTitle}** has been initiated to your original payment method.`
      )
      .addFields({ name: 'Reason', value: params.reason })
      .setTimestamp();
    await user.send({ embeds: [embed] });
  } catch {
    // ignore DM closed on refund
  }
}

async function getOpsChannel(client: Client): Promise<TextBasedChannel | null> {
  const channelId = process.env.DISCORD_OPS_CHANNEL_ID;
  if (!channelId || !client.isReady()) return null;
  try {
    const ch = await client.channels.fetch(channelId);
    if (ch && ch.isTextBased()) return ch;
  } catch (err) {
    console.error('[bot:ops] Failed to fetch #kovagg-ops channel:', err);
  }
  return null;
}

export async function postOpsEvent(client: Client, event: BotEventPayload): Promise<void> {
  const channel = await getOpsChannel(client);
  if (!channel || !('send' in channel)) return;

  if (event.type === 'order.delivered') {
    // NEVER include raw VP code in #kovagg-ops
    const embed = new EmbedBuilder()
      .setColor(COLOR_DELIVERED)
      .setTitle(`Order Delivered · ${event.orderId}`)
      .addFields(
        { name: 'Pack', value: event.productTitle, inline: true },
        { name: 'Amount', value: formatINR(event.amountPaise), inline: true },
        { name: 'Creator', value: event.creatorName || 'Direct', inline: true },
        { name: 'Fulfillment Latency', value: `${event.latencyMs}ms`, inline: true }
      )
      .setTimestamp();
    await channel.send({ embeds: [embed] });
    return;
  }

  if (event.type === 'order.manual_review') {
    const embed = new EmbedBuilder()
      .setColor(COLOR_OBSIDIAN_CRIMSON)
      .setTitle(`Manual Review Required · ${event.orderId}`)
      .setDescription(`**Reason:** ${event.reason}`)
      .addFields(
        { name: 'Pack', value: event.productTitle, inline: true },
        { name: 'Amount', value: formatINR(event.amountPaise), inline: true },
        { name: 'Razorpay Payment', value: event.pgPaymentId || 'N/A', inline: true }
      )
      .setTimestamp();

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`ops_retry:${event.orderId}`)
        .setLabel('Retry Fulfillment')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`ops_refund:${event.orderId}`)
        .setLabel('Refund via Razorpay')
        .setStyle(ButtonStyle.Danger)
    );

    await channel.send({ embeds: [embed], components: [row] });
    return;
  }

  if (event.type === 'health.low_float') {
    const embed = new EmbedBuilder()
      .setColor(COLOR_WARNING)
      .setTitle('Low Supplier Wallet Float')
      .setDescription(
        `Provider **${event.provider}** balance dropped to **${formatINR(event.balancePaise)}** (threshold ${formatINR(event.thresholdPaise)}). Top up immediately to prevent manual_review orders.`
      )
      .setTimestamp();
    await channel.send({ embeds: [embed] });
  }
}
