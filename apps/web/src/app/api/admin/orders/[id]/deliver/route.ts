import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { manualDeliverOrder } from '@kovagg/core';
import { isAdminAuthenticated } from '@/lib/auth';

const deliverSchema = z.object({
  code: z.string().min(4).max(120),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = deliverSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid VP redeem code required' }, { status: 400 });
  }

  const { id } = await context.params;
  const outcome = await manualDeliverOrder({ orderId: id, rawCode: parsed.data.code });
  if (outcome.status === 'not_found') {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, outcome });
}
