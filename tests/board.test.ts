import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, expect, test } from 'vitest';
import { bandsOf, linesOf } from '@/lib/bands';
import { getBoard } from '@/lib/board';
import { local, type Db } from '@/lib/db';
import { TEXT } from '@/lib/i18n';
import { getResults } from '@/lib/players';
import { QUESTIONS } from '@/lib/questions';

let db: Db;
beforeAll(async () => {
  db = await local();
});
beforeEach(() => db.query('delete from players'));

const open = QUESTIONS.filter((q) => !q.personal), personal = QUESTIONS.filter((q) => q.personal);
/** A player who gives the first answer to the first `n` open questions, except for `other`, and to `own` personal ones. */
async function add(n: number, other: number[] = [], own = 0, ownPick = 0) {
  const id = randomUUID();
  await db.query('insert into players (id, personal_ok) values ($1, true)', [id]);
  const given = [
    ...open.slice(0, n).map((q, i) => [q.id, q.options[other.includes(i) ? 1 : 0].id]),
    ...personal.slice(0, own).map((q) => [q.id, q.options[ownPick].id]),
  ];
  await db.query('insert into answers (player_id, question_id, option_id) select $1, * from unnest($2::text[], $3::text[])', [id, given.map((g) => g[0]), given.map((g) => g[1])]);
  return id;
}

test('a place needs 30 answers', async () => {
  const me = await add(29);
  expect(await getBoard(db, me)).toEqual({ players: 0, marks: {}, you: null, need: 1 });
  const placed = await add(30);
  expect(await getBoard(db, placed)).toMatchObject({ players: 1, you: { place: 1, rare: 0, answers: 30, same: 0 }, need: 0 });
  expect(await getBoard(db, null)).toMatchObject({ players: 1, you: null, need: 30 });
});

test('a player is as rare as their answers on average', async () => {
  const rare = await add(30, [0, 1, 2]);
  const plain = await add(30);
  await add(30);
  // Three answers that 2 of 3 did not give, and 27 that everyone gave.
  const first = await getBoard(db, rare);
  expect(first.you).toMatchObject({ place: 1, same: 0 });
  expect(first.you!.rare).toBeCloseTo((3 * (200 / 3)) / 30, 4);
  // The other two are equally rare and share the second place.
  expect((await getBoard(db, plain)).you).toMatchObject({ place: 2, same: 1 });
  expect(first.marks[2]).toBeCloseTo((3 * (100 / 3)) / 30, 4);
});

test('answering more questions does not make you rarer', async () => {
  const few = await add(30, [0, 1, 2]);
  const many = await add(60);
  await add(60);
  expect((await getBoard(db, few)).you!.place).toBe(1);
  expect((await getBoard(db, many)).you!.place).toBe(2);
});

test('personal answers count towards 30, but not towards how rare you are until 20 people gave them', async () => {
  const me = await add(28, [], 2, 1);
  for (let i = 0; i < 18; i++) await add(28, [], 2);
  expect((await getBoard(db, me)).you).toMatchObject({ place: 1, rare: 0, answers: 30, same: 18 });
  await add(28, [], 2);
  expect((await getBoard(db, me)).you).toMatchObject({ place: 1, same: 0 });
});

test('with enough players on the board, the rank in the result is the place on it', async () => {
  const me = await add(30, [0, 1]);
  await add(30, [0, 1, 2]);
  for (let i = 0; i < 97; i++) await add(30);
  // Someone without a place does not change it.
  await add(12, [0, 1, 2, 3]);
  expect((await getResults(db, me))!.board).toBeNull();
  await add(30);
  expect((await getBoard(db, me)).you).toMatchObject({ place: 2, same: 0 });
  // 98 of the 99 others are less rare.
  expect(await getResults(db, me)).toMatchObject({ board: 99, rank: 98 });
});

test('bands hold every player once, and you stand in yours', () => {
  const board = (players: number, place = 1) => ({ players, marks: {}, need: 0, you: { place, rare: 50, answers: 30, same: 0 } });
  for (const players of [1, 2, 3, 4, 5, 9, 10, 11, 57, 100, 101, 2411])
    for (const place of [1, Math.ceil(players / 2), players]) {
      const bands = bandsOf(board(players, place));
      expect(bands.reduce((n, b) => n + b.people, 0)).toBe(players);
      expect(bands.filter((b) => b.you)).toHaveLength(1);
    }
  expect(bandsOf(board(3)).map((b) => b.kind)).toEqual(['single', 'single', 'single']);
  expect(bandsOf(board(2411, 212)).map((b) => [b.kind, b.to, b.you])).toEqual([['single', 1, false], ['top', 10, false], ['top', 100, false], ['all', 2411, true]]);
});

test('a line-up never shows more people than there are', () => {
  for (let n = 1; n < 60; n++) {
    const lines = linesOf(n, [17, 19, 21]);
    expect(lines.reduce((a, b) => a + b, 0)).toBe(Math.min(n, 57));
    expect(lines).toEqual([...lines].sort((a, b) => a - b));
  }
});

test('places read as people say them', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 112, 212, 1003].map(TEXT.en.nth)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th', '212th', '1,003rd']);
});
