import type { Board } from './types';

/** One step of the pyramid. A `single` stands for one player, and the last band of a longer board holds everyone else. */
export type Band = { kind: 'single' | 'top' | 'all'; /** The last place in it. */ to: number; people: number; you: boolean };

/** Up to four players get a step each. After that they gather in the top 10, the top 100 and everyone. */
export function bandsOf({ players, you }: Board): Band[] {
  const ends = players <= 4 ? Array.from({ length: players }, (_, i) => i + 1) : [1, ...[10, 100].filter((n) => n < players), players];
  return ends.map((to, i) => {
    const from = i ? ends[i - 1] + 1 : 1, single = players <= 4 || to === 1;
    return { kind: single ? 'single' : to === players ? 'all' : 'top', to, people: to - from + 1, you: !!you && you.place >= from && you.place <= to };
  });
}

/** How many people stand in each line, wider towards the bottom. Never more than `most`, whose last line is the widest. */
export function linesOf(people: number, most: number[]): number[] {
  let lines = 1;
  const room = (n: number) => most.slice(-n).reduce((a, b) => a + b, 0);
  while (lines < most.length && room(lines) < people) lines++;
  if (people >= room(lines)) return most.slice(-lines);
  return Array.from({ length: lines }, (_, i) => Math.floor(((i + 1) * people) / lines) - Math.floor((i * people) / lines)).sort((a, b) => a - b);
}
