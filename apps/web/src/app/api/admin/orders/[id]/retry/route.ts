import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@kovagg/db';
import { fulfillPaidOrder } from '@kovagg/core';
import { isAdminAuthenticated } from '@/lib/auth';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  const outcome = await fulfillPaidOrder({
    orderId: order.id,
    pgPaymentId: order.pgPaymentId || `manual_retry_${Date.now()}`,
    allowManualRetry: true,
  });

  return NextResponse.json({ ok: true, outcome });
}
