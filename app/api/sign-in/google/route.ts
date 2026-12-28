import { cookies } from 'next/headers';
import { googleReady } from '@/lib/accounts';
import { googleAddress, home, newVisit } from '@/lib/google';

export async function GET(req: Request) {
  if (!googleReady()) return Response.redirect(`${home(req)}/?sign-in=failed`);
  const visit = newVisit();
  // Lax, so that the browser sends it along when Google returns the player.
  (await cookies()).set('rarerme_visit', JSON.stringify(visit), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/sign-in/google', maxAge: 600,
  });
  return Response.redirect(googleAddress(home(req), visit, new URL(req.url).searchParams.get('lang') ?? 'en'));
}
