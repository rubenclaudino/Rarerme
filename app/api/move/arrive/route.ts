import { cookies } from 'next/headers';
import { db } from '@/lib/db';
import { playerId, rememberPlayer, report, toId } from '@/lib/http';
import { arrive, newHome, oldHome } from '@/lib/move';

const MOVED = 'rarerme_moved', path = '/api/move/arrive';
const go = (to: string) => new Response(null, { status: 303, headers: { Location: newHome() + to } });

/** From the old address only: another site could otherwise make someone play as its own player and read their answers. */
export async function POST(req: Request) {
  if (!oldHome() || req.headers.get('origin') !== oldHome()) return new Response(null, { status: 403 });
  const id = toId((await req.formData()).get('player'));
  if (!id) return go('/');
  // The browser holds back this address's own cookies on a form from another site, so the rest happens one step later.
  (await cookies()).set(MOVED, id, { httpOnly: true, sameSite: 'lax', secure: true, path, maxAge: 60 });
  return go(path);
}

export async function GET() {
  if (!newHome()) return new Response(null, { status: 404 });
  const jar = await cookies(), moved = toId(jar.get(MOVED)?.value);
  jar.delete({ name: MOVED, path });
  try {
    const id = moved && (await arrive(await db(), await playerId(), moved));
    if (id) await rememberPlayer(id);
  } catch (e) {
    report(e);
  }
  return go('/');
}
