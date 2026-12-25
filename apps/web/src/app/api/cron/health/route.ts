import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@kovagg/db';
import { getSupplierProvider, notifyDiscordBot } from '@kovagg/core';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const expectedSecret = process.env.CRON_SECRET || 'dev_cron_secret_change_in_prod';
  const authHeader = req.headers.get('authorization');
  const querySecret = req.nextUrl.searchParams.get('secret');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : querySecret;

  if (token !== expectedSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const thresholdPaise = Number(process.env.SUPPLIER_LOW_FLOAT_PAISE || '500000');
  const supplier = getSupplierProvider();

  try {
    const balance = await supplier.getBalance();
    const isLow = balance.balancePaise < thresholdPaise;

    if (isLow) {
      const recentAlert = await prisma.adminAlert.findFirst({
        where: {
          type: 'low_float',
          resolved: false,
          createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
        },
      });

      if (!recentAlert) {
        await prisma.adminAlert.create({
          data: {
            type: 'low_float',
            message: `Supplier (${balance.provider}) float is low: ₹${Math.round(balance.balancePaise / 100)} (threshold ₹${Math.round(thresholdPaise / 100)}).`,
          },
        });
      }

      await notifyDiscordBot({
        type: 'health.low_float',
        provider: balance.provider,
        balancePaise: balance.balancePaise,
        thresholdPaise,
      });
    }

    return NextResponse.json({
      ok: true,
      provider: balance.provider,
      balancePaise: balance.balancePaise,
      thresholdPaise,
      lowFloat: isLow,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Supplier health check failed';
    return NextResponse.json({ ok: false, error: msg }, { status: 502 });
  }
}
