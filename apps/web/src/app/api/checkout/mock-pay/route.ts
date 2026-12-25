import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@kovagg/db';
import { fulfillPaidOrder, isRazorpayMockMode, verifyOrderViewToken } from '@kovagg/core';

const mockPaySchema = z.object({
  orderId: z.string().min(4),
  viewToken: z.string().min(8),
});

/**
 * Sandbox-only endpoint that signs a Razorpay `payment.captured` payload with HMAC-SHA256
 * and invokes webhook fulfillment, disabled automatically when live Razorpay keys are configured.
 */
export async function POST(req: NextRequest) {
  if (!isRazorpayMockMode()) {
    return NextResponse.json(
      { error: 'Mock payment endpoint is disabled in live Razorpay mode.' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = mockPaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Missing orderId or viewToken' }, { status: 400 });
  }

  const order = await prisma.order.findUnique({
    where: { id: parsed.data.orderId },
    select: { id: true, pgOrderId: true, viewTokenHash: true, amountPaise: true },
  });
  if (!order || !verifyOrderViewToken(order.id, parsed.data.viewToken, order.viewTokenHash)) {
    return NextResponse.json({ error: 'Unauthorized order reference' }, { status: 401 });
  }

  const pgPaymentId = `pay_mock_${crypto.randomBytes(6).toString('hex')}`;
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'dev_razorpay_webhook_secret';
  const payload = JSON.stringify({
    entity: 'event',
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: pgPaymentId,
          order_id: order.pgOrderId,
          amount: order.amountPaise,
          currency: 'INR',
          status: 'captured',
        },
      },
    },
  });

  // Verify HMAC-SHA256 signature just like the live Razorpay webhook
  const signature = crypto
    .createHmac('sha256', webhookSecret)
    .update(payload)
    .digest('hex');

  const expectedSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(payload)
    .digest('hex');

  if (signature !== expectedSig) {
    return NextResponse.json({ error: 'Signature mismatch' }, { status: 401 });
  }

  const outcome = await fulfillPaidOrder({
    pgOrderId: order.pgOrderId,
    pgPaymentId,
  });

  return NextResponse.json({ ok: true, outcome });
}
