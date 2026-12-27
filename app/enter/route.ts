import { cookies } from 'next/headers';
import { GATE_COOKIE, matches, token } from '@/lib/gate';

/** Opens a private test version, from a link (/enter?key=...) or from the passcode form. */
async function enter(key: unknown) {
  const passcode = process.env.PLAY_PASSCODE;
  const ok = !passcode || (typeof key === 'string' && matches(key, passcode));
  if (passcode && ok) {
    (await cookies()).set(GATE_COOKIE, token(passcode), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 90,
    });
  }
  return new Response(null, { status: 303, headers: { Location: ok ? '/' : '/?wrong', 'Cache-Control': 'no-store' } });
}

export const GET = (req: Request) => enter(new URL(req.url).searchParams.get('key'));
export const POST = async (req: Request) => enter((await req.formData().catch(() => null))?.get('key'));
