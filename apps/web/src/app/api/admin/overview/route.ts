import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@kovagg/db';
import { getSupplierProvider } from '@kovagg/core';
import { isAdminAuthenticated } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [orders, products, creators, payouts, alerts] = await Promise.all([
    prisma.order.findMany({
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: {
        product: { select: { sku: true, title: true, costPaise: true } },
        creator: { select: { slug: true, displayName: true } },
      },
    }),
    prisma.product.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.creator.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        orders: {
          where: { status: 'delivered' },
          select: { amountPaise: true, creatorCutPaise: true },
        },
        payouts: {
          select: { id: true, totalPaise: true, status: true, transferRef: true, paidAt: true },
        },
      },
    }),
    prisma.creatorPayout.findMany({
      orderBy: { periodEnd: 'desc' },
      take: 30,
      include: { creator: { select: { slug: true, displayName: true, upiOrBankRef: true } } },
    }),
    prisma.adminAlert.findMany({
      where: { resolved: false },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  let supplierBalance: { provider: string; balancePaise: number; currency: string; error?: string };
  try {
    supplierBalance = await getSupplierProvider().getBalance();
  } catch (err) {
    supplierBalance = {
      provider: process.env.SUPPLIER_PROVIDER || 'mock',
      balancePaise: 0,
      currency: 'INR',
      error: err instanceof Error ? err.message : 'Unable to fetch balance',
    };
  }

  const delivered = orders.filter((o) => o.status === 'delivered');
  const gmvPaise = delivered.reduce((s, o) => s + o.amountPaise, 0);
  const netMarginPaise = delivered.reduce(
    (s, o) => s + (o.amountPaise - o.product.costPaise - o.creatorCutPaise),
    0
  );
  const creatorOwedPaise = creators.reduce((sum, c) => {
    const earned = c.orders.reduce((s, o) => s + o.creatorCutPaise, 0);
    const paid = c.payouts.filter((p) => p.status === 'paid').reduce((s, p) => s + p.totalPaise, 0);
    return sum + Math.max(0, earned - paid);
  }, 0);

  return NextResponse.json({
    metrics: {
      gmvPaise,
      deliveredCount: delivered.length,
      manualReviewCount: orders.filter((o) => o.status === 'manual_review').length,
      netMarginPaise,
      creatorOwedPaise,
    },
    supplierBalance,
    orders: orders.map((o) => ({
      id: o.id,
      status: o.status,
      buyerEmail: o.buyerEmail,
      buyerDiscordId: o.buyerDiscordId,
      productSku: o.product.sku,
      productTitle: o.product.title,
      creatorSlug: o.creator?.slug ?? null,
      amountPaise: o.amountPaise,
      creatorCutPaise: o.creatorCutPaise,
      pgOrderId: o.pgOrderId,
      pgPaymentId: o.pgPaymentId,
      supplierOrderRef: o.supplierOrderRef,
      discordDmStatus: o.discordDmStatus,
      failureReason: o.failureReason,
      createdAt: o.createdAt.toISOString(),
      deliveredAt: o.deliveredAt?.toISOString() ?? null,
    })),
    products,
    creators: creators.map((c) => {
      const earned = c.orders.reduce((s, o) => s + o.creatorCutPaise, 0);
      const paid = c.payouts.filter((p) => p.status === 'paid').reduce((s, p) => s + p.totalPaise, 0);
      const pendingBatches = c.payouts
        .filter((p) => p.status === 'pending')
        .reduce((s, p) => s + p.totalPaise, 0);
      return {
        id: c.id,
        slug: c.slug,
        displayName: c.displayName,
        email: c.email,
        upiOrBankRef: c.upiOrBankRef,
        commissionBps: c.commissionBps,
        isActive: c.isActive,
        deliveredCount: c.orders.length,
        grossPaise: c.orders.reduce((s, o) => s + o.amountPaise, 0),
        earnedPaise: earned,
        paidPaise: paid,
        unbatchedPaise: Math.max(0, earned - paid - pendingBatches),
      };
    }),
    payouts: payouts.map((p) => ({
      id: p.id,
      creatorSlug: p.creator.slug,
      creatorName: p.creator.displayName,
      upiOrBankRef: p.creator.upiOrBankRef,
      totalPaise: p.totalPaise,
      status: p.status,
      transferRef: p.transferRef,
      periodStart: p.periodStart.toISOString(),
      periodEnd: p.periodEnd.toISOString(),
      paidAt: p.paidAt?.toISOString() ?? null,
    })),
    alerts,
  });
}
