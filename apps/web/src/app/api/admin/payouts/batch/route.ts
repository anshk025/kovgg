import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@kovagg/db';
import { isAdminAuthenticated } from '@/lib/auth';

const PAYOUT_THRESHOLD_PAISE = 50_000; // ₹500 minimum batch

const markPaidSchema = z.object({
  payoutId: z.string().min(4),
  transferRef: z.string().min(3).max(80),
});

export async function POST(req: NextRequest) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    // empty body generates weekly batches
  }

  const markPaid = markPaidSchema.safeParse(body);
  if (markPaid.success) {
    const payout = await prisma.creatorPayout.update({
      where: { id: markPaid.data.payoutId },
      data: {
        status: 'paid',
        transferRef: markPaid.data.transferRef.trim(),
        paidAt: new Date(),
      },
    });
    return NextResponse.json({ ok: true, payout });
  }

  // Generate pending payout batches for creators with >= ₹500 unbatched delivered commission
  const creators = await prisma.creator.findMany({
    include: {
      orders: { where: { status: 'delivered' }, select: { creatorCutPaise: true, createdAt: true } },
      payouts: { select: { totalPaise: true } },
    },
  });

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const createdBatches = [];

  for (const creator of creators) {
    const totalEarned = creator.orders.reduce((s, o) => s + o.creatorCutPaise, 0);
    const totalBatched = creator.payouts.reduce((s, p) => s + p.totalPaise, 0);
    const unbatched = totalEarned - totalBatched;

    if (unbatched >= PAYOUT_THRESHOLD_PAISE) {
      const batch = await prisma.creatorPayout.create({
        data: {
          creatorId: creator.id,
          periodStart: weekAgo,
          periodEnd: now,
          totalPaise: unbatched,
          status: 'pending',
        },
      });
      createdBatches.push(batch);
    }
  }

  return NextResponse.json({
    ok: true,
    createdCount: createdBatches.length,
    batches: createdBatches,
  });
}
