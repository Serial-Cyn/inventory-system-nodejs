import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // allow internal next files, api routes and auth/login pages
  if (pathname.startsWith('/_next') || pathname.startsWith('/api') || pathname.startsWith('/auth') || pathname.startsWith('/login')) {
    return NextResponse.next();
  }

  // protect /dashboard and any nested routes
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    const token = req.cookies.get('token')?.value;
    if (!token) {
      const loginUrl = new URL('/login', req.url);
      // optional: include original path so we can redirect after login
      loginUrl.searchParams.set('from', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*'],
};
