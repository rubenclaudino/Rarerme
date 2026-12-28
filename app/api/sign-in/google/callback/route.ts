import { cookies } from 'next/headers';
import { googleReady, signIn } from '@/lib/accounts';
import { db } from '@/lib/db';
import { googleKeys, home, type Visit } from '@/lib/google';
import { playerId, rememberPlayer } from '@/lib/http';

export async function GET(req: Request) {
  const jar = await cookies(), raw = jar.get('rarerme_visit')?.value;
  jar.delete({ name: 'rarerme_visit', path: '/api/sign-in/google' });
  try {
    if (!googleReady() || !raw) throw new Error('No Google visit was started here');
    const keys = await googleKeys(req, JSON.parse(raw) as Visit);
    await rememberPlayer(await signIn(await db(), await playerId(), keys));
    return Response.redirect(`${home(req)}/?sign-in=done`);
  } catch (e) {
    console.error(e);
    return Response.redirect(`${home(req)}/?sign-in=failed`);
  }
}
