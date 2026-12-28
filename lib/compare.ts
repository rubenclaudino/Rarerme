import type { Step } from './types';

/** From here a rank reads as a percentage. With fewer players it is a count, such as "3 of 4". */
export const MIN_PLAYERS = 100;
export const MIN_ANSWERS = 10;

/**
 * The result of a personal question stays hidden until this many players have answered it. With fewer, a small group of
 * friends could guess who gave which answer.
 */
export const MIN_PERSONAL = 20;

/** Other players need this many answers to the same questions as you to be compared with you. */
export const MIN_SHARED = 5;

/**
 * Players grouped by how they answered your questions. `same` and `other` hold the positions where they gave your
 * answer or another one. A position in neither is a question they have not answered yet.
 */
export type Group = { same: Set<number>; other: Set<number>; players: number };

const size = (groups: Group[]) => groups.reduce((n, g) => n + g.players, 0);

/**
 * The fewest of your answers that single you out. Only a different answer rules a player out: someone who has not
 * reached a question may still be like you. Counted player by player, never by multiplying
 * percentages. `others` excludes you; `shares[i]` is how many players gave your answer i.
 * Personal answers are not `allowed`: whoever knows some of a friend's answers could give the same ones, and find out a
 * personal one from who is left.
 */
export function singleOut(others: Group[], ids: string[], shares: number[], allowed = ids.map(() => true)): Step[] {
  const used: number[] = [];
  let left = others;
  while (left.length) {
    let best: { i: number; left: Group[]; n: number } | null = null;
    for (let i = 0; i < ids.length; i++) {
      if (!allowed[i] || used.includes(i)) continue;
      const kept = left.filter((g) => !g.other.has(i));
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
    const kept = rest.filter((g) => !g.other.has(i));
    // In this order an answer may no longer rule anyone out. Then it is not worth a step.
    if (kept.length < rest.length) steps.push({ question: ids[i], left: size(kept) });
    rest = kept;
  }
  return steps;
}

/**
 * At most three of your answers that shrink the crowd to you in stages, for the card. The fewest possible would
 * often go from everyone to nobody in one step. Every step leaves fewer players, and is counted, never estimated. The
 * card says that everyone left gave this answer, so nearly all of them must have: at most 5% may not have answered yet.
 */
export function shrink(others: Group[], ids: string[], allowed: boolean[], dull: boolean[] = []): Step[] {
  const all = size(others);
  type Kept = { i: number; left: Group[]; n: number };
  const after = (from: Group[], used: number[]): Kept[] => {
    const now = size(from);
    return ids
      .flatMap((_, i) => (allowed[i] && !used.includes(i) ? [{ i, left: from.filter((g) => !g.other.has(i)) }] : []))
      .map((k) => ({ ...k, n: size(k.left) }))
      .filter((k) => k.n < now && size(k.left.filter((g) => !g.same.has(k.i))) <= k.n * 0.05);
  };
  const like = ids.map((_, i) => size(others.filter((g) => g.same.has(i))));
  /** Of answers that leave equally few, the rarest is the most telling. `dull` answers lose a tie. */
  const smallest = (list: Kept[]) => list.reduce<Kept | null>((a, b) => (!a || (b.n - a.n || like[b.i] - like[a.i] || +!!dull[b.i] - +!!dull[a.i]) < 0 ? b : a), null);
  const near = (list: Kept[], goal: number) =>
    list.filter((k) => k.n > 0).sort((a, b) => Math.abs(Math.log(a.n / goal)) - Math.abs(Math.log(b.n / goal))).slice(0, 5);
  const steps = (path: Kept[]) => path.map((k) => ({ question: ids[k.i], left: k.n }));
  const end = (path: Kept[]) => path[path.length - 1].n;

  // The most direct way, in case a gradual one ends with more players.
  const direct: Kept[] = [];
  for (let from = others; from.length && direct.length < 3; from = direct[direct.length - 1].left) {
    const next = smallest(after(from, direct.map((k) => k.i)));
    if (!next) break;
    direct.push(next);
  }
  if (!direct.length) return [];

  let best = direct;
  const better = (path: Kept[]) => {
    if (end(path) < end(best) || (end(path) === end(best) && path.length > best.length)) best = path;
  };
  for (const first of near(after(others, []), all ** (2 / 3))) {
    for (const second of near(after(first.left, [first.i]), all ** (1 / 3))) {
      const third = smallest(after(second.left, [first.i, second.i]));
      better(third ? [first, second, third] : [first, second]);
      if (best.length === 3 && end(best) === 0 && best !== direct) return steps(best);
    }
    const last = smallest(after(first.left, [first.i]));
    if (last) better([first, last]);
  }
  return steps(best);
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
