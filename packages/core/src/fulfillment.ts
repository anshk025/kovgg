import { DiscordDmStatus, prisma } from '@kovagg/db';
import { encryptCode } from './crypto.js';
import { notifyDiscordBot } from './discord-notify.js';
import { sendOrderCodeEmail, sendOrderRefundEmail } from './email.js';
import { refundRazorpayPayment } from './razorpay.js';
import { getSupplierProvider, purchaseWithRetry } from './suppliers/index.js';

export interface FulfillmentOutcome {
  status: 'delivered' | 'manual_review' | 'already_processed' | 'not_found';
  orderId: string;
  discordDmStatus?: DiscordDmStatus;
  failureReason?: string;
}

function getBaseAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

/**
 * Resolves the effective Discord user ID from either the order input or a verified DiscordLink by email.
 */
async function resolveBuyerDiscordId(
  directDiscordId: string | null,
  buyerEmail: string
): Promise<string | null> {
  if (directDiscordId) return directDiscordId;
  const link = await prisma.discordLink.findFirst({
    where: { email: buyerEmail.toLowerCase(), verified: true },
    select: { discordUserId: true },
  });
  return link?.discordUserId ?? null;
}

/**
 * Atomically transitions an order into `fulfilling`, calls the B2B supplier with retries,
 * encrypts the VP code via AES-256-GCM, records creator cut, sends email + Discord DM/ops.
 */
export async function fulfillPaidOrder(params: {
  pgOrderId?: string;
  orderId?: string;
  pgPaymentId: string;
  allowManualRetry?: boolean;
  supplierOverride?: string;
}): Promise<FulfillmentOutcome> {
  const startedAt = Date.now();

  const order = await prisma.order.findFirst({
    where: params.orderId ? { id: params.orderId } : { pgOrderId: params.pgOrderId },
    include: { product: true, creator: true },
  });

  if (!order) {
    return { status: 'not_found', orderId: params.orderId || params.pgOrderId || '' };
  }

  if (
    order.status === 'delivered' ||
    order.status === 'fulfilling' ||
    order.status === 'refunded'
  ) {
    return { status: 'already_processed', orderId: order.id };
  }

  if (order.status === 'manual_review' && !params.allowManualRetry) {
    return { status: 'already_processed', orderId: order.id };
  }

  if (params.pgPaymentId && order.pgPaymentId !== params.pgPaymentId) {
    const existingByPayment = await prisma.order.findUnique({
      where: { pgPaymentId: params.pgPaymentId },
      select: { id: true },
    });
    if (existingByPayment && existingByPayment.id !== order.id) {
      return { status: 'already_processed', orderId: order.id };
    }
  }

  const allowedStatuses = params.allowManualRetry
    ? (['pending', 'paid', 'manual_review'] as const)
    : (['pending', 'paid'] as const);

  let lockClaimed = false;
  try {
    const updated = await prisma.order.updateMany({
      where: {
        id: order.id,
        status: { in: [...allowedStatuses] },
      },
      data: {
        status: 'fulfilling',
        pgPaymentId: params.pgPaymentId || order.pgPaymentId,
        failureReason: null,
      },
    });
    lockClaimed = updated.count === 1;
  } catch (err: unknown) {
    // Unique constraint on pg_payment_id means another webhook already claimed this payment
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002') {
      return { status: 'already_processed', orderId: order.id };
    }
    throw err;
  }

  if (!lockClaimed) {
    return { status: 'already_processed', orderId: order.id };
  }

  const supplier = getSupplierProvider(params.supplierOverride);

  try {
    const purchase = await purchaseWithRetry(
      supplier,
      {
        sku: order.product.supplierSku,
        idempotencyKey: order.idempotencyKey,
      },
      2
    );

    const encryptedCode = encryptCode(purchase.code);
    const creatorCutPaise =
      order.creator && order.creator.isActive
        ? Math.floor((order.amountPaise * order.creator.commissionBps) / 10_000)
        : 0;

    const resolvedDiscordId = await resolveBuyerDiscordId(order.buyerDiscordId, order.buyerEmail);

    await prisma.order.update({
      where: { id: order.id },
      data: {
        status: 'delivered',
        encryptedCode,
        supplierOrderRef: purchase.supplierOrderRef,
        creatorCutPaise,
        buyerDiscordId: resolvedDiscordId,
        deliveredAt: new Date(),
        failureReason: null,
      },
    });

    // Send email receipt (do not fail delivery if email provider hiccups)
    const orderUrl = `${getBaseAppUrl()}/orders/${order.id}`;
    await sendOrderCodeEmail({
      to: order.buyerEmail,
      orderId: order.id,
      productTitle: order.product.title,
      amountPaise: order.amountPaise,
      redeemCode: purchase.code,
      creatorName: order.creator?.displayName ?? null,
      orderUrl,
    }).catch((err) => {
      console.error(`[fulfillment] Email receipt failed for ${order.id}:`, (err as Error).message);
    });

    // Notify Discord bot for DM + #kovagg-ops log (never logs raw code to ops)
    const latencyMs = Date.now() - startedAt;
    const botRes = await notifyDiscordBot({
      type: 'order.delivered',
      orderId: order.id,
      buyerDiscordId: resolvedDiscordId,
      productTitle: order.product.title,
      amountPaise: order.amountPaise,
      creatorName: order.creator?.displayName ?? null,
      redeemCode: purchase.code,
      latencyMs,
    });

    let finalDmStatus: DiscordDmStatus = 'skipped';
    if (botRes.dmStatus) {
      finalDmStatus = botRes.dmStatus;
      await prisma.order.update({
        where: { id: order.id },
        data: { discordDmStatus: finalDmStatus },
      });
    }

    return {
      status: 'delivered',
      orderId: order.id,
      discordDmStatus: finalDmStatus,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unknown fulfillment failure';

    await prisma.$transaction([
      prisma.order.update({
        where: { id: order.id },
        data: {
          status: 'manual_review',
          failureReason: reason.slice(0, 500),
        },
      }),
      prisma.adminAlert.create({
        data: {
          type: 'fulfillment_failed',
          message: `Order ${order.id} (${order.product.sku}) moved to manual_review: ${reason.slice(0, 240)}`,
        },
      }),
    ]);

    await notifyDiscordBot({
      type: 'order.manual_review',
      orderId: order.id,
      productTitle: order.product.title,
      amountPaise: order.amountPaise,
      reason: reason.slice(0, 300),
      pgPaymentId: params.pgPaymentId || order.pgPaymentId,
    });

    return {
      status: 'manual_review',
      orderId: order.id,
      failureReason: reason,
    };
  }
}

