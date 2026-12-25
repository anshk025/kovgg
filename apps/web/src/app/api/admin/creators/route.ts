import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@kovagg/db';
import { isAdminAuthenticated } from '@/lib/auth';

const creatorSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/).min(2).max(32),
  displayName: z.string().min(2).max(60),
  email: z.string().email(),
  upiOrBankRef: z.string().min(3).max(80),
  commissionBps: z.number().int().min(50).max(2000).default(200),
  bio: z.string().max(240).optional(),
});

const toggleSchema = z.object({
  id: z.string().min(2),
  isActive: z.boolean(),
});

export async function POST(req: NextRequest) {
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const toggle = toggleSchema.safeParse(body);
  if (toggle.success) {
    const updated = await prisma.creator.update({
      where: { id: toggle.data.id },
      data: { isActive: toggle.data.isActive },
    });
    return NextResponse.json({ ok: true, creator: updated });
  }

  const parsed = creatorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid creator details' }, { status: 400 });
  }

  const created = await prisma.creator.create({
    data: {
      slug: parsed.data.slug.toLowerCase(),
      displayName: parsed.data.displayName.trim(),
      email: parsed.data.email.trim().toLowerCase(),
      upiOrBankRef: parsed.data.upiOrBankRef.trim(),
      commissionBps: parsed.data.commissionBps,
      bio: parsed.data.bio?.trim() || null,
      avatarUrl: `https://api.dicebear.com/9.x/shapes/svg?seed=${encodeURIComponent(parsed.data.slug)}&backgroundColor=0e1117`,
    },
  });

  return NextResponse.json({ ok: true, creator: created });
}
