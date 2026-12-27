import { cookies } from 'next/headers';
import { gateCookie, matches } from '@/lib/gate';

const go = (to: string) => new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store' } });

/** The passcode form. Links with ?key= are handled in proxy.ts. */
export async function POST(req: Request) {
  const passcode = process.env.PLAY_PASSCODE;
  if (!passcode) return go('/');
  const key = (await req.formData().catch(() => null))?.get('key');
  if (typeof key !== 'string' || !matches(key, passcode)) return go('/?wrong');
  (await cookies()).set(gateCookie(passcode));
  return go('/');
}

export const GET = () => go('/?wrong');
