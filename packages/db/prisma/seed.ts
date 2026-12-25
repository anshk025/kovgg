import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const products = [
    {
      sku: 'VAL-IN-475',
      supplierSku: 'RELOADLY-VAL-IN-475',
      title: '475 Valorant Points',
      vpAmount: 475,
      region: 'IN',
      retailPaise: 43500,
      costPaise: 40500,
      inStock: true,
      sortOrder: 1,
    },
    {
      sku: 'VAL-IN-1000',
      supplierSku: 'RELOADLY-VAL-IN-1000',
      title: '1,000 Valorant Points',
      vpAmount: 1000,
      region: 'IN',
      retailPaise: 87000,
      costPaise: 81000,
      inStock: true,
      sortOrder: 2,
    },
    {
      sku: 'VAL-IN-2050',
      supplierSku: 'RELOADLY-VAL-IN-2050',
      title: '2,050 Valorant Points',
      vpAmount: 2050,
      region: 'IN',
      retailPaise: 174000,
      costPaise: 162000,
      inStock: true,
      sortOrder: 3,
    },
    {
      sku: 'VAL-IN-2575',
      supplierSku: 'RELOADLY-VAL-IN-2575',
      title: '2,575 Valorant Points',
      vpAmount: 2575,
      region: 'IN',
      retailPaise: 217500,
      costPaise: 202500,
      inStock: true,
      sortOrder: 4,
    },
    {
      sku: 'VAL-IN-5350',
      supplierSku: 'RELOADLY-VAL-IN-5350',
      title: '5,350 Valorant Points',
      vpAmount: 5350,
      region: 'IN',
      retailPaise: 435000,
      costPaise: 404000,
      inStock: true,
      sortOrder: 5,
    },
  ];

  for (const product of products) {
    await prisma.product.upsert({
      where: { sku: product.sku },
      update: product,
      create: product,
    });
  }

  const creators = [
    {
      slug: 'harsh',
      displayName: 'Harsh',
      avatarUrl: 'https://api.dicebear.com/9.x/shapes/svg?seed=harsh-kovagg&backgroundColor=0e1117',
      bannerUrl: null,
      bio: 'Mumbai radiant grinder. Grab your India VP pins here — 2% goes straight to stream upgrades and tourney entry fees.',
      accentColor: '#FF4655',
      commissionBps: 200,
      upiOrBankRef: 'harsh@okaxis',
      email: 'harsh@kovagg.in',
      discordUserId: null,
      isActive: true,
    },
    {
      slug: 'demo',
      displayName: 'Demo Creator',
      avatarUrl: 'https://api.dicebear.com/9.x/shapes/svg?seed=demo-kovagg&backgroundColor=0e1117',
      bannerUrl: null,
      bio: 'Official KovaGG demo creator storefront for testing referral attribution, subdomain routing, and creator payouts.',
      accentColor: '#FF4655',
      commissionBps: 200,
      upiOrBankRef: 'demo@okicici',
      email: 'demo@kovagg.in',
      discordUserId: null,
      isActive: true,
    },
  ];

  for (const creator of creators) {
    await prisma.creator.upsert({
      where: { slug: creator.slug },
      update: creator,
      create: creator,
    });
  }

  console.log('Seeded 5 India VP products and 2 creators (harsh, demo).');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
