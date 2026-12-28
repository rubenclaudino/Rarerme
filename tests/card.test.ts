import { expect, test } from 'vitest';
import { cardRows, cardSvg, headline, type Measure } from '@/lib/card';
import { print } from '@/lib/print';
import { QUESTIONS } from '@/lib/questions';
import { summary } from '@/lib/summary';
import type { Answers, Results } from '@/lib/types';

const m: Measure = { text: (t, size) => t.length * size * 0.55, box: () => ({ x: 0, y: 0, width: 32, height: 40 }) };
const answers = (k: number): Answers => Object.fromEntries(QUESTIONS.map((q) => [q.id, q.id === 'q044' ? '<42' : q.options[k % q.options.length].id]));
const results = (a: Answers, more: Partial<Results> = {}): Results => ({
  players: 5, number: 5, rank: null, below: 0, above: 0, steps: [], cardSteps: [], ...more,
  tallies: Object.fromEntries(QUESTIONS.filter((q) => a[q.id]).map((q) => [q.id, { counts: q.id === 'q044' ? [1, 4] : q.options.map(() => 1), total: 5 }])),
});

test('personal answers never reach the card', () => {
  for (let k = 0; k < 12; k++) {
    const a = answers(k), r = results(a);
    const shown = cardRows(summary(a, r), r);
    expect(shown).toHaveLength(3);
    expect(shown.every((row) => !row.q.personal)).toBe(true);
  }
});

test('the headline claims only what was counted', () => {
  const a = answers(0), step = (left: number) => [{ question: 'q001', left }];
  expect(headline(results(a, { steps: step(0), cardSteps: step(0) }), 'en')).toEqual({ title: 'One of one', line: 'The only one of 5 players with this mix' });
  expect(headline(results(a, { steps: step(0), cardSteps: step(1) }), 'en').line).toBe('1 answers set me apart from 4 other players'.replace('1 answers', '1 answer'));
  expect(headline(results(a, { steps: step(2), cardSteps: step(2) }), 'en').title).toBe('Player 5');
  expect(headline(results(a, { players: 1, number: 1 }), 'pt').title).toBe('Jogador 1');
});

test('the card is one safe picture in both languages', () => {
  for (const lang of ['en', 'pt'] as const) {
    const a = answers(1), svg = cardSvg({ lang, rows: summary(a, results(a), lang), results: results(a) }, m);
    expect(svg).not.toMatch(/undefined|NaN|<42/);
    expect(svg).not.toContain('href=');
  }
});

test('the print has a ridge for every question that is not personal, and differs when one answer does', () => {
  const draw = (a: Answers) => { const r = results(a), rows = summary(a, r); return print(rows, cardRows(rows, r)); };
  const a = answers(1), svg = draw(a), open = QUESTIONS.filter((q) => !q.personal), personal = QUESTIONS.find((q) => q.personal)!;
  expect(svg.match(/<path/g)).toHaveLength(open.length);
  expect(svg.match(/#ff5038/g)).toHaveLength(3);
  expect(draw(a)).toBe(svg);
  expect(draw({ ...a, [open[0].id]: open[0].options[0].id })).not.toBe(svg);
  expect(draw({ ...a, [personal.id]: personal.options[0].id })).toBe(svg);
  expect(draw({ q001: 'left' })).not.toMatch(/undefined|NaN/);
});
