import { expect, test } from 'vitest';
import portuguese from '@/content/pt-BR.json';
import { percent } from '@/lib/i18n';
import { PLAY, translate, QUESTIONS } from '@/lib/questions';
import { reveal } from '@/lib/reveal';
import { headline, summary } from '@/lib/summary';
import type { Results } from '@/lib/types';

const hand = QUESTIONS.find((q) => q.id === 'q001')!; // has a survey
const hair = QUESTIONS.find((q) => q.id === 'q002')!; // has none
const count = (first: number, total: number) => ({ counts: [first, total - first, 0, 0, 0, 0], total });

test('percentages come from players, from the first one on, never from a survey', () => {
  expect(reveal(hand, 0, count(1, 1))).toMatchObject({ big: '100%', line: 'Left-handed. You are the first to answer.' });
  expect(reveal(hand, 0, count(3, 12))).toMatchObject({ big: '25%', line: 'Left-handed, like 25 in every 100.', note: '3 of 12 players so far.' });
  expect(reveal(hand, 0, count(20, 100)).big).toBe('20%');
  expect(reveal(hair, 0, count(1, 4))).toMatchObject({ big: '25%', line: 'Black hair. Only you, so far.' });
  expect(reveal(hair, 0, count(2, 2)).line).toBe('Black hair, like everyone so far.');
  expect(reveal(hair, 0, count(4, 2000)).line).toBe('Black hair, like 1 in 500 players.');
});

test('the same result in Portuguese', () => {
  expect(reveal(translate(hair, 'pt'), 0, count(3, 1200), 'pt')).toMatchObject({
    big: '1 em 400', line: 'Cabelo preto, como 1 em 400 jogadores.', note: '3 de 1.200 jogadores até agora.',
  });
});

test('percent', () => {
  expect([11.4, 0.4, 99.7, 100].map((p) => percent(p, 'en'))).toEqual(['11%', '1 in 250', '99.9%', '100%']);
  expect([99.7, 0.05].map((p) => percent(p, 'pt'))).toEqual(['99,9%', '1 em 2.000']);
});

test('every question and answer has a Portuguese text', () => {
  const all = portuguese as Record<string, { text: string; options: Record<string, { label: string; me: string }>; place?: string; note?: string }>;
  for (const q of QUESTIONS) {
    const t = all[q.id];
    expect(t?.text, q.id).toBeTruthy();
    for (const o of q.options) {
      expect(t.options[o.id]?.label, `${q.id} ${o.id}`).toBeTruthy();
      expect(t.options[o.id]?.me, `${q.id} ${o.id}`).toBeTruthy();
    }
    if (q.survey) expect(t.place && t.note, q.id).toBeTruthy();
  }
});

test('each session leads with a new answer when several are equally rare', () => {
  const after = (n: number) => {
    const played = PLAY.slice(0, n);
    const tallies = Object.fromEntries(played.map((q) => [q.id, { counts: q.options.map((_, i) => (i ? 0 : 1)), total: 5 }]));
    return headline(summary(Object.fromEntries(played.map((q) => [q.id, q.options[0].id])), { tallies } as unknown as Results))!.q;
  };
  expect(after(10).personal).toBeNull();
  expect(after(20).id).not.toBe(after(10).id);
});
