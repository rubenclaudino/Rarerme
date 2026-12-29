import type { Step } from './types';

/** From here a rank reads as a percentage. With fewer players it is a count, such as "3 of 4". */
export const MIN_PLAYERS = 100;
export const MIN_ANSWERS = 10;

/**
 * The result of a personal question stays hidden until this many players have answered it. With fewer, a small group of
 * friends could guess who gave which answer.
 */
export const MIN_PERSONAL = 20;

/** A place on the leaderboard needs this many answers, so that a few lucky ones do not put someone on top. */
export const MIN_BOARD = 30;

/** Other players need this many answers to the same questions as you to be compared with you. */
export const MIN_SHARED = 5;

/**
 * Players grouped by how they answered your questions. `same` and `other` hold the positions where they gave your
 * answer or another one. A position in neither is a question they have not answered yet.
 */
export type Group = { same: Set<number>; other: Set<number>; players: number; /** Too few answers in common with you to be compared. */ thin?: boolean };

const size = (groups: Group[]) => groups.reduce((n, g) => n + g.players, 0);
/** Whether answer `i` rules these players out. Of someone who barely started, only the answers that they gave count as yours. */
const differs = (g: Group, i: number) => (g.thin ? !g.same.has(i) : g.other.has(i));
/** Players who barely started only decide between answers that are otherwise equally telling. */
const weight = (groups: Group[]) => groups.reduce((n, g) => n + g.players * (g.thin ? 1e-6 : 1), 0);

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
  // Nobody to compare with: being the only one to reach a question is not being different.
  if (others.every((g) => g.thin)) return [];
  while (left.length) {
    let best: { i: number; left: Group[]; n: number } | null = null;
    for (let i = 0; i < ids.length; i++) {
      if (!allowed[i] || used.includes(i)) continue;
      const kept = left.filter((g) => !differs(g, i));
      const n = weight(kept);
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
    const kept = rest.filter((g) => !differs(g, i));
    // In this order an answer may no longer rule anyone out. Then it is not worth a step.
    if (kept.length < rest.length) steps.push({ question: ids[i], left: size(kept) });
    rest = kept;
  }
  return steps;
}

/**
 * At most three of your answers that shrink the crowd to you in stages, for the card. The fewest possible would often
 * go from everyone to nobody in one step. `left` counts the others who really gave all these answers, and is 0 only
 * when every player who can be compared with you is ruled out by a different answer.
 * Questions that nearly everyone left has reached go first. With players at different points that can be impossible, so
 * then more may be missing. `proven` are the steps of singleOut: if they need three answers or fewer, so does the card.
 */
export function shrink(others: Group[], ids: string[], allowed: boolean[], dull: boolean[] = [], proven: Step[] = []): Step[] {
  if (others.every((g) => g.thin)) return [];
  const short = proven.length <= 3 && proven.at(-1)?.left === 0;
  let some: Step[] = [];
  for (const missing of [0.05, 0.25, 0.5]) {
    const steps = stagesFor(others, ids, allowed, dull, missing);
    // When singleOut needs more than three answers, asking less of the questions will hardly end smaller.
    if (steps.at(-1)?.left === 0 || (steps.length && !short)) return steps;
    if (!some.length) some = steps;
  }
  if (short) {
    const like = (i: number) => size(others.filter((g) => g.same.has(i)));
    const order = proven.map((s) => ids.indexOf(s.question)).sort((a, b) => like(b) - like(a));
    const steps: Step[] = [];
    let gave = others;
    for (const i of order) {
      const next = gave.filter((g) => g.same.has(i));
      if (size(next) < size(gave)) steps.push({ question: ids[i], left: size(next) });
      gave = next;
      if (!gave.length) break;
    }
    return steps;
  }
  return some.length ? some : stagesFor(others, ids, allowed, dull, 1);
}

/** `missing` is the largest share of the players left who may not have reached a question yet. */
function stagesFor(others: Group[], ids: string[], allowed: boolean[], dull: boolean[], missing: number): Step[] {
  /** After an answer: who may still be like you, and `n` who are known to have given all the answers so far. */
  type Kept = { i: number; left: Group[]; open: number; gave: Group[]; n: number };
  const after = (from: Pick<Kept, 'left' | 'open' | 'gave' | 'n'>, used: number[]): Kept[] =>
    ids.flatMap((_, i) => {
      if (!allowed[i] || used.includes(i)) return [];
      const left = from.left.filter((g) => !differs(g, i)), gave = from.gave.filter((g) => g.same.has(i));
      const open = size(left), n = size(gave);
      const counts = n < from.n && open < from.open && (n > 0 || open === 0) && open - n <= open * missing;
      return counts ? [{ i, left, open, gave, n }] : [];
    });
  const all = size(others), everyone = { left: others, open: all, gave: others, n: all };
  const like = ids.map((_, i) => size(others.filter((g) => g.same.has(i))));
  /** Of answers that leave equally few, the rarest is the most telling. `dull` answers lose a tie. */
  const smallest = (list: Kept[]) =>
    list.reduce<Kept | null>((a, b) => (!a || (b.open - a.open || like[b.i] - like[a.i] || +!!dull[b.i] - +!!dull[a.i]) < 0 ? b : a), null);
  const near = (list: Kept[], goal: number) =>
    list.filter((k) => k.n > 0).sort((a, b) => Math.abs(Math.log(a.n / goal)) - Math.abs(Math.log(b.n / goal))).slice(0, 5);
  const steps = (path: Kept[]) => path.map((k) => ({ question: ids[k.i], left: k.n }));
  const end = (path: Kept[]) => path[path.length - 1].open;

  // The most direct way, in case a gradual one ends with more players.
  const direct: Kept[] = [];
  while (direct.length < 3) {
    const next = smallest(after(direct.at(-1) ?? everyone, direct.map((k) => k.i)));
    if (!next) break;
    direct.push(next);
  }
  if (!direct.length) return [];

  let best = direct;
  const better = (path: Kept[]) => {
    if (end(path) < end(best) || (end(path) === end(best) && path.length > best.length)) best = path;
  };
  for (const first of near(after(everyone, []), all ** (2 / 3))) {
    for (const second of near(after(first, [first.i]), all ** (1 / 3))) {
      const third = smallest(after(second, [first.i, second.i]));
      better(third ? [first, second, third] : [first, second]);
      if (best.length === 3 && end(best) === 0 && best !== direct) return steps(best);
    }
    const last = smallest(after(first, [first.i]));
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
