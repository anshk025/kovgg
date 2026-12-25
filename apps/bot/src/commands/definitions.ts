import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';

export const commandDefinitions = [
  new SlashCommandBuilder()
    .setName('stock')
    .setDescription('View live India Valorant Points packs, INR prices, and stock status'),

  new SlashCommandBuilder()
    .setName('link')
    .setDescription('Link your email to receive VP redeem codes directly via Discord DM')
    .addStringOption((opt) =>
      opt.setName('email').setDescription('Email used during KovaGG checkout').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('verify')
    .setDescription('Verify your 6-digit Discord linking code sent to your email')
    .addStringOption((opt) =>
      opt.setName('code').setDescription('6-digit numeric verification code').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('order')
    .setDescription('Privately check your KovaGG order status and VP redeem code')
    .addStringOption((opt) =>
      opt.setName('order_id').setDescription('KovaGG Order ID (e.g. kov_...)').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('support')
    .setDescription('Open a private support ticket with KovaGG ops for an order')
    .addStringOption((opt) =>
      opt.setName('order_id').setDescription('KovaGG Order ID').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('message').setDescription('Describe the issue').setRequired(true)
    ),

  // Admin slash commands
  new SlashCommandBuilder()
    .setName('admin-stats')
    .setDescription('[Admin] View KovaGG GMV, margin, creator cuts, and failed orders')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((opt) =>
      opt
        .setName('window')
        .setDescription('Reporting window')
        .setRequired(false)
        .addChoices(
          { name: 'Today', value: 'today' },
          { name: 'Week', value: 'week' },
          { name: 'Month', value: 'month' }
        )
    ),

  new SlashCommandBuilder()
    .setName('admin-float')
    .setDescription('[Admin] Query live B2B supplier wallet balance and estimated orders left')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  new SlashCommandBuilder()
    .setName('admin-order')
    .setDescription('[Admin] Inspect full order metadata and fulfillment telemetry')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((opt) =>
      opt.setName('order_id').setDescription('Order ID').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('admin-retry')
    .setDescription('[Admin] Retry B2B supplier fulfillment using the order idempotency key')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((opt) =>
      opt.setName('order_id').setDescription('Order ID').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('admin-deliver')
    .setDescription('[Admin] Manually fulfill a manual_review order with a VP code')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((opt) =>
      opt.setName('order_id').setDescription('Order ID').setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName('code').setDescription('VP Redeem Code').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('admin-refund')
    .setDescription('[Admin] Issue a live Razorpay refund and notify the buyer')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((opt) =>
      opt.setName('order_id').setDescription('Order ID').setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('admin-stock')
    .setDescription('[Admin] Toggle a VP pack in or out of stock on kovagg.in')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((opt) =>
      opt.setName('sku').setDescription('Product SKU (e.g. VAL-IN-475)').setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('state')
        .setDescription('Stock state')
        .setRequired(true)
        .addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' })
    ),
];
