// Day-0 stub — Owner: M2 (Req: ACC-10, ACC-11)
import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  return NextResponse.next();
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
