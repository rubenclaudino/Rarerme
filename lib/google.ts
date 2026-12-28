import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { emailKey, googleKey } from './accounts';

const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';

/** What must survive the visit to Google. Kept in a short-lived cookie that only the server reads. */
export type Visit = { state: string; nonce: string; verifier: string };
const random = () => randomBytes(32).toString('base64url');
export const newVisit = (): Visit => ({ state: random(), nonce: random(), verifier: random() });

/** The public address of the app. Behind a proxy the request itself shows an internal one. */
export const home = (req: Request) => (process.env.PUBLIC_URL ?? process.env.RENDER_EXTERNAL_URL ?? new URL(req.url).origin).replace(/\/$/, '');
const callback = (base: string) => `${base}/api/sign-in/google/callback`;

export function googleAddress(base: string, v: Visit, lang: string): string {
  const u = new URL(AUTHORIZE);
  u.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: callback(base),
    response_type: 'code',
    // Only the account number and address. No name, no picture.
    scope: 'openid email',
    state: v.state,
    nonce: v.nonce,
    code_challenge: createHash('sha256').update(v.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
    hl: lang === 'pt' ? 'pt-BR' : 'en',
  }).toString();
  return u.href;
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

type Claims = { iss?: string; aud?: string; exp?: number; nonce?: string; sub?: string; email?: string; email_verified?: boolean; hd?: string };

/** The keys to sign in with, from what Google says about the account. Throws if the answer is not meant for this visit. */
export function keysFrom(c: Claims, nonce: string, now = Date.now()): string[] {
  if (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') throw new Error('Not from Google');
  if (c.aud !== process.env.GOOGLE_CLIENT_ID) throw new Error('For another app');
  if (!c.exp || c.exp * 1000 < now) throw new Error('Too old');
  if (!c.nonce || !same(c.nonce, nonce) || !c.sub) throw new Error('For another visit');
  // Google only vouches for the addresses it hosts. Those also match a sign-in by email code.
  const hosted = c.email_verified === true && c.email && (c.email.toLowerCase().endsWith('@gmail.com') || c.hd);
  return [googleKey(c.sub), ...(hosted ? [emailKey(c.email!.toLowerCase())] : [])];
}

export async function googleKeys(req: Request, v: Visit): Promise<string[]> {
  const q = new URL(req.url).searchParams, code = q.get('code');
  if (!code || !same(q.get('state') ?? '', v.state)) throw new Error(`Google sign-in did not finish: ${q.get('error') ? 'cancelled' : 'wrong state'}`);
  const r = await fetch(process.env.GOOGLE_TOKEN_API ?? TOKEN, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: callback(home(req)),
      grant_type: 'authorization_code',
      code_verifier: v.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`Google refused the code with ${r.status}`);
  // The token comes straight from Google over HTTPS, so its signature does not need checking (Google's own guidance).
  const { id_token } = (await r.json()) as { id_token: string };
  return keysFrom(JSON.parse(Buffer.from(id_token.split('.')[1], 'base64url').toString()), v.nonce);
}
