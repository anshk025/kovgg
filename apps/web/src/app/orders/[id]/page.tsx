import { prisma } from '@kovagg/db';
import { decryptCode, verifyOrderViewToken } from '@kovagg/core';
import { Shell } from '@/components/Shell';
import { OrderVaultClient } from '@/components/OrderVaultClient';

export const dynamic = 'force-dynamic';

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { id } = await params;
  const { token = '' } = await searchParams;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      product: {
        select: { sku: true, title: true, vpAmount: true, region: true },
      },
      creator: {
        select: { slug: true, displayName: true },
      },
    },
  });

  if (!order) {
    return (
      <Shell>
        <OrderVaultClient
          orderId={id}
          token={token}
          initialOrder={null}
          initialError="Order ID not found."
        />
      </Shell>
    );
  }

  if (!verifyOrderViewToken(order.id, token, order.viewTokenHash)) {
    return (
      <Shell>
        <OrderVaultClient
          orderId={id}
          token={token}
          initialOrder={null}
          initialError="Invalid or missing order vault access token."
        />
      </Shell>
    );
  }

  let redeemCode: string | null = null;
  if (order.status === 'delivered' && order.encryptedCode) {
    try {
      redeemCode = decryptCode(order.encryptedCode);
    } catch {
      redeemCode = null;
    }
  }

  return (
    <Shell>
      <OrderVaultClient
        orderId={id}
        token={token}
        initialError={null}
        initialOrder={{
          id: order.id,
          status: order.status,
          amountPaise: order.amountPaise,
          buyerEmail: order.buyerEmail,
          discordDmStatus: order.discordDmStatus,
          failureReason:
            order.status === 'manual_review'
              ? 'Pending manual supplier verification'
              : order.failureReason,
          createdAt: order.createdAt.toISOString(),
          deliveredAt: order.deliveredAt?.toISOString() ?? null,
          product: order.product,
          creator: order.creator,
          redeemCode,
        }}
      />
    </Shell>
  );
}
