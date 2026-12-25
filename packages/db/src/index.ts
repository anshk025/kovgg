import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  __kovaggPrisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.__kovaggPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__kovaggPrisma = prisma;
}

export * from '@prisma/client';
export type { PrismaClient } from '@prisma/client';
