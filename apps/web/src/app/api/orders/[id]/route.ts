import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@kovagg/db';
import { checkRateLimit, decryptCode, verifyOrderViewToken } from '@kovagg/core';
import { getClientIp } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`order_view:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  const { id } = await context.params;
  const token = req.nextUrl.searchParams.get('token') || '';

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      product: {
        select: {
          sku: true,
          title: true,
          vpAmount: true,
          region: true,
        },
      },
      creator: {
        select: {
          slug: true,
          displayName: true,
        },
      },
    },
  });

  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  if (!verifyOrderViewToken(order.id, token, order.viewTokenHash)) {
    return NextResponse.json({ error: 'Invalid or missing order access token' }, { status: 401 });
  }

  let redeemCode: string | null = null;
  if (order.status === 'delivered' && order.encryptedCode) {
    try {
      redeemCode = decryptCode(order.encryptedCode);
    } catch {
      redeemCode = null;
    }
  }

  return NextResponse.json({
    order: {
      id: order.id,
      status: order.status,
      amountPaise: order.amountPaise,
      buyerEmail: order.buyerEmail,
      discordDmStatus: order.discordDmStatus,
      failureReason: order.status === 'manual_review' ? 'Pending manual supplier verification' : order.failureReason,
      createdAt: order.createdAt.toISOString(),
      deliveredAt: order.deliveredAt?.toISOString() ?? null,
      product: order.product,
      creator: order.creator,
      redeemCode,
    },
  });
}
