import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@kovagg/db';
import { getCreatorSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}

export async function GET(req: NextRequest) {
  const session = getCreatorSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const creator = await prisma.creator.findUnique({
    where: { id: session.creatorId },
    include: {
      orders: {
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { product: { select: { title: true, vpAmount: true, sku: true } } },
      },
      payouts: {
        orderBy: { periodEnd: 'desc' },
        take: 25,
      },
    },
  });

  if (!creator) {
    return NextResponse.json({ error: 'Creator not found' }, { status: 404 });
  }

  const deliveredOrders = creator.orders.filter((o) => o.status === 'delivered');
  const grossPaise = deliveredOrders.reduce((sum, o) => sum + o.amountPaise, 0);
  const totalEarnedPaise = deliveredOrders.reduce((sum, o) => sum + o.creatorCutPaise, 0);
  const paidOutPaise = creator.payouts
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + p.totalPaise, 0);
  const pendingPayoutPaise = Math.max(0, totalEarnedPaise - paidOutPaise);

  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'kovagg.in';

  return NextResponse.json({
    creator: {
      id: creator.id,
      slug: creator.slug,
      displayName: creator.displayName,
      avatarUrl: creator.avatarUrl,
      bio: creator.bio,
      commissionBps: creator.commissionBps,
      upiOrBankRef: creator.upiOrBankRef,
      email: creator.email,
      shareUrl: `https://${creator.slug}.${rootDomain}`,
      localSharePath: `/c/${creator.slug}`,
    },
    stats: {
      deliveredCount: deliveredOrders.length,
      grossPaise,
      totalEarnedPaise,
      paidOutPaise,
      pendingPayoutPaise,
      payoutThresholdPaise: 50_000,
    },
    orders: creator.orders.map((o) => ({
      id: o.id,
      buyerMasked: maskEmail(o.buyerEmail),
      productTitle: o.product.title,
      vpAmount: o.product.vpAmount,
      amountPaise: o.amountPaise,
      creatorCutPaise: o.creatorCutPaise,
      status: o.status,
      createdAt: o.createdAt.toISOString(),
      deliveredAt: o.deliveredAt?.toISOString() ?? null,
    })),
    payouts: creator.payouts.map((p) => ({
      id: p.id,
      periodStart: p.periodStart.toISOString(),
      periodEnd: p.periodEnd.toISOString(),
      totalPaise: p.totalPaise,
      status: p.status,
      transferRef: p.transferRef,
      paidAt: p.paidAt?.toISOString() ?? null,
    })),
  });
}
