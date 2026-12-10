// Owner: M2 (Req: ACC-10, ACC-11)
// Guests opening a restricted page go to /login?next=<that page> before the
// page renders, and come back after signing in (ACC-10). Roles are still
// checked by each area's layout (requireRole) and by the backend (ACC-11).
import { NextResponse, type NextRequest } from 'next/server';

const ACCESS_COOKIE = 'access_token'; // set by the backend at login (ACC-19)

export function proxy(request: NextRequest) {
  if (request.cookies.has(ACCESS_COOKIE)) {
    return NextResponse.next();
  }

  // No access cookie: either a guest, or the 15-minute cookie expired.
  // The login page restores an expired session silently and returns to `next`.
  const { pathname, search } = request.nextUrl;
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/login';
  loginUrl.search = '';
  loginUrl.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    '/account/:path*',
    '/bookings/:path*',
    '/itineraries/:path*',
    '/favourites/:path*',
    '/notifications/:path*',
    '/checkout/:path*',
    '/seat-selection/:path*',
    '/moderator/:path*',
    '/admin/:path*',
    '/change-password',
  ],
};
