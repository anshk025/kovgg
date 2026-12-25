import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { refundOrder } from '@kovagg/core';
import { isAdminAuthenticated } from '@/lib/auth';

const refundSchema = z.object({
  reason: z.string().max(300).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    // optional body
  }

  const parsed = refundSchema.safeParse(body);
  const { id } = await context.params;
  const result = await refundOrder({
    orderId: id,
    reason: parsed.success ? parsed.data.reason : undefined,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: 400 });
  }
  return NextResponse.json(result);
}
