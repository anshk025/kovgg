import { NextResponse } from 'next/server';
import { prisma } from '@kovagg/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const products = await prisma.product.findMany({
    where: { region: 'IN' },
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      sku: true,
      title: true,
      vpAmount: true,
      region: true,
      retailPaise: true,
      inStock: true,
      sortOrder: true,
    },
  });

  return NextResponse.json({ products });
}
