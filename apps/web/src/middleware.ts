import { NextRequest, NextResponse } from 'next/server';

const SEVEN_DAYS_SECONDS = 60 * 60 * 24 * 7;

function extractCreatorSubdomain(hostHeader: string | null): string | null {
  if (!hostHeader) return null;
  const host = hostHeader.split(':')[0].toLowerCase().trim();
  const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'kovagg.in').toLowerCase();

  let sub: string | null = null;
  if (host.endsWith(`.${rootDomain}`)) {
    sub = host.slice(0, -(rootDomain.length + 1));
  } else if (host.endsWith('.localhost')) {
    sub = host.slice(0, -'.localhost'.length);
  }

  if (!sub || sub === 'www' || sub === 'api' || sub === 'admin') {
    return null;
  }
  return /^[a-z0-9-]+$/.test(sub) ? sub : null;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Skip static assets and API routes from subdomain rewrite
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const subdomainSlug = extractCreatorSubdomain(req.headers.get('host'));

  // Local dev path `/c/<slug>` also sets the 7-day kovagg_ref attribution cookie
  const pathMatch = pathname.match(/^\/c\/([a-z0-9-]+)(?:\/.*)?$/i);
  const effectiveSlug = subdomainSlug || (pathMatch ? pathMatch[1].toLowerCase() : null);

  let response: NextResponse;

  if (subdomainSlug && pathname === '/') {
    const url = req.nextUrl.clone();
    url.pathname = `/c/${subdomainSlug}`;
    response = NextResponse.rewrite(url);
  } else {
    response = NextResponse.next();
  }

  if (effectiveSlug) {
    response.cookies.set('kovagg_ref', effectiveSlug, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: SEVEN_DAYS_SECONDS,
      path: '/',
    });
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
