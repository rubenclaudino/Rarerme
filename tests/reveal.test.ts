import { expect, test } from 'vitest';
import { QUESTIONS } from '@/lib/questions';
import { percent, reveal } from '@/lib/reveal';

const hand = QUESTIONS.find((q) => q.id === 'q001')!; // has a survey
const hair = QUESTIONS.find((q) => q.id === 'q002')!; // has none
const count = (first: number, total: number) => ({ counts: [first, total - first, 0, 0, 0, 0], total });

test('from 100 players the percentage comes from players', () => {
  expect(reveal(hand, 0, count(20, 100))).toMatchObject({ kind: 'players', big: '20%', note: 'From 100 players.' });
  expect(reveal(hair, 0, count(1, 400)).big).toBe('1 in 400');
  expect(reveal(hair, 0, count(1, 400)).line).toContain('Only you');
});

test('below 100 players a survey is used and named', () => {
  const r = reveal(hand, 0, count(3, 12));
  expect(r).toMatchObject({ kind: 'survey', big: '11%' });
  expect(r.note).toContain('Many countries, 2020');
  expect(r.note).toContain('3 of 12 players');
});

test('without a survey, real counts are shown instead of a percentage', () => {
  expect(reveal(hair, 0, count(3, 12))).toMatchObject({ kind: 'few', big: '3 of 12', line: 'Black hair, like 2 other players.' });
  expect(reveal(hair, 0, count(1, 1))).toMatchObject({ big: '1st', line: 'Black hair. You are the first to answer.' });
  expect(reveal(hair, 0, count(2, 2)).line).toBe('Black hair, like everyone so far.');
});

test('percent', () => {
  expect([11.4, 0.4, 99.7, 100].map(percent)).toEqual(['11%', '1 in 250', '99.9%', '100%']);
});
