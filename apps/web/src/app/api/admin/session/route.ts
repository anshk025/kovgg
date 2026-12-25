import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { signSessionPayload } from '@kovagg/core';

const loginSchema = z.object({
  secret: z.string().min(1),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Admin secret required' }, { status: 400 });
  }

  const expected = process.env.ADMIN_DASHBOARD_SECRET || 'dev_admin_secret_change_in_prod';
  if (parsed.data.secret !== expected) {
    return NextResponse.json({ error: 'Invalid admin passphrase' }, { status: 401 });
  }

  const token = signSessionPayload({
    role: 'admin',
    exp: Date.now() + 24 * 60 * 60 * 1000,
  });

  const res = NextResponse.json({ ok: true });
  res.cookies.set('kovagg_admin_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60,
    path: '/',
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete('kovagg_admin_session');
  return res;
}
