import { beforeAll, beforeEach, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { local, type Db } from '@/lib/db';
import { singleOut, toHundred } from '@/lib/compare';
import { BadRequest, countOthers, forget, getMe, getResults, saveAnswer, setConsent } from '@/lib/players';
import samples from '@/content/samples.json';
import { numberSound, toNumber } from '@/lib/numbers';
import { PERSONAL, PLAY, QUESTIONS, SESSION } from '@/lib/questions';

let db: Db;
beforeAll(async () => {
  db = await local();
});
beforeEach(() => db.query('delete from players'));

/** Adds a player directly, with one option index per question, or null for skipped. */
async function add(picks: (number | null)[]) {
  const id = randomUUID();
  await db.query('insert into players (id, personal_ok) values ($1, true)', [id]);
  const given = picks.flatMap((k, i) => (k == null ? [] : [[QUESTIONS[i].id, QUESTIONS[i].options[k].id]]));
  if (given.length)
    await db.query('insert into answers (player_id, question_id, option_id) select $1, * from unnest($2::text[], $3::text[])', [
      id,
      given.map((g) => g[0]),
      given.map((g) => g[1]),
    ]);
  return id;
}
/** Players who answered everything: whatever is not the same is different. */
const group = (same: number[], players: number) => ({ same: new Set(same), other: new Set([0, 1, 2].filter((i) => !same.includes(i))), players });
const common = Array<number>(20).fill(0);

test('a first answer creates a player and counts it', async () => {
  const a = await saveAnswer(db, null, 'q001', 'left');
  expect(a.tally).toEqual({ counts: [1, 0, 0], total: 1 });
  const b = await saveAnswer(db, null, 'q001', 'right');
  expect(b.player).not.toBe(a.player);
  expect(b.tally).toEqual({ counts: [1, 1, 0], total: 2 });
});

test('changing an answer replaces it instead of counting twice', async () => {
  const { player } = await saveAnswer(db, null, 'q001', 'left');
  expect((await saveAnswer(db, player, 'q001', 'right')).tally).toEqual({ counts: [0, 1, 0], total: 1 });
});

test('the crowd before you answer counts everyone but you', async () => {
  const { player } = await saveAnswer(db, null, 'q001', 'left');
  await saveAnswer(db, null, 'q001', 'right');
  await saveAnswer(db, null, 'q115', 'shaved_or_bald');
  expect(await countOthers(db, null)).toEqual({ q001: 2, q115: 1 });
  expect(await countOthers(db, player)).toEqual({ q001: 1, q115: 1 });
});

test('unknown answers are refused and store nothing', async () => {
  await expect(saveAnswer(db, null, 'q001', 'middle')).rejects.toThrow(BadRequest);
  await expect(saveAnswer(db, null, 'nope', 'left')).rejects.toThrow(BadRequest);
  expect(await db.query('select 1 from players')).toHaveLength(0);
});

test('personal answers need consent, and declining later deletes them', async () => {
  const q = PERSONAL[0];
  await expect(saveAnswer(db, null, q.id, q.options[0].id)).rejects.toThrow(BadRequest);
  const id = await setConsent(db, null, true);
  await saveAnswer(db, id, q.id, q.options[0].id);
  await saveAnswer(db, id, 'q001', 'left');
  await setConsent(db, id, false);
  expect(await getMe(db, id)).toEqual({ answers: { q001: 'left' }, personalOk: false });
});

test('deleting a player deletes the answers', async () => {
  const { player } = await saveAnswer(db, null, 'q001', 'left');
  await forget(db, player);
  expect(await db.query('select 1 from answers')).toHaveLength(0);
  expect(await getMe(db, player)).toBeNull();
});

test('a rank needs one other player who is more or less rare than you', async () => {
  const rare = await add([1, 1, 1, 1, ...common.slice(4)]);
  expect(await getResults(db, rare)).toMatchObject({ players: 1, rank: null });
  await add(common);
  // With two players every difference is shared equally, so neither is rarer.
  expect(await getResults(db, rare)).toMatchObject({ players: 2, rank: null, below: 0, above: 0 });
  const typical = await add(common);
  expect(await getResults(db, rare)).toMatchObject({ players: 3, rank: 99, below: 2, above: 0 });
  expect(await getResults(db, typical)).toMatchObject({ players: 3, rank: 25, below: 0, above: 1 });
});

test('with many players the rare one ranks high and the typical one in the middle', async () => {
  for (let i = 0; i < 98; i++) await add(common);
  const rare = await add([1, 1, 1, 1, ...common.slice(4)]);
  const typical = await add(common);
  expect(await getResults(db, rare)).toMatchObject({ players: 100, rank: 99 });
  // 98 players tie with you and count half, one is rarer.
  expect((await getResults(db, typical))!.rank).toBe(49);
});

test('no rank with fewer than 10 answers', async () => {
  for (let i = 0; i < 100; i++) await add(common);
  const me = await add([1, ...Array<null>(19).fill(null)]);
  expect((await getResults(db, me))!.rank).toBeNull();
});

test('players who barely started are not compared with you, but their answers still count', async () => {
  const me = await add(common);
  await add([0, 0, ...Array<null>(18).fill(null)]);
  const r = (await getResults(db, me))!;
  expect(r).toMatchObject({ players: 2, compared: 1, rank: null, steps: [], cardSteps: [] });
  expect(r.tallies.q001.total).toBe(2);
});

test('matches are counted player by player', async () => {
  const second = QUESTIONS.findIndex((q, i) => i && !q.personal);
  const pick = (...changed: number[]) => common.map((_, i) => (changed.includes(i) ? 1 : 0));
  const me = await add(pick());
  await add(pick(second));
  await add(pick(second));
  await add(pick(0));
  expect((await getResults(db, me))!.steps).toEqual([
    { question: 'q001', left: 2 },
    { question: QUESTIONS[second].id, left: 0 },
  ]);
});

test('the result of a personal question stays hidden until 20 players have answered it', async () => {
  const personal = QUESTIONS.findIndex((q) => q.personal), { id, options } = QUESTIONS[personal];
  const me = await add([...common.slice(0, personal), 1, ...common.slice(personal + 1)]);
  for (let i = 0; i < 17; i++) await add(common);
  expect((await saveAnswer(db, me, id, options[1].id)).tally).toEqual({ counts: [], total: 18 });
  const hidden = (await getResults(db, me))!;
  expect(hidden.tallies[id]).toEqual({ counts: [], total: 18 });
  // You differ only in the hidden answer, so the rank must not give away that nobody shares it.
  expect(hidden).toMatchObject({ players: 18, below: 0, above: 0, rank: null });
  await add(common);
  await add(common);
  const shown = (await getResults(db, me))!;
  expect(shown.tallies[id].counts.slice(0, 2)).toEqual([19, 1]);
  expect(shown.below).toBe(19);
});

test('with only hidden answers there is still a result', async () => {
  const personal = QUESTIONS.findIndex((q) => q.personal);
  const me = await add(QUESTIONS.map((_, i) => (i === personal ? 0 : null)).slice(0, personal + 1));
  expect(await getResults(db, me)).toMatchObject({ players: 1, rank: null, steps: [], cardSteps: [] });
});

test('questions that others have not reached do not set you apart', async () => {
  const me = await add([1, ...common.slice(1), 0, 0, 0, 0, 0]);
  await add(common);
  const late = QUESTIONS.slice(0, 20).findLastIndex((q) => !q.personal);
  await add(common.map((_, i) => (i === late ? 1 : 0)));
  const before = (await getResults(db, me))!;
  expect(before).toMatchObject({ players: 3, below: 1, above: 0 });
  expect(before.steps.map((x) => x.question)).toEqual(['q001']);
  // A twin who has not reached every question still matches you, and cannot be claimed on the card for the others.
  await add([1, ...common.slice(1, late)]);
  const after = (await getResults(db, me))!;
  expect(after.steps.at(-1)!.left).toBe(1);
  expect(after.cardSteps.at(-1)!.left).toBe(1);
  // Once they answer another question differently, they do not.
  await add([1, ...common.slice(1, late), 1]);
  expect((await getResults(db, me))!.steps.at(-1)!.left).toBe(1);
});

test('with players at different points, the screens agree and every number on the card is true', async () => {
  const at = PLAY.map((q) => QUESTIONS.indexOf(q));
  let seed = 11;
  const random = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  const everyone: (number | null)[][] = [];
  for (let i = 0; i < 60; i++) {
    const picks: (number | null)[] = Array(QUESTIONS.length).fill(null);
    for (const k of at.slice(0, [3, 10, 10, 20, 30][i % 5])) picks[k] = QUESTIONS[k].personal ? null : random(2);
    everyone.push(picks);
  }
  const ids = [];
  for (const picks of everyone) ids.push(await add(picks));
  for (let i = 1; i < 60; i++) {
    const r = (await getResults(db, ids[i]))!;
    expect(r.players).toBe(60);
    expect(Math.max(...Object.values(r.tallies).map((t) => t.total))).toBeLessThanOrEqual(r.players);
    if (r.steps.length <= 3 && r.steps.at(-1)?.left === 0) expect(r.cardSteps.at(-1)?.left).toBe(0);
    if (r.steps.length) expect(r.cardSteps.length).toBeGreaterThan(0);
    const used = r.cardSteps.map((x) => QUESTIONS.findIndex((q) => q.id === x.question));
    r.cardSteps.forEach((x, j) => {
      const gave = everyone.filter((p, n) => n !== i && used.slice(0, j + 1).every((k) => p[k] === everyone[i][k]));
      expect(x.left).toBe(gave.length);
    });
  }
});

test('every session mixes sections, and everyone plays the same order', () => {
  expect(new Set(PLAY)).toEqual(new Set(QUESTIONS));
  expect(new Set(QUESTIONS.map((q) => q.number)).size).toBe(QUESTIONS.length);
  for (let i = 0; i + SESSION <= PLAY.length; i += SESSION)
    expect(new Set(PLAY.slice(i, i + SESSION).map((q) => q.section)).size, `session ${i / SESSION + 1}`).toBeGreaterThanOrEqual(4);
});

test('singleOut stops when nothing tells you apart', () => {
  expect(singleOut([group([0], 3)], ['a'], [4])).toEqual([]);
  expect(singleOut([], ['a'], [1])).toEqual([]);
});

test('singleOut never uses an answer that is not allowed', () => {
  const others = [group([0], 3), group([1], 1)];
  expect(singleOut(others, ['a', 'personal'], [4, 2], [true, false]).map((x) => x.question)).toEqual(['a']);
});

test('singleOut leaves out steps that rule nobody out', () => {
  // The first pick (c) keeps 1 player, then b removes them. Commonest first, a is never needed.
  const others = [
    group([0, 1], 5),
    group([0, 2], 1),
  ];
  expect(singleOut(others, ['a', 'b', 'c'], [7, 6, 2])).toEqual([
    { question: 'b', left: 5 },
    { question: 'c', left: 0 },
  ]);
});

test('toHundred always adds up and keeps your answer visible', () => {
  expect(toHundred([1, 1, 1], 0)).toEqual([34, 33, 33]);
  expect(toHundred([999, 1], 1)).toEqual([99, 1]);
});

test('favourite numbers match whoever typed the same one, however they wrote it', async () => {
  expect(['7', '07', '7.0', ' 7 ', '3,14', '-0', '-12', '999999'].map((x) => toNumber(x))).toEqual(['7', '7', '7', '7', '3.14', '0', '-12', '999999']);
  expect(['', 'seven', '1e3', '07700900123', '1.2.3', '-'].map((x) => toNumber(x))).toEqual(Array(6).fill(null));
  const inPortuguese = ['3,14', '1.000', '1.000,5', '3.14'];
  expect(inPortuguese.map((x) => toNumber(x, true))).toEqual(['3.14', '1000', '1000.5', '3.14']);
  expect(['1,000', '1,000.5', '-.5'].map((x) => toNumber(x))).toEqual(['1000', '1000.5', '-0.5']);
  await saveAnswer(db, null, 'q044', '7');
  await saveAnswer(db, null, 'q044', '42');
  const me = await saveAnswer(db, null, 'q044', '42');
  expect(me.tally).toEqual({ counts: [2, 1], total: 3 });
  expect((await getMe(db, me.player))!.answers.q044).toBe('42');
  await expect(saveAnswer(db, null, 'q044', '042')).rejects.toThrow(BadRequest);
  await expect(saveAnswer(db, null, 'q001', '7')).rejects.toThrow(BadRequest);
});

test('an old "another number" answer stays counted but is asked again', async () => {
  const id = randomUUID();
  await db.query('insert into players (id) values ($1)', [id]);
  await db.query("insert into answers (player_id, question_id, option_id) values ($1, 'q044', 'another_number')", [id]);
  expect((await getMe(db, id))!.answers).toEqual({});
  expect((await saveAnswer(db, null, 'q044', '42')).tally).toEqual({ counts: [1, 1], total: 2 });
});

test('you are singled out without personal answers', async () => {
  const personal = QUESTIONS.findIndex((q) => q.personal);
  const open = QUESTIONS.slice(0, 20).flatMap((q, i) => (q.personal ? [] : [i]));
  const pick = (...changed: number[]) => common.map((_, i) => (changed.includes(i) ? 1 : 0));
  const me = await add(pick(personal, open[0]));
  await add(pick());
  await add(pick(open[1]));
  const r = (await getResults(db, me))!;
  expect(r.cardSteps.at(-1)).toEqual({ question: QUESTIONS[open[0]].id, left: 0 });
  expect(r.cardSteps.some((x) => QUESTIONS.find((q) => q.id === x.question)!.personal)).toBe(false);
  // Someone who differs only in a personal answer: you must not learn that, or be told that you are the only one.
  await add(pick(open[0]));
  const again = (await getResults(db, me))!;
  expect(again.steps.at(-1)!.left).toBe(1);
  expect(again.cardSteps.at(-1)!.left).toBe(1);
});

test('new answers have no survey figure, and typed numbers have a sound for every character', () => {
  const films = QUESTIONS.find((q) => q.id === 'q047')!;
  expect(films.options.find((o) => o.id === 'thriller')).not.toHaveProperty('survey');
  expect(QUESTIONS.flatMap((q) => q.options).some((o) => o.survey === null)).toBe(false);
  for (const n of ['7', '42', '-3.14', '999999', '0']) for (const [name, note, , volume] of numberSound(n).ev) {
    expect(volume).toBeGreaterThan(0);
    if (note == null) expect(samples).toContain(name);
  }
});
