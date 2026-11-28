import { AUTH_COOKIE_NAME, verifyAuthToken } from '@/lib/auth/jwt';
import { NextRequest, NextResponse } from 'next/server';

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|.*.png$|.*.ico|.*.json).*)'],
};

// Pages that stay reachable without a session - the `(no-layout)` route
// group's pages (login, etc.) belong here.
const PUBLIC_PATHS = new Set(['/login']);

export const proxy = async (request: NextRequest) => {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const session = token ? await verifyAuthToken(token) : null;

  if (pathname === '/login' && session) {
    const target = session.mustChangePassword ? '/change-password' : '/';
    return NextResponse.redirect(new URL(target, request.url));
  }

  if (PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  if (!session) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('from', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (session.mustChangePassword && pathname !== '/change-password') {
    return NextResponse.redirect(new URL('/change-password', request.url));
  }

  // USER role has no page beyond the main generator - catch-all: any path
  // other than '/' (admin routes included, and any future route) redirects
  // straight to '/' rather than allowlisting each admin-only path one by one.
  if (session.role === 'USER' && pathname !== '/') {
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
};
