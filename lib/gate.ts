import { createHash, timingSafeEqual } from 'node:crypto';

/** Set PLAY_PASSCODE on the host to keep a test version private. Without it the app is open to everyone. */
export const GATE_COOKIE = 'rarerme_gate';

const digest = (v: string) => createHash('sha256').update(v).digest();

/** What the cookie holds, so that the passcode itself is not kept in the browser. */
export const token = (passcode: string) => digest(`gate:${passcode}`).toString('hex');

/** Spaces around the passcode are ignored, because phone keyboards add them. */
export const matches = (given: string, expected: string) => timingSafeEqual(digest(given.trim()), digest(expected));

export const gateCookie = (passcode: string) => ({
  name: GATE_COOKIE,
  value: token(passcode),
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 60 * 60 * 24 * 90,
});
