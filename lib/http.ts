import { cookies } from 'next/headers';
import { BadRequest } from './players';

const COOKIE = 'rarerme_player';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const toId = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : null);

/** The random id in the player's cookie. It is the only link between a browser and its answers. */
export async function playerId(): Promise<string | null> {
  return toId((await cookies()).get(COOKIE)?.value);
}

export async function rememberPlayer(id: string, seconds = 60 * 60 * 24 * 365) {
  (await cookies()).set(COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: seconds,
  });
}

export async function forgetPlayer() {
  (await cookies()).delete(COOKIE);
}

/** Requires JSON, which another site cannot send here without permission. */
export async function body(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new BadRequest('Expected JSON');
  const v: unknown = await req.json().catch(() => null);
  if (!v || typeof v !== 'object') throw new BadRequest('Expected JSON');
  return v as Record<string, unknown>;
}

/** Only what went wrong and where. A database error can also carry the values it was given, such as a player's id. */
export const report = (e: unknown) => console.error(e instanceof Error ? e.stack : 'Unknown error');

export async function reply(work: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json(await work(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof BadRequest) return Response.json({ error: e.message }, { status: 400 });
    report(e);
    return Response.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
