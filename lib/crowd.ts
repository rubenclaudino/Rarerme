import scenesJson from '@/content/scenes.json';
import { MIN_PLAYERS, toHundred } from './compare';
import type { Question } from './questions';
import type { Row, View } from './summary';
import type { Results, Tally } from './types';

/* Ported from the approved design (design/kit/player.js). Scene format: [drawing, movement, colour]. */
type Drawing = string[];
type Act = { move?: string; p?: Drawing[]; alt?: Drawing[][]; bare?: number; shut?: string; altShut?: string[]; size?: number; others?: string; over?: [name: string, move: string] };
type Scene = { o: Act[]; split?: number; ruler?: number; sun?: number; others?: string };
export const SCENES = scenesJson as unknown as Record<string, Scene>;

export const RED = '#c81e1e';
const BLUE = '#1f43c4', GOLD = '#eda50c', INK = '#3b1604', WHITE = '#ffffff', GROUND = '#ffc42e';
const CLOTHES = [WHITE, BLUE, '#e8590c', INK];

export type Prop = { id: string; move: string; delay: number; opacity: number; colour: string };
export type Figure = { move: string; props: Prop[]; size: number; eyeL: string; eyeR: string };
export type Person = Figure & { x: number; y: number; scale: number; colour: string; hat: number; delay: number; z: number; opacity: number };

