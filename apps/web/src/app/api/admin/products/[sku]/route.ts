import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@kovagg/db';
import { isAdminAuthenticated } from '@/lib/auth';

const updateProductSchema = z.object({
  inStock: z.boolean().optional(),
  retailPaise: z.number().int().positive().optional(),
  costPaise: z.number().int().positive().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ sku: string }> }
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

  const parsed = updateProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid product fields' }, { status: 400 });
  }

  const { sku } = await context.params;
  const product = await prisma.product.update({
    where: { sku },
    data: parsed.data,
  });

  return NextResponse.json({ ok: true, product });
}
