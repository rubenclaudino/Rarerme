import { expect, test } from 'vitest';
import { RED, askCrowd, matchCrowd, rankCrowd, shareCrowd, showCrowd } from '@/lib/crowd';
import { QUESTIONS, narrow } from '@/lib/questions';
import type { Results } from '@/lib/types';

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

test('with fewer than 100 players, one person stands for one player', () => {
  const q = QUESTIONS[0], blue = '#1f43c4';
  for (let players = 2; players < 100; players++) {
    const row = { q, k: 0, me: '', count: Math.ceil(players / 3), total: players, pct: 33, survey: null };
    const results = { players, steps: [{ question: q.id, left: 1 }] } as unknown as Results;
    for (const [people, lit] of [[shareCrowd(row), row.count - 1], [matchCrowd(results, 0), players - 1], [matchCrowd(results, 1), 1]] as const) {
      expect(people).toHaveLength(players);
      expect(people.filter((p) => p.colour === RED)).toHaveLength(1);
      expect(people.filter((p) => p.colour === blue)).toHaveLength(lit);
      expect(people.every((p) => p.x >= -0.1 && p.x + 33 * p.scale <= 342.1 && p.y >= 0 && p.y + 41 * p.scale <= 400.1)).toBe(true);
    }
  }
});

test('the line-up lights exactly the share in the headline', () => {
  for (let r = 1; r < 100; r++) expect(rankCrowd(r).filter((p) => p.colour === '#1f43c4')).toHaveLength(r >= 50 ? r : 100 - r);
});
