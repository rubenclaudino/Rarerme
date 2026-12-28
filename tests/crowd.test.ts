import { expect, test } from 'vitest';
import { RED, askCrowd, showCrowd } from '@/lib/crowd';
import { QUESTIONS, narrow } from '@/lib/questions';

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

test('a typed number is drawn on your shirt', () => {
  const q = narrow(QUESTIONS.find((x) => x.id === 'q044')!, '42', 'en');
  const people = showCrowd(q, 0, { counts: [1, 3], total: 4 });
  expect(people.filter((p) => p.props[0]?.id === 'typed')).toHaveLength(25);
  const known = showCrowd(narrow(QUESTIONS.find((x) => x.id === 'q044')!, '7', 'en'), 0, { counts: [1, 3], total: 4 });
  expect(known.filter((p) => p.props[0]?.id === 'nu7')).toHaveLength(25);
});
