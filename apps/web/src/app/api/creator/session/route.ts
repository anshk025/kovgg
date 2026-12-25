import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@kovagg/db';
import { signSessionPayload } from '@kovagg/core';

const sessionSchema = z.object({
  slug: z.string().min(2).max(64),
  email: z.string().email(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = sessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Provide a valid creator slug and email.' }, { status: 400 });
  }

  const creator = await prisma.creator.findFirst({
    where: {
      slug: parsed.data.slug.trim().toLowerCase(),
      email: parsed.data.email.trim().toLowerCase(),
      isActive: true,
    },
  });

  if (!creator) {
    return NextResponse.json(
      { error: 'No active creator found matching that slug and email.' },
      { status: 401 }
    );
  }

  const token = signSessionPayload({
    role: 'creator',
    creatorId: creator.id,
    slug: creator.slug,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });

  const res = NextResponse.json({ ok: true, slug: creator.slug });
  res.cookies.set('kovagg_creator_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60,
    path: '/',
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete('kovagg_creator_session');
  return res;
}
