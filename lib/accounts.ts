import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Db } from './db';
import { BadRequest, ensurePlayer } from './players';
import { PERSONAL } from './questions';

/* Signing in connects a player to an email address or a Google account. Everyone starts as a guest without one. */

const secret = () => process.env.AUTH_SECRET ?? '';
const ready = () => secret().length >= 32;
export const googleReady = () => ready() && !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET;
export const emailReady = () => ready() && !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
/** The ways to sign in that are set up. With none, the app offers only guest play. */
export const ways = () => [...(googleReady() ? (['google'] as const) : []), ...(emailReady() ? (['email'] as const) : [])];

/** Without the secret, nobody can find out which address a stored key belongs to, not even by guessing addresses. */
const seal = (kind: string, value: string) => {
  if (!ready()) throw new Error('AUTH_SECRET is not set or too short');
  return createHmac('sha256', secret()).update(`${kind}:${value}`).digest('hex');
};
export const googleKey = (account: string) => seal('google', account);
export const emailKey = (address: string) => seal('email', address);

export function toEmail(x: unknown): string {
  const address = typeof x === 'string' ? x.trim().toLowerCase() : '';
  if (address.length > 254 || !/^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\.]{2,}$/.test(address)) throw new BadRequest('Not an email address');
  return address;
}

export const isSignedIn = async (db: Db, id: string | null) =>
  !!id && (await db.query('select 1 from logins where player_id = $1 limit 1', [id])).length > 0;

const MINUTES = 10, TRIES = 5, PER_HOUR = 5, PER_DAY = 90;
export class TooMany extends BadRequest {}

/** A new six-digit code for this address. The older ones stop working. The daily limit protects the sending quota. */
export async function newCode(db: Db, address: string): Promise<string> {
  const key = emailKey(address);
  await db.query("delete from codes where created_at < now() - interval '1 day'");
  const [{ hour, day }] = await db.query(
    "select count(*) filter (where key = $1 and created_at > now() - interval '1 hour')::int as hour, count(*)::int as day from codes",
    [key],
  );
  if ((hour as number) >= PER_HOUR || (day as number) >= PER_DAY) throw new TooMany('Too many codes');
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  await db.query('insert into codes (key, code_hash) values ($1, $2)', [key, seal('code', `${key}:${code}`)]);
  return code;
}

/** Whether this is the latest code for the address. Every try counts, and a code works once. */
export async function useCode(db: Db, address: string, code: unknown): Promise<boolean> {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const key = emailKey(address);
  const [row] = await db.query(
    `update codes set tries = tries + 1
     where id = (select id from codes where key = $1 order by id desc limit 1)
       and tries < $2 and not used and created_at > now() - $3 * interval '1 minute'
     returning id, code_hash`,
    [key, TRIES, MINUTES],
  );
  if (!row || !timingSafeEqual(Buffer.from(row.code_hash as string), Buffer.from(seal('code', `${key}:${code}`)))) return false;
  // If the same code arrives twice at once, only one request gets in. The row stays, so that the limits still count it.
  return (await db.query('update codes set used = true where id = $1 and not used returning id', [row.id])).length > 0;
}

/**
 * Signs in with one or more keys that belong to the same person, and returns the player to go on as.
 * A new key is connected to the guest on this device. A known one brings back its player, who takes over the guest's
 * answers, so that one person on two devices counts once.
 */
export async function signIn(db: Db, id: string | null, keys: string[]): Promise<string> {
  const known = await db.query('select key, player_id from logins where key = any($1)', [keys]);
  const guest = (await isSignedIn(db, id)) ? null : id;
  let player = keys.flatMap((k) => known.filter((r) => r.key === k))[0]?.player_id as string | undefined;
  if (player && guest && player !== guest) await merge(db, guest, player);
  player ??= await ensurePlayer(db, guest);
  for (const key of keys) await db.query('insert into logins (key, player_id) values ($1, $2) on conflict (key) do nothing', [key, player]);
  return player;
}

/** Moves a guest's answers to `player` and removes the guest, in one statement. The latest answer to a
 * question wins. Only the day is known, so on the same day it is the guest's, who has just been playing. */
export async function merge(db: Db, guest: string, player: string) {
  await db.query(
    `with target as (
       select coalesce(p.personal_ok, g.personal_ok) as ok, least(p.created_at, g.created_at) as since, least(p.joined, g.joined) as joined
       from players p join players g on g.id = $1 where p.id = $2
     ), moved as (
       insert into answers (player_id, question_id, option_id, answered_at)
       select $2, a.question_id, a.option_id, a.answered_at from answers a, target
       where a.player_id = $1 and (target.ok or not a.question_id = any($3))
       on conflict (player_id, question_id) do update
         set option_id = excluded.option_id, answered_at = excluded.answered_at
         where excluded.answered_at >= answers.answered_at
     ), kept as (
       update players set personal_ok = target.ok, created_at = target.since, joined = target.joined from target where id = $2
     )
     delete from players where id = $1 and exists (select 1 from target)`,
    [guest, player, PERSONAL.map((q) => q.id)],
  );
}