const YOU = 45; // your place in the crowd
/** rank[i] says in which order person i joins in. You are always first. */
const rank = (() => {
  let r = 7;
  const a = Array.from({ length: 100 }, (_, i) => i).filter((i) => i !== YOU);
  for (let i = a.length - 1; i > 0; i--) {
    r = (r * 1103 + 377) % 7919;
    const j = r % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  const out: number[] = [];
  [YOU, ...a].forEach((v, i) => (out[v] = i));
  return out;
})();

const still = (eye: string): Figure => ({ move: '', props: [], size: 1, eyeL: eye, eyeR: eye });

/** One person acting out one answer. */
export function act(a: Act, n: number, colour: string, eye: string, delay: number, faint = false): Figure {
  const v = a.alt ? n % a.alt.length : 0;
  const shut = a.altShut ? a.altShut[v] : a.shut;
  return {
    eyeL: shut === 'both' || shut === 'R' ? 'none' : eye,
    eyeR: shut === 'both' || shut === 'L' ? 'none' : eye,
    size: a.size ?? 1,
    move: faint ? '' : (a.move ?? ''),
    props: (a.alt ? a.alt[v] : (a.p ?? [])).map(([id, move, c]) => ({
      id,
      move: faint ? '' : move,
      delay,
      opacity: faint ? 0.5 : 1,
      colour: c === 'E' ? eye : c === 'B' || !c ? colour : c,
    })),
  };
}

/** The drawing of a shirt with the number a player typed. */
export const TYPED = 'typed';
/** How each answer of a question is acted out. */
export function sceneOf(q: Question): Scene {
  const s = SCENES[q.id];
  if (!q.scenes) return s;
  return { ...s, o: q.scenes.map((i, k) => (k === 0 && i === q.scenes![1] ? { ...s.o[0], p: [[TYPED, 'pop']] } : s.o[i])) };
}

type Look = Partial<Person> & { slot?: number };
function crowd(look: (n: number, i: number, base: { colour: string; eye: string }) => Look): Person[] {
  return rank.map((n, i) => {
    const j = (i * 7 + Math.floor(i / 10)) % 4;
    const colour = CLOTHES[j], eye = j ? WHITE : INK;
    const { slot = i, ...rest } = look(n, i, { colour, eye });
    const hat = (i * 5 + Math.floor(i / 10) * 3) % 8;
    return { ...still(eye), scale: 1, hat, delay: 0, z: 1, opacity: 1, colour, x: (slot % 10) * 34.2, y: Math.floor(slot / 10) * 40, ...rest };
  });
}

export const idleCrowd = () =>
  crowd((n) => (n === 0 ? { ...still(WHITE), colour: RED, move: 'hop', delay: 500, z: 2 } : {}));

/**
 * With fewer than 100 people, one figure stands for one real person, as large as fits. The first is you, in the
 * middle with the next ones closest to you, unless `place` says who stands where. People keep their position in the list, so they walk when it changes.
 */
function realCrowd(people: number, look: (n: number) => Look, place?: number[]): Person[] {
  const looks = Array.from({ length: people }, (_, n) => look(n));
  const size = Math.max(1, ...looks.map((l) => l.size ?? 1)), height = 47 * size;
  const below = 6 * size; // some drawings, such as shoes, reach under the feet
  let best = { scale: 0, per: 1 };
  for (let per = 1; per <= people; per++) {
    const scale = Math.min(342 / (per * 36), 400 / (Math.ceil(people / per) * height + below), 5);
    if (scale >= best.scale) best = { scale, per };
  }
  const { scale } = best, lines = Math.ceil(people / best.per);
  // Lines of nearly equal length, so that nobody is left alone at the end.
  const spots = Array.from({ length: lines }, (_, line) => {
    const inLine = Math.floor(((line + 1) * people) / lines) - Math.floor((line * people) / lines);
    return Array.from({ length: inLine }, (_, j) => ({
      x: 171 + (j - inLine / 2) * 36 * scale + 1.5 * scale, y: 400 - below * scale - (lines - 1 - line) * height * scale - 41 * scale,
    }));
  });
  const you = spots[Math.floor((lines - 1) / 2)], centre = you[Math.floor((you.length - 1) / 2)];
  const far = (p: { x: number; y: number }) => Math.hypot(p.x - centre.x, p.y - centre.y);
  const inOrder = place ? spots.flat() : spots.flat().sort((a, b) => far(a) - far(b));
  return looks.map((l, n) => ({
    ...still(WHITE), scale, hat: n === 0 ? 0 : (n * 5 + 1) % 8, delay: 0, z: 1, opacity: 1, colour: BLUE, ...inOrder[place ? place[n] : n], ...l,
  }));
}

/**
 * A question is waiting. With fewer than 100 people, everyone who answered is there with you, and only you try the
 * answers on, one each `turn`: a real person acting one out would look like their answer. In the crowd of 100,
 * fourteen volunteers act them out. `others` is how many other people answered.
 */
/** Someone whose answer is not known to you. */
const passer = (n: number): Look => {
  const colour = CLOTHES[n % 4], eye = n % 4 ? WHITE : INK;
  return { colour, eyeL: eye, eyeR: eye };
};

export function askCrowd(q: Question, others: number, turn = 0): Person[] {
  const s = SCENES[q.id];
  if (others + 1 < MIN_PLAYERS)
    return realCrowd(others + 1, (n) => {
      if (n === 0) return { ...act(s.o[turn % s.o.length], Math.floor(turn / s.o.length), RED, WHITE, 0), size: 1, colour: RED, z: 3 };
      return passer(n);
    });
  return crowd((n, _i, { colour, eye }) => {
    if (n === 0 || n >= 15) return {};
    const o = s.o[n % s.o.length];
    const delay = (n * 137) % 900;
    return { ...act(o, n, colour, eye, delay), delay, z: 2, ...(o.bare ? { hat: 0 } : {}) };
  });
}

/** How people who gave another answer react to yours, if they do. */
const bystander = (s: Scene, k: number, n: number) => {
  const move = s.o[k].others ?? (k === 0 ? s.others : undefined);
  // On a scene-wide reaction everyone moves at once, such as when the sneeze lands.
  return move ? { move, delay: s.o[k].others ? (n * 137) % 500 : 0 } : {};
};

export function showCrowd(q: Question, k: number, t: Tally): Person[] {
  const s = sceneOf(q);
  if (!t.counts.length) return realCrowd(t.total, (n) => (n ? passer(n) : member(s.o[k], 0, 1)));
  if (t.total < MIN_PLAYERS) return realAnswers(s, k, t);
  if (s.split) return splitCrowd(s, k, toHundred(t.counts, k));
  const people = Math.max(1, Math.round((100 * t.counts[k]) / t.total));
  return crowd((n) => {
    if (n >= people) return { ...still(GROUND), colour: GOLD, ...bystander(s, k, n) };
    return member(s.o[k], n, people, !!s.sun);
  });
}

/** Someone who gave your answer. The first is you. */
function member(a: Act, n: number, people: number, together = false): Look {
  const colour = n === 0 ? RED : BLUE;
  const delay = together ? 0 : Math.round(n * Math.min(60, 700 / people));
  return { ...act(a, n, colour, WHITE, delay), colour, delay, z: n === 0 ? 3 : 2, ...(a.bare ? { hat: 0 } : {}) };
}

/** Everyone who answered so far. Those who gave your answer act it out, and in some scenes people walk into groups. */
function realAnswers(s: Scene, k: number, t: Tally): Person[] {
  const mine = t.counts[k];
  if (!s.split)
    return realCrowd(t.total, (n) => (n < mine ? member(s.o[k], n, mine, !!s.sun) : { ...still(GROUND), colour: GOLD, ...bystander(s, k, n) }));
  const place: number[] = [], group: number[] = [];
  let slot = 0, next = 1;
  t.counts.forEach((size, g) => {
    for (let j = 0; j < size; j++) {
      const n = g === k && j === Math.floor((size - 1) / 2) ? 0 : next++;
      place[n] = slot++;
      group[n] = g;
    }
  });
  return realCrowd(t.total, (n) => {
    const own = group[n] === k, a = s.o[group[n]], colour = n === 0 ? RED : own ? BLUE : GOLD;
    const figure = act(a, n, colour, own ? WHITE : GROUND, 600, !own);
    return { ...figure, size: own ? figure.size : 1, colour, delay: 600, z: n === 0 ? 3 : own ? 2 : 1, ...(a.bare ? { hat: 0 } : {}) };
  }, place);
}

/** People walk into one group per answer. The sizes add up to 100. */
function splitCrowd(s: Scene, k: number, sizes: number[]): Person[] {
  const place: [group: number, slot: number][] = [];
  const waiting = Array.from({ length: 100 }, (_, i) => i).filter((i) => i !== YOU);
  let slot = 0;
  sizes.forEach((size, g) => {
    const group = waiting.splice(0, size - (g === k ? 1 : 0));
    if (g === k) group.splice(Math.floor(group.length / 2), 0, YOU);
    for (const i of group) place[i] = [g, slot++];
  });
  return crowd((n, i) => {
    const [g, at] = place[i];
    const spot = { x: (at % 10) * 34.2 + 4, y: Math.floor(at / 10) * 40 + 9, scale: 0.78 };
    const mine = g === k, a = s.o[g];
    const colour = n === 0 ? RED : mine ? BLUE : GOLD;
    const delay = 600 + (at % 10) * 45;
    const figure = act(a, n, colour, mine ? WHITE : GROUND, delay, !mine);
    return {
      ...figure, size: mine ? figure.size : 1, colour, delay, z: mine ? 2 : 1, ...spot, ...(a.bare ? { hat: 0 } : {}),
    };
  });
}

/** Smaller than their place, so that a hat does not run into the person above in the same colour. */
const roomy = (slot: number) => ({ scale: 0.88, x: (slot % 10) * 34.2 + 2, y: Math.floor(slot / 10) * 40 + 5 });

/** The line-up runs from the most typical at the bottom left to the rarest at the top right. You walk to your place. */
export function rankCrowd(r: number): Person[] {
  const place = r >= 50 ? r : r - 1; // the blue people are exactly the share in the headline
  const at = 99 - (Math.floor(place / 10) * 10 + (9 - (place % 10)));
  const height = (slot: number) => (9 - Math.floor(slot / 10)) * 10 + (slot % 10);
  return crowd((n, i) => {
    if (n === 0) return { ...still(WHITE), ...roomy(at), colour: RED, move: 'hop', delay: 900, z: 3 };
    const slot = i === at ? YOU : i, h = height(slot);
    if (!(r >= 50 ? h < place : h > place)) return { ...still(GROUND), ...roomy(slot), colour: GOLD };
    return { ...still(WHITE), ...roomy(slot), colour: BLUE, move: 'hop', delay: 700 + (r >= 50 ? h : 99 - h) * 9 };
  });
}

/** Every player so far, with those who share this answer acting it out. */
export const shareCrowd = (row: Row): Person[] =>
  realCrowd(row.total, (n) => (n < row.count ? member(sceneOf(row.q).o[row.k], n, row.count) : { colour: GOLD, eyeL: GROUND, eyeR: GROUND }));

/** Everyone who still matches you is blue. The room empties step by step. */
export function matchCrowd(r: Results, step: number): Person[] {
  const others = r.players - 1, few = r.players < MIN_PLAYERS;
  const left = step ? r.steps[step - 1].left : r.steps.length ? others : r.compared - 1;
  const lit = few ? left : Math.min(99, Math.ceil(left / (r.players / 100)));
  const look = (n: number): Look => {
    if (n === 0) return { ...still(WHITE), colour: RED, z: 3, ...(step === r.steps.length ? { move: 'hop', size: few ? 1.15 : 1.7, delay: 100 } : {}) };
    return n <= lit ? { ...still(WHITE), colour: BLUE, z: 2 } : { ...still(GROUND), colour: GOLD };
  };
  return few ? realCrowd(r.players, look) : crowd((n, i) => ({ ...roomy(i), ...look(n) }));
}

export const waitCrowd = (players: number) =>
  crowd((n, _i, { colour, eye }) => {
    if (n >= players) return { ...still(GROUND), colour: GOLD, opacity: 0.45 };
    const you = n === 0;
    return { ...still(you ? WHITE : eye), colour: you ? RED : colour, move: 'hop', delay: n * 90, z: you ? 3 : 1 };
  });

export function answerCrowd(row: Row, view: View): Person[] {
  if (view === 'players' && row.total < MIN_PLAYERS) return shareCrowd(row);
  const lit = Math.max(1, Math.round(view === 'surveys' ? row.survey! : row.pct));
  return crowd((n) => (n < lit ? member(sceneOf(row.q).o[row.k], n, lit) : { ...still(GROUND), colour: GOLD }));
}