/**
 * Manually fulfills an order in `manual_review` / `paid` status with an operator-supplied VP code.
 */
export async function manualDeliverOrder(params: {
  orderId: string;
  rawCode: string;
}): Promise<FulfillmentOutcome> {
  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
    include: { product: true, creator: true },
  });
  if (!order) {
    return { status: 'not_found', orderId: params.orderId };
  }
  if (order.status === 'delivered' || order.status === 'refunded') {
    return { status: 'already_processed', orderId: order.id };
  }

  const encryptedCode = encryptCode(params.rawCode.trim());
  const creatorCutPaise =
    order.creator && order.creator.isActive
      ? Math.floor((order.amountPaise * order.creator.commissionBps) / 10_000)
      : 0;
  const resolvedDiscordId = await resolveBuyerDiscordId(order.buyerDiscordId, order.buyerEmail);

  await prisma.order.update({
    where: { id: order.id },
    data: {
      status: 'delivered',
      encryptedCode,
      supplierOrderRef: order.supplierOrderRef ?? `MANUAL-${Date.now()}`,
      creatorCutPaise,
      buyerDiscordId: resolvedDiscordId,
      deliveredAt: new Date(),
      failureReason: null,
    },
  });

  await sendOrderCodeEmail({
    to: order.buyerEmail,
    orderId: order.id,
    productTitle: order.product.title,
    amountPaise: order.amountPaise,
    redeemCode: params.rawCode.trim(),
    creatorName: order.creator?.displayName ?? null,
    orderUrl: `${getBaseAppUrl()}/orders/${order.id}`,
  }).catch((err) => {
    console.error(`[manualDeliver] Email failed for ${order.id}:`, (err as Error).message);
  });

  const botRes = await notifyDiscordBot({
    type: 'order.delivered',
    orderId: order.id,
    buyerDiscordId: resolvedDiscordId,
    productTitle: order.product.title,
    amountPaise: order.amountPaise,
    creatorName: order.creator?.displayName ?? null,
    redeemCode: params.rawCode.trim(),
    latencyMs: 0,
  });

  if (botRes.dmStatus) {
    await prisma.order.update({
      where: { id: order.id },
      data: { discordDmStatus: botRes.dmStatus },
    });
  }

  return {
    status: 'delivered',
    orderId: order.id,
    discordDmStatus: botRes.dmStatus ?? 'skipped',
  };
}

/**
 * Refunds an order via Razorpay API, updates DB status to `refunded`, and notifies buyer.
 */
export async function refundOrder(params: {
  orderId: string;
  reason?: string;
}): Promise<{ ok: boolean; refundId?: string; message: string }> {
  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
    include: { product: true },
  });
  if (!order) {
    return { ok: false, message: 'Order not found' };
  }
  if (order.status === 'refunded') {
    return { ok: true, message: 'Order already refunded' };
  }
  if (!order.pgPaymentId) {
    return { ok: false, message: 'Order has no captured Razorpay payment ID to refund' };
  }

  const refund = await refundRazorpayPayment({
    pgPaymentId: order.pgPaymentId,
    amountPaise: order.amountPaise,
    notes: { orderId: order.id, reason: params.reason || 'Admin refund' },
  });

  const resolvedDiscordId = await resolveBuyerDiscordId(order.buyerDiscordId, order.buyerEmail);

  await prisma.order.update({
    where: { id: order.id },
    data: {
      status: 'refunded',
      failureReason: params.reason || 'Refunded by admin',
    },
  });

  await sendOrderRefundEmail({
    to: order.buyerEmail,
    orderId: order.id,
    productTitle: order.product.title,
    amountPaise: order.amountPaise,
    reason: params.reason,
  }).catch(() => {});

  await notifyDiscordBot({
    type: 'order.refunded',
    orderId: order.id,
    buyerDiscordId: resolvedDiscordId,
    productTitle: order.product.title,
    amountPaise: order.amountPaise,
    reason: params.reason || 'Refund processed by KovaGG ops',
  });

  return { ok: true, refundId: refund.id, message: `Refund ${refund.id} processed` };
}
