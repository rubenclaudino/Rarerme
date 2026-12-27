import scenesJson from '@/content/scenes.json';
import drawings from '@/content/drawings.json';
import { toHundred } from './compare';
import { QUESTIONS, optionIndex, type Question } from './questions';
import type { Reveal } from './reveal';
import type { Row, View } from './summary';
import type { Answers, Results, Tally } from './types';

/* Ported from the approved design (design/kit/player.js). Scene format: [drawing, movement, colour]. */
type Drawing = string[];
type Act = { move?: string; p?: Drawing[]; alt?: Drawing[][]; bare?: number; shut?: string; altShut?: string[]; size?: number; others?: string; over?: [name: string, move: string] };
type Scene = { o: Act[]; split?: number; ruler?: number; sun?: number; others?: string };
export const SCENES = scenesJson as unknown as Record<string, Scene>;
const SPOTS = drawings.spots as Record<string, string>;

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

/** A question is waiting: fourteen volunteers act out the answers. */
export function askCrowd(q: Question): Person[] {
  const s = SCENES[q.id];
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

export function showCrowd(q: Question, k: number, r: Reveal, t: Tally): Person[] {
  const s = SCENES[q.id];
  if (r.kind === 'few') return fewCrowd(s, k, r.people, t);
  // Groups need a figure for every answer, which some surveys do not have.
  const surveyed = q.options.every((o) => o.survey != null);
  if (s.split && (r.kind === 'players' || surveyed)) {
    const survey = q.options.map((o) => Math.round(o.survey ?? 0));
    const partial = survey.reduce((a, b) => a + b, 0) < 100 && survey[k] > 0;
    return splitCrowd(s, k, r.kind === 'players' ? toHundred(t.counts, k) : partial ? survey : toHundred(survey, k));
  }
  return crowd((n) => {
    if (n >= r.people) return { ...still(GROUND), colour: GOLD, ...bystander(s, k, n) };
    return member(s.o[k], n, r.people, !!s.sun);
  });
}

/** Someone who gave your answer. The first is you. */
function member(a: Act, n: number, people: number, together = false): Look {
  const colour = n === 0 ? RED : BLUE;
  const delay = together ? 0 : Math.round(n * Math.min(60, 700 / people));
  return { ...act(a, n, colour, WHITE, delay), colour, delay, z: n === 0 ? 3 : 2, ...(a.bare ? { hat: 0 } : {}) };
}

/** Under 100 players each person is one real player, and empty places are faded. */
function fewCrowd(s: Scene, k: number, people: number, t: Tally): Person[] {
  const others = t.counts.flatMap((c, i) => (i === k ? [] : Array<number>(c).fill(i)));
  return crowd((n) => {
    if (n < people) return member(s.o[k], n, people, !!s.sun);
    if (n >= t.total) return { ...still(GROUND), colour: GOLD, opacity: 0.35 };
    if (!s.split) return { ...still(GROUND), colour: GOLD, ...bystander(s, k, n) };
    const o = s.o[others[n - people]];
    return { ...act(o, n, GOLD, GROUND, 0, true), colour: GOLD, ...(o.bare ? { hat: 0 } : {}) };
  });
}

/** People walk into one group per answer. Anyone a survey left out stands faded at the end. */
function splitCrowd(s: Scene, k: number, sizes: number[]): Person[] {
  const place: [group: number, slot: number][] = [];
  const waiting = Array.from({ length: 100 }, (_, i) => i).filter((i) => i !== YOU);
  let slot = 0;
  sizes.forEach((size, g) => {
    const group = waiting.splice(0, size - (g === k ? 1 : 0));
    if (g === k) group.splice(Math.floor(group.length / 2), 0, YOU);
    for (const i of group) place[i] = [g, slot++];
  });
  for (const i of waiting) place[i] = [-1, slot++];
  return crowd((n, i) => {
    const [g, at] = place[i];
    const spot = { x: (at % 10) * 34.2 + 4, y: Math.floor(at / 10) * 40 + 9, scale: 0.78 };
    if (g < 0) return { ...still(GROUND), ...spot, colour: GOLD, opacity: 0.35 };
    const mine = g === k, a = s.o[g];
    const colour = n === 0 ? RED : mine ? BLUE : GOLD;
    const delay = 600 + (at % 10) * 45;
    const figure = act(a, n, colour, mine ? WHITE : GROUND, delay, !mine);
    return {
      ...figure, size: mine ? figure.size : 1, colour, delay, z: mine ? 2 : 1, ...spot, ...(a.bare ? { hat: 0 } : {}),
    };
  });
}

/** The line-up runs from the most typical at the bottom left to the rarest at the top right. You walk to your place. */
export function rankCrowd(r: number): Person[] {
  const at = 99 - (Math.floor(r / 10) * 10 + (9 - (r % 10)));
  const height = (slot: number) => (9 - Math.floor(slot / 10)) * 10 + (slot % 10);
  return crowd((n, i) => {
    if (n === 0) return { ...still(WHITE), slot: at, colour: RED, move: 'hop', delay: 900, z: 3 };
    const slot = i === at ? YOU : i;
    const h = height(slot);
    if (!(r >= 50 ? h < r : h > r)) return { ...still(GROUND), slot, colour: GOLD };
    return { ...still(WHITE), slot, colour: BLUE, move: 'hop', delay: 700 + (r >= 50 ? h : 99 - h) * 9 };
  });
}

/** Everyone who still matches you is blue. The room empties step by step. */
export function matchCrowd(r: Results, step: number): Person[] {
  const others = r.players - 1;
  const left = step ? r.steps[step - 1].left : others;
  const lit = Math.min(99, Math.ceil(left / Math.max(1, r.players / 100)));
  return crowd((n) => {
    if (n === 0) return { ...still(WHITE), colour: RED, z: 3, ...(step === r.steps.length ? { move: 'hop', size: 1.7, delay: 100 } : {}) };
    return n <= lit ? { ...still(WHITE), colour: BLUE, z: 2 } : { ...still(GROUND), colour: GOLD };
  });
}

export const waitCrowd = (players: number) =>
  crowd((n, _i, { colour, eye }) => {
    if (n >= players) return { ...still(GROUND), colour: GOLD, opacity: 0.45 };
    const you = n === 0;
    return { ...still(you ? WHITE : eye), colour: you ? RED : colour, move: 'hop', delay: n * 90, z: you ? 3 : 1 };
  });

export function answerCrowd(row: Row, view: View): Person[] {
  const few = view === 'players' && row.few;
  const lit = view === 'surveys' ? Math.max(1, Math.round(row.survey!)) : few ? row.count : Math.max(1, Math.round(row.pct));
  return crowd((n) =>
    n < lit
      ? member(SCENES[row.q.id].o[row.k], n, lit)
      : { ...still(GROUND), colour: GOLD, opacity: few && n >= row.total ? 0.35 : 1 },
  );
}

export type Self = { eye: string; size: number; behind: Prop[]; front: Prop[] };
const LAYERS = ['ears', 'hair', 'eyes', 'mouth', 'freckles', 'rings', 'glasses', 'skin', 'body', 'arm', 'top', 'air'];

/** Beyond the face and hair, it wears only a few of your rarest answers, or it gets overcrowded. */
const EXTRA = new Set(['body', 'arm', 'top', 'air', 'floor']);
const MOST_EXTRAS = 4;

/** Your rare self: the rarest answer wins each spot. Hair takes its colour, length and texture from three questions. */
export function rareSelf(rows: Row[], answers: Answers, big: boolean): Self {
  const picked = (id: string) => {
    const q = QUESTIONS.find((x) => x.id === id);
    return q && answers[id] ? optionIndex(q, answers[id]) : null;
  };
  const colour = picked('q002'), texture = picked('q004'), length = picked('q115'), height = picked('q018');
  const worn: { id: string; colour: string }[] = [];

  if (length !== 0 && texture !== 4) {
    let hair = texture != null ? SCENES.q004.o[texture].p![0][0] : null;
    if (length != null && (!hair || hair === 'hStraight')) hair = ['', 'hShort', 'hShoulder', 'hLong'][length];
    if (!hair && colour != null) hair = 'hShort';
    if (hair) worn.push({ id: hair, colour: colour != null ? SCENES.q002.o[colour].alt![0][0][2] : '#6b3417' });
  }
  const taken = new Map<string, Row>();
  const extras = new Set<Row>();
  for (const row of rows) {
    const a = SCENES[row.q.id].o[row.k];
    for (const [id, , c] of a.alt ? a.alt[0] : (a.p ?? [])) {
      const spot = SPOTS[id] ?? 'no';
      if (spot === 'no' || spot === 'hair' || (taken.has(spot) && taken.get(spot) !== row)) continue;
      if (EXTRA.has(spot)) {
        if (!extras.has(row) && extras.size >= MOST_EXTRAS) continue;
        extras.add(row);
      }
      taken.set(spot, row);
      worn.push({ id, colour: c === 'E' ? WHITE : c === 'B' || !c ? RED : c });
    }
  }
  const layer = (id: string) => LAYERS.indexOf(SPOTS[id]);
  worn.sort((a, b) => layer(a.id) - layer(b.id));
  const prop = (w: { id: string; colour: string }): Prop => ({
    id: w.id === 'bar' ? 'barbell' : w.id,
    move: SPOTS[w.id] === 'air' ? 'aside' : '',
    delay: 0,
    opacity: 1,
    colour: w.colour,
  });
  return {
    eye: taken.has('eyes') ? 'none' : WHITE,
    size: height != null ? [0.72, 0.86, 1, 1.06, 1.12][height] : 1,
    behind: worn.filter((w) => w.id === 'bar').map(prop),
    front: worn.filter((w) => w.id !== 'bar' && (big || !/^snap/.test(w.id))).map(prop),
  };
}
