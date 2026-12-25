import { notFound } from 'next/navigation';
import { prisma } from '@kovagg/db';
import { Shell } from '@/components/Shell';
import { StorefrontClient } from '@/components/StorefrontClient';

export const dynamic = 'force-dynamic';

export default async function CreatorStorefrontPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const creator = await prisma.creator.findFirst({
    where: { slug: slug.toLowerCase(), isActive: true },
    select: {
      slug: true,
      displayName: true,
      avatarUrl: true,
      bio: true,
      commissionBps: true,
    },
  });

  if (!creator) {
    notFound();
  }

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
    },
  });

  return (
    <Shell
      creatorBanner={
        <div className="border-t border-white/[0.06] bg-[#0E1117]/90">
          <div className="mx-auto flex max-w-[1160px] items-center justify-between px-4 py-1.5 text-xs sm:px-6">
            <span className="text-[#8B93A7]">
              Creator storefront ·{' '}
              <strong className="font-medium text-[#F4F6FA]">{creator.slug}.kovagg.in</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#F4F6FA]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#FF4655]" aria-hidden="true" />
              Supporting {creator.displayName}
            </span>
          </div>
        </div>
      }
    >
      <StorefrontClient products={products} creator={creator} />
    </Shell>
  );
}
