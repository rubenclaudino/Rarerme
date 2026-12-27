import { expect, test } from 'vitest';
import { RED, SCENES, askCrowd, rareSelf, showCrowd } from '@/lib/crowd';
import { QUESTIONS, type Question } from '@/lib/questions';
import drawings from '@/content/drawings.json';
import { reveal } from '@/lib/reveal';
import { summary } from '@/lib/summary';

const FEW = 12, MANY = 400;

test('every answer can be drawn, with you in the crowd exactly once', () => {
  for (const q of QUESTIONS) {
    expect(askCrowd(q)).toHaveLength(100);
    q.options.forEach((_, k) => {
      for (const total of [1, FEW, MANY]) {
        const counts = q.options.map((_, j) => (j === k ? 1 : 0));
        counts[(k + 1) % counts.length] += total - 1;
        const t = { counts, total };
        const people = showCrowd(q, k, reveal(q, k, t), t);
        expect(people.filter((p) => p.colour === RED), `${q.id} answer ${k}, ${total} players`).toHaveLength(1);
        expect(new Set(people.map((p) => `${p.x},${p.y}`)).size).toBe(100);
      }
    });
  }
});

test('people a survey left out stand faded at the end of a grouped scene', () => {
  const split = QUESTIONS.find((q) => SCENES[q.id].split)!;
  const q: Question = {
    ...split,
    options: split.options.map((o, i) => ({ ...o, survey: i === 0 ? 40 : i === 1 ? 50 : 0 })),
    survey: { place: 'Somewhere', note: 'Somewhere.', url: '' },
  };
  const t = { counts: q.options.map((_, i) => (i ? 0 : 1)), total: 1 };
  const people = showCrowd(q, 0, reveal(q, 0, t), t);
  expect(people.filter((p) => p.opacity < 1)).toHaveLength(10);
  expect(people.filter((p) => p.colour !== '#eda50c')).toHaveLength(40);
});

test('the rare self wears at most four answers beyond the face', () => {
  const spots = drawings.spots as Record<string, string>;
  const answers = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.options[0].id]));
  const tallies = Object.fromEntries(QUESTIONS.map((q) => [q.id, { counts: q.options.map(() => 1), total: q.options.length }]));
  const rows = summary(answers, { players: 1, number: 1, rank: null, steps: [], tallies });
  const self = rareSelf(rows, answers, true);
  const worn = [...self.behind, ...self.front].map((p) => (p.id === 'barbell' ? 'bar' : p.id));
  const extras = worn.filter((id) => ['body', 'arm', 'top', 'air', 'floor'].includes(spots[id]));
  const from = new Set(extras.map((id) => rows.find((r) => JSON.stringify(SCENES[r.q.id].o[r.k]).includes(`"${id}"`))!.q.id));
  expect(from.size).toBeGreaterThan(0);
  expect(from.size).toBeLessThanOrEqual(4);
});
