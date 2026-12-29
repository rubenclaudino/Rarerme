import { expect, test } from 'vitest';
import { cardSvg, headline, places, stages, type Measure } from '@/lib/card';
import { shrink, singleOut } from '@/lib/compare';
import { QUESTIONS } from '@/lib/questions';
import { summary } from '@/lib/summary';
import type { Answers, Results } from '@/lib/types';

const m: Measure = { text: (t, size) => t.length * size * 0.55, box: () => ({ x: 0, y: 0, width: 32, height: 40 }) };
const answers = (k: number): Answers => Object.fromEntries(QUESTIONS.map((q) => [q.id, q.id === 'q044' ? '<42' : q.options[k % q.options.length].id]));
const results = (a: Answers, more: Partial<Results> = {}): Results => ({
  players: 5, compared: 5, number: 5, rank: null, board: null, below: 0, above: 0, steps: [], cardSteps: [], ...more,
  tallies: Object.fromEntries(QUESTIONS.filter((q) => a[q.id]).map((q) => [q.id, { counts: q.id === 'q044' ? [1, 4] : q.options.map(() => 1), total: 5 }])),
});

const step = (question: string, left: number) => ({ question, left });
const drawn = (a: Answers, r: Results, lang: 'en' | 'pt' = 'en') => cardSvg({ lang, rows: summary(a, r, lang), results: r }, m);

test('personal answers never reach the card', () => {
  const a = answers(1), personal = QUESTIONS.find((q) => q.personal)!;
  const r = results(a, { cardSteps: [step(personal.id, 0)] });
  expect(stages(summary(a, r), r, 'en')).toEqual([]);
});

test('the last words claim only what was counted', () => {
  const a = answers(0), end = (more: Partial<Results>, lang: 'en' | 'pt' = 'en') => {
    const r = results(a, more);
    return headline(stages(summary(a, r, lang), r, lang), r, lang);
  };
  expect(end({ cardSteps: [step('q001', 0)] })).toEqual({ title: 'Only me', line: 'Left-handed' });
  expect(end({ cardSteps: [step('q001', 3), step('q036', 2)] })).toEqual({ title: '3 of us', line: 'Reaches for milk chocolate' });
  expect(end({}).title).toBe('Player 5');
  expect(end({ players: 1, number: 1 }, 'pt').title).toBe('Jogador 1');
});

test('the card is one safe picture in both languages, for any number of players', () => {
  const all = [step('q001', 300), step('q036', 40), step('q044', 0)];
  for (const lang of ['en', 'pt'] as const) for (const players of [1, 2, 5, 341, 12_345]) for (let k = 0; k <= 3; k++) {
    const a = answers(k), r = results(a, { players, cardSteps: players === 1 ? [] : all.slice(3 - k) }), svg = drawn(a, r, lang);
    expect(svg).not.toMatch(/undefined|NaN|Infinity|<42/);
    expect(svg).not.toMatch(/href="[^#]/);
    expect(svg.match(/color="#c81e1e"/g)!.length).toBeGreaterThan(0);
  }
  const r = results(answers(1), { players: 37, cardSteps: all });
  // Everyone who has played is really there: 37 in the crowd, one of them you.
  expect(drawn(answers(1), r).match(/#card-[pq]\d" transform/g)).toHaveLength(37);
});

test('people fit in their band and stay inside the card', () => {
  for (const n of [1, 2, 7, 38, 120, 400]) for (const width of [32, 60]) {
    const at = places(n, 100, 200, { x: 0, y: -10, width, height: 50 }, 2.6, 0.72);
    expect(at).toHaveLength(n);
    for (const p of at) {
      expect(p.x).toBeGreaterThanOrEqual(25.9);
      expect(p.x + width * p.scale).toBeLessThanOrEqual(374.1);
      expect(p.y - 10 * p.scale).toBeGreaterThanOrEqual(99.9);
    }
  }
});

/** Players who answered everything: whatever is not the same is different. */
const group = (same: number[], players: number) => ({ same: new Set(same), other: new Set([0, 1, 2, 3].filter((i) => !same.includes(i))), players });

test('players who have not reached a question do not cost the card its story', () => {
  // 30 others have only answered a and b, 30 only b and c. Every answer is missing from a third or more.
  const part = (same: number[], other: number[], players: number) => ({ same: new Set(same), other: new Set(other), players });
  const others = [part([0], [1], 20), part([1], [0], 10), part([1], [2], 15), part([2], [1], 15), part([2], [0], 10)];
  const ids = ['a', 'b', 'c'], yes = ids.map(() => true), proven = singleOut(others, ids, [21, 26, 26]);
  expect(proven.at(-1)!.left).toBe(0);
  const steps = shrink(others, ids, yes, [], proven);
  expect(steps.at(-1)!.left).toBe(0);
  // Each number is people who gave all the answers so far, not people who might.
  expect(steps[0].left).toBeLessThanOrEqual(25);
});

test('being the only one to reach a question is not a story', () => {
  const barely = [{ same: new Set([0]), other: new Set<number>(), players: 6, thin: true }];
  expect(singleOut(barely, ['a', 'b'], [7, 1])).toEqual([]);
  expect(shrink(barely, ['a', 'b'], [true, true])).toEqual([]);
});

test('the crowd shrinks in stages, and ends as small as three answers can make it', () => {
  // 100 others. Answer d alone rules out everyone, a and b do it gradually, and p is personal.
  const others = Array.from({ length: 100 }, (_, i) => (group([...(i < 25 ? [0] : []), ...(i < 5 ? [1] : []), 3], 1)));
  const steps = shrink(others, ['a', 'b', 'd', 'p'], [true, true, true, false]);
  expect(steps).toEqual([{ question: 'a', left: 25 }, { question: 'b', left: 5 }, { question: 'd', left: 0 }]);
  expect(shrink([], ['a'], [true])).toEqual([]);
  expect(shrink([group([], 4)], ['a', 'b'], [true, true], [true, false])).toEqual([{ question: 'b', left: 0 }]);
  expect(shrink([group([0], 4)], ['a'], [true])).toEqual([]);
});
