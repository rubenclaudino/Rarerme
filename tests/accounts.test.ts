import { beforeAll, beforeEach, expect, test } from 'vitest';
import { emailKey, googleKey, isSignedIn, newCode, signIn, toEmail, useCode, ways } from '@/lib/accounts';
import { local, type Db } from '@/lib/db';
import { keyFrom } from '@/lib/google';
import { BadRequest, forget, getMe, saveAnswer, setConsent } from '@/lib/players';
import { PERSONAL } from '@/lib/questions';

process.env.AUTH_SECRET = 'a secret only for tests, long enough';
let db: Db;
beforeAll(async () => {
  db = await local();
});
beforeEach(async () => {
  await db.query('delete from players');
  await db.query('delete from codes');
});
const count = async (t: string) => (await db.query(`select count(*)::int as n from ${t}`))[0].n;
const guest = async (question: string, option: string) => (await saveAnswer(db, null, question, option)).player;
const mine = emailKey('me@example.com');

test('a guest who signs in keeps their answers', async () => {
  const id = await guest('q001', 'left');
  expect(await isSignedIn(db, id)).toBe(false);
  expect(await signIn(db, id, [mine])).toBe(id);
  expect(await isSignedIn(db, id)).toBe(true);
  expect((await getMe(db, id))!.answers).toEqual({ q001: 'left' });
});

test('one person on two devices counts once, and the latest answer wins', async () => {
  const phone = await guest('q001', 'left');
  await saveAnswer(db, phone, 'q053', 'gold');
  await signIn(db, phone, [mine]);
  const laptop = await guest('q001', 'right');
  await saveAnswer(db, laptop, 'q054', 'still');
  expect(await signIn(db, laptop, [mine])).toBe(phone);
  expect(await count('players')).toBe(1);
  expect((await getMe(db, phone))!.answers).toEqual({ q001: 'right', q053: 'gold', q054: 'still' });
  // An older answer on the guest's side does not replace a newer one.
  const old = await guest('q001', 'left');
  await db.query("update answers set answered_at = now() - interval '1 day' where player_id = $1", [old]);
  await signIn(db, old, [mine]);
  expect((await getMe(db, phone))!.answers.q001).toBe('right');
});

test('personal answers are not brought into an account that declined them', async () => {
  const q = PERSONAL[0], account = await guest('q001', 'left');
  await setConsent(db, account, false);
  await signIn(db, account, [mine]);
  const other = await setConsent(db, null, true);
  await saveAnswer(db, other, q.id, q.options[0].id);
  await saveAnswer(db, other, 'q053', 'gold');
  await signIn(db, other, [mine]);
  expect(await getMe(db, account)).toEqual({ answers: { q001: 'left', q053: 'gold' }, personalOk: false });
});

test('signing in to a second account never joins the first one', async () => {
  const first = await guest('q001', 'left');
  await signIn(db, first, [mine]);
  const second = await signIn(db, first, [emailKey('you@example.com')]);
  expect(second).not.toBe(first);
  expect((await getMe(db, first))!.answers).toEqual({ q001: 'left' });
  expect((await getMe(db, second))!.answers).toEqual({});
});

test('deleting removes the sign-in too, and no address is ever stored', async () => {
  const id = await signIn(db, null, [mine, googleKey('123')]);
  await newCode(db, 'me@example.com');
  for (const t of ['players', 'logins', 'codes']) expect(JSON.stringify(await db.query(`select * from ${t}`))).not.toContain('example');
  await forget(db, id);
  expect(await count('logins')).toBe(0);
});

test('only the day of playing is kept', async () => {
  const id = await signIn(db, await guest('q001', 'left'), [mine]);
  await saveAnswer(db, id, 'q001', 'right');
  for (const [t, at] of [['players', 'created_at'], ['answers', 'answered_at']])
    expect(await db.query(`select 1 from ${t} where ${at} <> date_trunc('day', now())`)).toEqual([]);
});

test('a code works once, only for its address, and only the latest one', async () => {
  const first = await newCode(db, 'me@example.com');
  let code = await newCode(db, 'me@example.com');
  while (code === first) code = await newCode(db, 'me@example.com');
  expect(await useCode(db, 'me@example.com', first)).toBe(false);
  expect(await useCode(db, 'you@example.com', code)).toBe(false);
  expect(await useCode(db, 'me@example.com', code)).toBe(true);
  expect(await useCode(db, 'me@example.com', code)).toBe(false);
});

test('a code stops after five tries or ten minutes, and few can be asked for', async () => {
  let code = await newCode(db, 'me@example.com');
  const wrong = code === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i++) expect(await useCode(db, 'me@example.com', wrong)).toBe(false);
  expect(await useCode(db, 'me@example.com', code)).toBe(false);
  code = await newCode(db, 'me@example.com');
  await db.query("update codes set created_at = now() - interval '11 minutes'");
  expect(await useCode(db, 'me@example.com', code)).toBe(false);
  for (let i = 0; i < 3; i++) await newCode(db, 'me@example.com');
  await expect(newCode(db, 'me@example.com')).rejects.toThrow('Too many codes');
});

test('addresses are checked and written the same way', () => {
  expect(toEmail(' Me@Example.COM ')).toBe('me@example.com');
  for (const x of ['', 'me', 'me@example', 'a@b.com, c@d.com', 'me@example.com\nbcc: x@y.com', 5]) expect(() => toEmail(x), String(x)).toThrow(BadRequest);
});

test('what Google says is only accepted for this app and this visit', () => {
  process.env.GOOGLE_CLIENT_ID = 'app';
  const now = 1_000_000_000_000;
  const good = { iss: 'https://accounts.google.com', aud: 'app', exp: now / 1000 + 60, nonce: 'n', sub: '123' };
  expect(keyFrom(good, 'n', now)).toBe(googleKey('123'));
  for (const bad of [{ iss: 'https://evil.example' }, { aud: 'other' }, { exp: now / 1000 - 1 }, { nonce: 'm' }, { sub: undefined }])
    expect(() => keyFrom({ ...good, ...bad }, 'n', now)).toThrow();
});

test('without settings only guest play is offered', () => {
  delete process.env.GOOGLE_CLIENT_ID;
  expect(ways()).toEqual([]);
});
