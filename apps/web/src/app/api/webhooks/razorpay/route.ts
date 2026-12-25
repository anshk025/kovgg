import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@kovagg/db';
import { fulfillPaidOrder, verifyRazorpayWebhookSignature } from '@kovagg/core';

export const dynamic = 'force-dynamic';

interface RazorpayWebhookBody {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        status?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
      };
    };
  };
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-razorpay-signature');
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'dev_razorpay_webhook_secret';

  if (!verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
    await prisma.adminAlert
      .create({
        data: {
          type: 'webhook_error',
          message: 'Rejected Razorpay webhook due to invalid x-razorpay-signature.',
        },
      })
      .catch(() => {});
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  let parsed: RazorpayWebhookBody;
  try {
    parsed = JSON.parse(rawBody) as RazorpayWebhookBody;
  } catch {
    return NextResponse.json({ error: 'Malformed JSON webhook body' }, { status: 400 });
  }

  const eventName = parsed.event;
  if (eventName !== 'payment.captured' && eventName !== 'order.paid') {
    return NextResponse.json({ ok: true, ignored: eventName ?? 'unknown' });
  }

  const paymentEntity = parsed.payload?.payment?.entity;
  const orderEntity = parsed.payload?.order?.entity;
  const pgOrderId = paymentEntity?.order_id || orderEntity?.id;
  const pgPaymentId = paymentEntity?.id;

  if (!pgOrderId || !pgPaymentId) {
    return NextResponse.json({ ok: true, ignored: 'missing_order_or_payment_id' });
  }

  const outcome = await fulfillPaidOrder({
    pgOrderId,
    pgPaymentId,
  });

  if (outcome.status === 'not_found') {
    await prisma.adminAlert
      .create({
        data: {
          type: 'webhook_error',
          message: `Received ${eventName} for unknown pgOrderId=${pgOrderId} (payment=${pgPaymentId}).`,
        },
      })
      .catch(() => {});
    return NextResponse.json({ ok: true, status: 'not_found' });
  }

  return NextResponse.json({ ok: true, outcome });
}
