import crypto from 'node:crypto';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  ChannelType,
  ChatInputCommandInteraction,
  Client,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  ThreadAutoArchiveDuration,
} from 'discord.js';
import { prisma } from '@kovagg/db';
import {
  decryptCode,
  formatINR,
  fulfillPaidOrder,
  getSupplierProvider,
  hashVerificationCode,
  manualDeliverOrder,
  refundOrder,
  sendDiscordVerifyEmail,
} from '@kovagg/core';

function isAdminUser(interaction: ChatInputCommandInteraction | ButtonInteraction): boolean {
  const adminList = (process.env.ADMIN_DISCORD_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (adminList.length > 0) {
    return adminList.includes(interaction.user.id);
  }
  return Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.Administrator));
}

export async function handleSlashCommand(
  client: Client,
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const { commandName } = interaction;

  // --- CUSTOMER COMMANDS ---
  if (commandName === 'stock') {
    const products = await prisma.product.findMany({
      where: { region: 'IN' },
      orderBy: { sortOrder: 'asc' },
    });

    const lines = products.map((p) => {
      const badge = p.inStock ? 'IN STOCK' : 'OUT OF STOCK';
      return `**${p.title}** (\`${p.sku}\`) — **${formatINR(p.retailPaise)}** · \`${badge}\``;
    });

    const embed = new EmbedBuilder()
      .setColor(0xff4655)
      .setTitle('KovaGG India VP Stock')
      .setDescription(lines.join('\n') || 'No products found.')
      .setFooter({ text: 'Instant Razorpay UPI · Independent retailer' })
      .setTimestamp();

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setLabel('Buy on kovagg.in')
        .setStyle(ButtonStyle.Link)
        .setURL(process.env.NEXT_PUBLIC_APP_URL || 'https://kovagg.in')
    );

    await interaction.reply({
      embeds: [embed],
      components: [row],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (commandName === 'link') {
    const email = interaction.options.getString('email', true).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      await interaction.reply({
        content: 'Please provide a valid email address.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const verifyCodeHash = hashVerificationCode(code);

    await prisma.discordLink.upsert({
      where: { discordUserId: interaction.user.id },
      update: { email, verified: false, verifyCodeHash },
      create: {
        discordUserId: interaction.user.id,
        email,
        verified: false,
        verifyCodeHash,
      },
    });

    await sendDiscordVerifyEmail({
      to: email,
      code,
      discordUserId: interaction.user.id,
    });

    await interaction.reply({
      content: `Sent a 6-digit verification code to **${email}**. Run \`/verify <code>\` here once you receive it.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (commandName === 'verify') {
    const code = interaction.options.getString('code', true).trim();
    const link = await prisma.discordLink.findUnique({
      where: { discordUserId: interaction.user.id },
    });

    if (!link || !link.verifyCodeHash) {
      await interaction.reply({
        content: 'No pending email link found. Run `/link <email>` first.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (hashVerificationCode(code) !== link.verifyCodeHash) {
      await interaction.reply({
        content: 'Invalid verification code. Please check your email and try again.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await prisma.discordLink.update({
      where: { id: link.id },
      data: { verified: true, verifyCodeHash: null },
    });

    await interaction.reply({
      content: `Verified! Future KovaGG purchases using **${link.email}** will automatically deliver VP codes to your Discord DM.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (commandName === 'order') {
    const orderId = interaction.options.getString('order_id', true).trim();
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { product: true, creator: true },
    });

    if (!order) {
      await interaction.reply({
        content: `Order \`${orderId}\` was not found.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const link = await prisma.discordLink.findUnique({
      where: { discordUserId: interaction.user.id },
    });

    const ownsViaId = order.buyerDiscordId === interaction.user.id;
    const ownsViaEmail = Boolean(link?.verified && link.email === order.buyerEmail.toLowerCase());

    if (!ownsViaId && !ownsViaEmail) {
      await interaction.reply({
        content:
          'You are not linked to this order. Run `/link <checkout-email>` and `/verify <code>` first.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    let codeBlock = '_Pending fulfillment_';
    if (order.status === 'delivered' && order.encryptedCode) {
      codeBlock = `\`${decryptCode(order.encryptedCode)}\``;
    } else if (order.status === 'manual_review') {
      codeBlock = '_Queued for manual ops verification_';
    } else if (order.status === 'refunded') {
      codeBlock = '_Order refunded_';
    }

    const embed = new EmbedBuilder()
      .setColor(0xff4655)
      .setTitle(`Order ${order.id}`)
      .addFields(
        { name: 'Pack', value: order.product.title, inline: true },
        { name: 'Status', value: `\`${order.status}\``, inline: true },
        { name: 'Amount', value: formatINR(order.amountPaise), inline: true },
        { name: 'VP Redeem Code', value: codeBlock }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    return;
  }

  if (commandName === 'support') {
    const orderId = interaction.options.getString('order_id', true).trim();
    const message = interaction.options.getString('message', true).trim();
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { product: true },
    });

    const supportChannelId =
      process.env.DISCORD_SUPPORT_CHANNEL_ID || process.env.DISCORD_OPS_CHANNEL_ID;

    if (supportChannelId) {
      const channel = await client.channels.fetch(supportChannelId).catch(() => null);
      if (channel && channel.isTextBased() && 'send' in channel) {
        const embed = new EmbedBuilder()
          .setColor(0xff4655)
          .setTitle(`Support Ticket · ${orderId}`)
          .setDescription(message)
          .addFields(
            { name: 'User', value: `<@${interaction.user.id}> (${interaction.user.tag})`, inline: true },
            { name: 'Order Status', value: order?.status ?? 'not_found', inline: true },
            { name: 'Pack', value: order?.product.title ?? 'Unknown', inline: true }
          )
          .setTimestamp();

        if (channel.type === ChannelType.GuildText) {
          const thread = await channel.threads
            .create({
              name: `support-${orderId.slice(0, 20)}`,
              autoArchiveDuration: ThreadAutoArchiveDuration.OneDay,
              type: ChannelType.PrivateThread,
              reason: `KovaGG support ticket for ${orderId}`,
            })
            .catch(() => null);

          if (thread) {
            await thread.members.add(interaction.user.id).catch(() => {});
            await thread.send({ embeds: [embed] });
          } else {
            await channel.send({ embeds: [embed] });
          }
        } else {
          await channel.send({ embeds: [embed] });
        }
      }
    }

    await interaction.reply({
      content: `Support ticket opened for \`${orderId}\`. Our ops team will follow up with you shortly.`,
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  // --- ADMIN COMMANDS ---
  if (!commandName.startsWith('admin-')) return;
  if (!isAdminUser(interaction)) {
    await interaction.reply({
      content: 'Unauthorized: Admin Discord ID or Administrator permission required.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (commandName === 'admin-stats') {
    const windowChoice = interaction.options.getString('window') || 'today';
    const now = new Date();
    const start = new Date(now);
    if (windowChoice === 'today') {
      start.setHours(0, 0, 0, 0);
    } else if (windowChoice === 'week') {
      start.setDate(start.getDate() - 7);
    } else {
      start.setDate(start.getDate() - 30);
    }

    const orders = await prisma.order.findMany({
      where: { createdAt: { gte: start } },
      include: { product: { select: { costPaise: true } } },
    });

    const delivered = orders.filter((o) => o.status === 'delivered');
    const failed = orders.filter((o) => o.status === 'manual_review');
    const gmv = delivered.reduce((s, o) => s + o.amountPaise, 0);
    const creatorCut = delivered.reduce((s, o) => s + o.creatorCutPaise, 0);
    const margin = delivered.reduce(
      (s, o) => s + (o.amountPaise - o.product.costPaise - o.creatorCutPaise),
      0
    );

    const embed = new EmbedBuilder()
      .setColor(0xff4655)
      .setTitle(`KovaGG Stats (${windowChoice})`)
      .addFields(
        { name: 'GMV', value: formatINR(gmv), inline: true },
        { name: 'Delivered', value: String(delivered.length), inline: true },
        { name: 'Net Margin', value: formatINR(margin), inline: true },
        { name: 'Creator Commission', value: formatINR(creatorCut), inline: true },
        { name: 'Manual Review', value: String(failed.length), inline: true }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    return;
  }

  if (commandName === 'admin-float') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const balance = await getSupplierProvider().getBalance();
    const avgPackCostPaise = 81_000; // 1,000 VP benchmark
    const estOrders = Math.floor(balance.balancePaise / avgPackCostPaise);

    const embed = new EmbedBuilder()
      .setColor(0x22c55e)
      .setTitle('Supplier Wallet Float')
      .addFields(
        { name: 'Provider', value: balance.provider, inline: true },
        { name: 'Balance', value: formatINR(balance.balancePaise), inline: true },
        { name: 'Est. 1,000 VP Orders Left', value: String(estOrders), inline: true }
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
    return;
  }

  if (commandName === 'admin-order') {
    const orderId = interaction.options.getString('order_id', true).trim();
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { product: true, creator: true },
    });
    if (!order) {
      await interaction.reply({ content: 'Order not found.', flags: MessageFlags.Ephemeral });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0xff4655)
      .setTitle(`Admin Order Inspect · ${order.id}`)
      .addFields(
        { name: 'Status', value: `\`${order.status}\``, inline: true },
        { name: 'Pack', value: order.product.title, inline: true },
        { name: 'Amount', value: formatINR(order.amountPaise), inline: true },
        { name: 'Buyer Email', value: order.buyerEmail, inline: true },
        { name: 'Razorpay Payment', value: order.pgPaymentId || 'None', inline: true },
        { name: 'Supplier Ref', value: order.supplierOrderRef || 'None', inline: true },
        { name: 'Discord DM', value: `\`${order.discordDmStatus}\``, inline: true },
        { name: 'Creator', value: order.creator?.slug || 'Direct', inline: true },
        { name: 'Failure Reason', value: order.failureReason || 'None' }
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    return;
  }

  if (commandName === 'admin-retry') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const orderId = interaction.options.getString('order_id', true).trim();
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      await interaction.editReply('Order not found.');
      return;
    }
    const outcome = await fulfillPaidOrder({
      orderId: order.id,
      pgPaymentId: order.pgPaymentId || `admin_retry_${Date.now()}`,
      allowManualRetry: true,
    });
    await interaction.editReply(
      `Retry result for \`${orderId}\`: **${outcome.status}**${outcome.failureReason ? ` (${outcome.failureReason})` : ''}`
    );
    return;
  }

  if (commandName === 'admin-deliver') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const orderId = interaction.options.getString('order_id', true).trim();
    const code = interaction.options.getString('code', true).trim();
    const outcome = await manualDeliverOrder({ orderId, rawCode: code });
    await interaction.editReply(
      `Manual deliver for \`${orderId}\`: **${outcome.status}** (DM: \`${outcome.discordDmStatus ?? 'skipped'}\`)`
    );
    return;
  }

  if (commandName === 'admin-refund') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const orderId = interaction.options.getString('order_id', true).trim();
    const res = await refundOrder({ orderId, reason: 'Admin Discord refund' });
    await interaction.editReply(res.ok ? `Refunded \`${orderId}\`: ${res.message}` : `Failed: ${res.message}`);
    return;
  }

  if (commandName === 'admin-stock') {
    const sku = interaction.options.getString('sku', true).trim();
    const state = interaction.options.getString('state', true);
    const inStock = state === 'on';
    const updated = await prisma.product
      .update({
        where: { sku },
        data: { inStock },
      })
      .catch(() => null);

    if (!updated) {
      await interaction.reply({ content: `SKU \`${sku}\` not found.`, flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.reply({
      content: `Updated \`${sku}\` stock to **${inStock ? 'IN STOCK' : 'OUT OF STOCK'}**.`,
      flags: MessageFlags.Ephemeral,
    });
  }
}

export async function handleOpsButton(interaction: ButtonInteraction): Promise<void> {
  if (!isAdminUser(interaction)) {
    await interaction.reply({
      content: 'Unauthorized: Only KovaGG ops admins can trigger retry or refund actions.',
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  const [action, orderId] = interaction.customId.split(':');
  if (!orderId) return;

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  if (action === 'ops_retry') {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      await interaction.editReply(`Order \`${orderId}\` not found.`);
      return;
    }
    const outcome = await fulfillPaidOrder({
      orderId: order.id,
      pgPaymentId: order.pgPaymentId || `ops_retry_${Date.now()}`,
      allowManualRetry: true,
    });
    await interaction.editReply(`Retry outcome for \`${orderId}\`: **${outcome.status}**`);
    return;
  }

  if (action === 'ops_refund') {
    const res = await refundOrder({ orderId, reason: 'Ops button refund' });
    await interaction.editReply(res.ok ? `Refunded \`${orderId}\`: ${res.message}` : `Failed: ${res.message}`);
  }
}
