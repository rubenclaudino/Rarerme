import type { Step } from './types';

/** From here a rank reads as a percentage. With fewer players it is a count, such as "3 of 4". */
export const MIN_PLAYERS = 100;
export const MIN_ANSWERS = 10;

/** Players grouped by which of your answers they share. `same` holds the positions of those answers. */
export type Group = { same: Set<number>; players: number };

const size = (groups: Group[]) => groups.reduce((n, g) => n + g.players, 0);

/**
 * The fewest of your answers that single you out. Counted player by player, never by multiplying
 * percentages. `others` excludes you; `shares[i]` is how many players gave your answer i,
 * and `allowed` can leave answers out.
 */
export function singleOut(others: Group[], ids: string[], shares: number[], allowed?: boolean[]): Step[] {
  const used: number[] = [];
  let left = others;
  while (left.length) {
    let best: { i: number; left: Group[]; n: number } | null = null;
    for (let i = 0; i < ids.length; i++) {
      if (used.includes(i) || allowed?.[i] === false) continue;
      const kept = left.filter((g) => g.same.has(i));
      const n = size(kept);
      if (kept.length < left.length && (!best || n < best.n)) best = { i, left: kept, n };
    }
    if (!best) break;
    used.push(best.i);
    left = best.left;
  }
  used.sort((a, b) => shares[b] - shares[a]);
  const steps: Step[] = [];
  let rest = others;
  for (const i of used) {
    const kept = rest.filter((g) => g.same.has(i));
    // In this order an answer may no longer rule anyone out. Then it is not worth a step.
    if (kept.length < rest.length) steps.push({ question: ids[i], left: size(kept) });
    rest = kept;
  }
  return steps;
}

/** Percentages for a crowd of 100, always adding up to 100, with at least one person for `keep`. */
export function toHundred(counts: number[], keep: number): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const exact = counts.map((c) => (c * 100) / total);
  const out = exact.map(Math.floor);
  const order = exact.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]);
  for (let n = 100 - out.reduce((a, b) => a + b, 0), j = 0; n > 0; n--, j++) out[order[j][1]]++;
  if (!out[keep]) {
    out[out.indexOf(Math.max(...out))]--;
    out[keep] = 1;
  }
  return out;
}
