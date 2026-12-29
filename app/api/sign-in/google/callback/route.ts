import { cookies } from 'next/headers';
import { googleReady, signIn } from '@/lib/accounts';
import { db } from '@/lib/db';
import { googleAccount, home, type Visit } from '@/lib/google';
import { playerId, rememberPlayer, report } from '@/lib/http';

export async function GET(req: Request) {
  const jar = await cookies(), raw = jar.get('rarerme_visit')?.value;
  jar.delete({ name: 'rarerme_visit', path: '/api/sign-in/google' });
  try {
    if (!googleReady() || !raw) throw new Error('No Google visit was started here');
    const key = await googleAccount(req, JSON.parse(raw) as Visit);
    await rememberPlayer(await signIn(await db(), await playerId(), [key]));
    return Response.redirect(`${home(req)}/?sign-in=done`);
  } catch (e) {
    report(e);
    return Response.redirect(`${home(req)}/?sign-in=failed`);
  }
}
