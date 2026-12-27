import { createHash, timingSafeEqual } from 'node:crypto';

/** Set PLAY_PASSCODE on the host to keep a test version private. Without it the app is open to everyone. */
export const GATE_COOKIE = 'rarerme_gate';

const digest = (v: string) => createHash('sha256').update(v).digest();

/** What the cookie holds, so that the passcode itself is not kept in the browser. */
export const token = (passcode: string) => digest(`gate:${passcode}`).toString('hex');

export const matches = (given: string, expected: string) => timingSafeEqual(digest(given), digest(expected));
