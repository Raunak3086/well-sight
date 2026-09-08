import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

function parseJWTPayload(token: string) {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonStr = Buffer.from(base64, 'base64').toString('utf8');
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip static assets and internal Next.js paths
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.includes('.') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const tokenCookie = request.cookies.get('nwis_token')?.value;
  let payload: { sub?: string; role?: string; exp?: number } | null = null;
  let isExpired = true;

  if (tokenCookie) {
    payload = parseJWTPayload(tokenCookie);
    if (payload && payload.exp) {
      isExpired = Date.now() >= payload.exp * 1000;
    }
  }

  const isAuthenticated = !!tokenCookie && !isExpired && !!payload;

  // 1. If accessing login while already authenticated -> redirect to dashboard
  if (pathname === '/login') {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
    return NextResponse.next();
  }

  // 2. Protected routes -> require authentication
  if (!isAuthenticated) {
    const loginUrl = new URL('/login', request.url);
    const response = NextResponse.redirect(loginUrl);
    // Clear stale cookie if expired
    if (tokenCookie) {
      response.cookies.set('nwis_token', '', { path: '/', expires: new Date(0) });
    }
    return response;
  }

  // 3. Admin-only routes -> require admin role
  if (pathname.startsWith('/users')) {
    if (payload?.role !== 'admin') {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
