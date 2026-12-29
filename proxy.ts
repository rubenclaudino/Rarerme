import { NextResponse, type NextRequest } from 'next/server';
import { isOldHome, newHome } from '@/lib/move';

/** Pages at the old address lead to the new one. The rest of the old address keeps working for tabs that are still open. */
export function proxy(req: NextRequest) {
  if (!isOldHome(req.headers.get('host'))) return NextResponse.next();
  if (req.cookies.has('rarerme_player')) return NextResponse.rewrite(new URL('/api/move', req.url));
  return NextResponse.redirect(newHome() + req.nextUrl.pathname + req.nextUrl.search);
}
export const config = { matcher: ['/', '/privacy'] };
