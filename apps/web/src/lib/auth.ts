import { NextRequest } from 'next/server';
import { verifySessionPayload } from '@kovagg/core';

export interface AdminSession {
  role: 'admin';
  exp: number;
}

export interface CreatorSession {
  role: 'creator';
  creatorId: string;
  slug: string;
  exp: number;
}

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    return xff.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip') || '127.0.0.1';
}

export function isAdminAuthenticated(req: NextRequest): boolean {
  const headerSecret = req.headers.get('x-admin-secret');
  const expectedSecret = process.env.ADMIN_DASHBOARD_SECRET || 'dev_admin_secret_change_in_prod';
  if (headerSecret && headerSecret === expectedSecret) {
    return true;
  }

  const cookieToken = req.cookies.get('kovagg_admin_session')?.value;
  const session = verifySessionPayload<AdminSession & Record<string, unknown>>(cookieToken);
  return session?.role === 'admin';
}

export function getCreatorSession(req: NextRequest): CreatorSession | null {
  const cookieToken = req.cookies.get('kovagg_creator_session')?.value;
  const session = verifySessionPayload<CreatorSession & Record<string, unknown>>(cookieToken);
  if (session?.role === 'creator' && session.creatorId && session.slug) {
    return session;
  }
  return null;
}
