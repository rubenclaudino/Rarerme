import { expect, test } from 'vitest';
import { RED, SCENES, askCrowd, rareSelf, showCrowd } from '@/lib/crowd';
import { QUESTIONS } from '@/lib/questions';
import drawings from '@/content/drawings.json';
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
        const people = showCrowd(q, k, t);
        expect(people.filter((p) => p.colour === RED), `${q.id} answer ${k}, ${total} players`).toHaveLength(1);
        expect(new Set(people.map((p) => `${p.x},${p.y}`)).size).toBe(100);
      }
    });
  }
});

test('the rare self wears at most four answers beyond the face', () => {
  const spots = drawings.spots as Record<string, string>;
  const answers = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.options[0].id]));
  const tallies = Object.fromEntries(QUESTIONS.map((q) => [q.id, { counts: q.options.map(() => 1), total: q.options.length }]));
  const rows = summary(answers, { players: 1, number: 1, rank: null, below: 0, above: 0, steps: [], tallies });
  const self = rareSelf(rows, answers, true);
  const worn = [...self.behind, ...self.front].map((p) => (p.id === 'barbell' ? 'bar' : p.id));
  const extras = worn.filter((id) => ['body', 'arm', 'top', 'air', 'floor'].includes(spots[id]));
  const from = new Set(extras.map((id) => rows.find((r) => JSON.stringify(SCENES[r.q.id].o[r.k]).includes(`"${id}"`))!.q.id));
  expect(from.size).toBeGreaterThan(0);
  expect(from.size).toBeLessThanOrEqual(4);
});
