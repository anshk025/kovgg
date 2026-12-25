import { cookies } from 'next/headers';
import { prisma } from '@kovagg/db';
import { Shell } from '@/components/Shell';
import { StorefrontClient } from '@/components/StorefrontClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const cookieStore = await cookies();
  const refSlug = cookieStore.get('kovagg_ref')?.value || null;

  const [products, creator] = await Promise.all([
    prisma.product.findMany({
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
      },
    }),
    refSlug
      ? prisma.creator.findFirst({
          where: { slug: refSlug.toLowerCase(), isActive: true },
          select: {
            slug: true,
            displayName: true,
            avatarUrl: true,
            bio: true,
            commissionBps: true,
          },
        })
      : Promise.resolve(null),
  ]);

  return (
    <Shell>
      <StorefrontClient products={products} creator={creator} />
    </Shell>
  );
}
