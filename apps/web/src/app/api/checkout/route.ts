import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@kovagg/db';
import {
  checkRateLimit,
  createRazorpayOrder,
  generateOrderViewToken,
  isRazorpayMockMode,
} from '@kovagg/core';
import { getClientIp } from '@/lib/auth';

const checkoutSchema = z.object({
  sku: z.string().min(3).max(64),
  buyerEmail: z.string().email().max(160),
  buyerDiscordId: z
    .string()
    .trim()
    .max(40)
    .optional()
    .or(z.literal('')),
  creatorSlug: z.string().trim().max(64).optional().nullable(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`checkout:${ip}`, 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many checkout attempts. Please wait a moment and try again.' },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please provide a valid email and VP pack selection.' },
      { status: 400 }
    );
  }

  const email = parsed.data.buyerEmail.trim().toLowerCase();
  const rawDiscord = parsed.data.buyerDiscordId?.trim() || '';

  // Accept numeric Discord user ID directly; otherwise resolve verified link by email
  let resolvedDiscordId: string | null = /^\d{17,20}$/.test(rawDiscord) ? rawDiscord : null;
  if (!resolvedDiscordId) {
    const link = await prisma.discordLink.findFirst({
      where: { email, verified: true },
      select: { discordUserId: true },
    });
    if (link) {
      resolvedDiscordId = link.discordUserId;
    }
  }

  const product = await prisma.product.findUnique({
    where: { sku: parsed.data.sku },
  });

  if (!product) {
    return NextResponse.json({ error: 'Selected VP pack was not found.' }, { status: 404 });
  }
  if (!product.inStock) {
    return NextResponse.json(
      { error: 'This VP pack is currently out of stock. Please pick another pack.' },
      { status: 409 }
    );
  }

  // Attribution: HttpOnly kovagg_ref cookie takes priority, fallback to explicit creatorSlug on /c/[slug]
  const refSlug = req.cookies.get('kovagg_ref')?.value || parsed.data.creatorSlug || null;
  let creator = null;
  if (refSlug) {
    creator = await prisma.creator.findFirst({
      where: { slug: refSlug.toLowerCase(), isActive: true },
      select: { id: true, slug: true, displayName: true, commissionBps: true },
    });
  }

  const orderId = `kov_${crypto.randomBytes(6).toString('hex')}`;
  const idempotencyKey = `idem_${orderId}_${crypto.randomBytes(4).toString('hex')}`;
  const { token: viewToken, tokenHash: viewTokenHash } = generateOrderViewToken(orderId);

  const rzpOrder = await createRazorpayOrder({
    amountPaise: product.retailPaise,
    receipt: orderId,
    notes: {
      kovagg_order_id: orderId,
      sku: product.sku,
      creator_slug: creator?.slug ?? 'direct',
    },
  });

  await prisma.order.create({
    data: {
      id: orderId,
      idempotencyKey,
      buyerEmail: email,
      buyerDiscordId: resolvedDiscordId,
      productId: product.id,
      creatorId: creator?.id ?? null,
      amountPaise: product.retailPaise,
      pgOrderId: rzpOrder.id,
      status: 'pending',
      viewTokenHash,
    },
  });

  return NextResponse.json({
    orderId,
    viewToken,
    pgOrderId: rzpOrder.id,
    amountPaise: product.retailPaise,
    currency: 'INR',
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_mock_kovagg',
    razorpayMode: isRazorpayMockMode() ? 'mock' : 'live',
    productTitle: product.title,
    creatorName: creator?.displayName ?? null,
  });
}
