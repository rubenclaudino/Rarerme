import { beforeAll, beforeEach, expect, test } from 'vitest';
import { emailKey, signIn } from '@/lib/accounts';
import { local, type Db } from '@/lib/db';
import { arrive, isOldHome, oldHome } from '@/lib/move';
import { getMe, saveAnswer } from '@/lib/players';

process.env.AUTH_SECRET = 'a secret only for tests, long enough';
let db: Db;
beforeAll(async () => {
  db = await local();
});
beforeEach(async () => {
  await db.query('delete from players');
});
const guest = async (question: string, option: string) => (await saveAnswer(db, null, question, option)).player;
const answers = async (id: string | null) => (await getMe(db, id))?.answers;
const gone = '00000000-0000-4000-8000-000000000000';

test('the old address counts as old only once the app has another one', () => {
  process.env.RENDER_EXTERNAL_URL = 'https://old.example';
  delete process.env.PUBLIC_URL;
  expect(isOldHome('old.example')).toBe(false);
  process.env.PUBLIC_URL = 'https://old.example/';
  expect(oldHome()).toBe(null);
  process.env.PUBLIC_URL = 'https://new.example/';
  expect(isOldHome('old.example')).toBe(true);
  expect(isOldHome('new.example')).toBe(false);
  expect(isOldHome(null)).toBe(false);
});

test('a player goes on as themselves at the new address', async () => {
  const old = await guest('q001', 'left');
  expect(await arrive(db, null, old)).toBe(old);
  expect(await arrive(db, gone, old)).toBe(old);
  expect(await arrive(db, old, old)).toBe(old);
});

test('someone who already played at both addresses becomes one player', async () => {
  const old = await guest('q053', 'gold'), now = await guest('q001', 'left');
  expect(await arrive(db, now, old)).toBe(old);
  expect(await answers(old)).toEqual({ q001: 'left', q053: 'gold' });
  expect(await answers(now)).toBeUndefined();
});

test('an account at the new address takes in a guest, but not another account', async () => {
  const account = await signIn(db, await guest('q001', 'left'), [emailKey('me@example.com')]);
  expect(await arrive(db, account, await guest('q053', 'gold'))).toBe(account);
  expect(await answers(account)).toEqual({ q001: 'left', q053: 'gold' });
  const other = await signIn(db, await guest('q001', 'right'), [emailKey('you@example.com')]);
  expect(await arrive(db, account, other)).toBe(account);
  expect(await answers(other)).toEqual({ q001: 'right' });
});

test('a player who deleted their answers does not come back', async () => {
  expect(await arrive(db, null, gone)).toBe(null);
});
