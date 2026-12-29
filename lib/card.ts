import drawings from '@/content/drawings.json';
import { MIN_PLAYERS } from './compare';
import { TYPED, act, sceneOf } from './crowd';
import { PEOPLE_HATS, escape, figureSvg } from './drawing';
import { TEXT, thousands, type Lang } from './i18n';
import { LOGO, logoSvg } from './logo';
import { isOpen } from './questions';
import type { Row } from './summary';
import type { Results } from './types';

/* The card at the end: everyone who has played, shrinking answer by answer until only you are left. It is one SVG
   string, shown on screen and saved as a picture. Every number on it is counted from real players. */

export const CARD = { width: 400, height: 540 };
export type Box = { x: number; y: number; width: number; height: number };
/** What only the browser knows: how wide text is, and how much room a drawing takes. */
export type Measure = { text: (t: string, size: number, weight: number) => number; box: (svg: string) => Box };

const RED = '#c81e1e', BLUE = '#1f43c4', ORANGE = '#e8590c', INK = '#3b1604', CREAM = '#fff6dc', YELLOW = '#ffc42e', WHITE = '#ffffff';
const LEFT = 26, RIGHT = 374, ROOM = RIGHT - LEFT;
/** More people than this are too small to see, so the crowd stops growing. The number beside it does not. */
const MOST = 400, MOST_ACTING = 120;

/** Splits text over at most two lines, as evenly as it can, and says at what size it fits. */
export function fitText(t: string, size: number, weight: number, room: number, m: Measure): { lines: string[]; size: number } {
  if (m.text(t, size, weight) <= room) return { lines: [t], size };
  const words = t.split(' ');
  let best = [t], width = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const w = Math.max(...lines.map((l) => m.text(l, size, weight)));
    if (w < width) [best, width] = [lines, w];
  }
  if (width === Infinity) width = m.text(t, size, weight);
  return { lines: best, size: Math.min(size, (size * room) / width) };
}

export type Stage = { row: Row; left: number; label: string };
/** Your answers on the card, in the order they shrink the crowd. */
export function stages(rows: Row[], results: Results, lang: Lang): Stage[] {
  return results.cardSteps.flatMap((s) => {
    const row = rows.find((r) => r.q.id === s.question && !r.q.personal);
    return row ? [{ row, left: s.left }] : [];
  }).map((s, i) => ({ ...s, label: i ? TEXT[lang].and(s.row.me) : s.row.me }));
}

/** The last words on the card. */
export function headline(list: Stage[], results: Results, lang: Lang): { title: string; line: string } {
  const t = TEXT[lang], last = list[list.length - 1];
  if (!last) return { title: t.playerNumber(results.number), line: results.players === 1 ? t.amongFirst : t.among(results.players) };
  return { title: last.left ? `${thousands(last.left + 1, lang)} ${t.ofUs}` : t.onlyMe, line: last.row.me };
}

/** The whole card in words, for people who cannot see it. */
export function inWords(rows: Row[], results: Results, lang: Lang): string {
  const t = TEXT[lang], list = stages(rows, results, lang), end = headline(list, results, lang);
  return [
    `${thousands(results.players, lang)} ${t.playersCount(results.players)}`,
    ...list.slice(0, -1).map((s) => `${s.label}: ${thousands(s.left + 1, lang)} ${t.ofUs}`),
    `${end.line}: ${end.title}`,
  ].join('. ');
}

const SPOTS = drawings.spots as Record<string, string>;
/** You with every answer on the card that can be drawn together. The last one always shows, because it singles you out. */
function dressed(list: Stage[]): string {
  const base = act({}, 0, RED, WHITE, 0);
  const looks = [...list].reverse().map(({ row }) => ({ row, figure: act(sceneOf(row.q).o[row.k], 0, RED, WHITE, 0) }));
  const taken = new Set<string>();
  const worn = looks.flatMap(({ figure }, i) => {
    const spots = figure.props.map((p) => (p.id === TYPED ? 'body' : (SPOTS[p.id] ?? 'no')));
    if (i && spots.some((s) => s === 'no' || taken.has(s))) return [];
    for (const s of spots) for (const x of s === 'no' ? ['body', 'arm', 'floor', 'top'] : [s]) taken.add(x);
    return figure.props.map((prop, j) => ({ prop, hair: spots[j] === 'hair' }));
  });
  const props = [...worn.filter((w) => w.hair), ...worn.filter((w) => !w.hair)].map((w) => w.prop);
  const number = list.find((s) => isOpen(s.row.q))?.row;
  return figureSvg({ ...(looks[0]?.figure ?? base), props }, RED, number ? number.q.options[number.k].label : '');
}

/** Places `n` people as large as fits, in rows on the floor of the band. `space` is the room one of them takes. */
export function places(n: number, top: number, floor: number, space: Box, largest: number, overlap: number): { x: number; y: number; scale: number }[] {
  const tall = 40 - space.y, height = floor - top;
  let scale = largest, per = n, lines = 1;
  for (; scale > 0.1; scale -= 0.01) {
    per = Math.max(1, Math.floor(ROOM / (space.width * scale)));
    lines = Math.ceil(n / per);
    if (tall * scale * (1 + (lines - 1) * overlap) <= height) break;
  }
  per = Math.min(n, Math.ceil(n / lines));
  const used = lines > 1 ? ROOM : Math.min(ROOM, n * space.width * scale * 1.25);
  const cell = used / per;
  return Array.from({ length: n }, (_, i) => {
    const line = Math.floor(i / per), x = LEFT + (ROOM - used) / 2 + ((i % per) + 0.5) * cell;
    return { x: x - (space.x + space.width / 2) * scale, y: floor - (lines - 1 - line) * tall * overlap * scale - 40 * scale, scale };
  });
}

export function cardSvg(p: { lang: Lang; rows: Row[]; results: Results }, m: Measure): string {
  const t = TEXT[p.lang], { results, lang } = { ...p }, list = stages(p.rows, results, lang);
  const text = (s: string, x: number, y: number, size: number, weight: number, fill: string, end = false) =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size.toFixed(1)}" font-weight="${weight}" fill="${fill}"${end ? ' text-anchor="end"' : ''}>${escape(s)}</text>`;
  const use = (id: string, at: { x: number; y: number; scale: number }, colour = '') =>
    `<use href="#card-${id}" transform="translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) scale(${at.scale.toFixed(3)})"${colour && ` color="${colour}"`}/>`;
  const defs: string[] = [];
  const middle = list.slice(0, -1).slice(0, 2);
  const [first, between, foot] = [[270, 0, 214], [196, 144, 144], [152, 112, 108]][middle.length];
  const band = (i: number, y: number, h: number, colour: string, inner: string) =>
    `<g class="band" style="--n:${i}"><rect y="${y}" width="${CARD.width}" height="${h + 1}" fill="${colour}"/>${inner}</g>`;
  /** A large number with a word, and an answer at the other end of the line. */
  const caption = (y: number, n: number, word: string, answer: string, ink: string) => {
    const number = thousands(n, lang), wide = m.text(number, 34, 800);
    const from = LEFT + wide + 9 + m.text(word, 18, 700) + 18;
    const fit = answer ? fitText(answer, 18, 700, RIGHT - from, m) : { lines: [], size: 0 };
    const size = fit.lines.length > 1 ? Math.min(16, fit.size) : fit.size;
    return (
      text(number, LEFT, y + 36, 34, 800, ink) + text(word, LEFT + wide + 9, y + 35, 18, 700, ink) +
      fit.lines.map((l, i) => text(l, RIGHT, y + (fit.lines.length > 1 ? 25 + i * size * 1.05 : 35), size, 700, ink, true)).join('')
    );
  };
  /** You stand near the middle. */
  const mine = (at: { x: number; y: number }[]) => {
    const x = CARD.width / 2 - 8, y = (at[0].y + at[at.length - 1].y) / 2, off = (q: { x: number; y: number }) => Math.abs(q.x - x) + Math.abs(q.y - y) * 2;
    return at.reduce((best, q, i) => (off(q) < off(at[best]) ? i : best), 0);
  };

  // Everyone who has played.
  PEOPLE_HATS.forEach((hat, i) => defs.push(
    `<g id="card-p${i}"><g fill="currentColor"><path d="M3 40V29a13 12 0 0 1 26 0v11z"/><circle cx="16" cy="10" r="8.5"/>${hat}</g><circle cx="13" cy="10" r="1.4" fill="${WHITE}"/><circle cx="19" cy="10" r="1.4" fill="${WHITE}"/></g>`,
    `<g id="card-q${i}"><use href="#card-p${i}"/><circle cx="13" cy="10" r="1.6" fill="${INK}"/><circle cx="19" cy="10" r="1.6" fill="${INK}"/></g>`,
  ));
  const people = Math.min(results.players, MOST);
  const crowd = places(people, 104, 56 + first - 3, { x: 0, y: -4, width: 32, height: 44 }, 2.6, 0.72)
    .map((at, i, all) => {
      if (i === mine(all)) return use('p0', at, RED);
      const colour = (i * 7 + Math.floor(i / 34)) % 4;
      return use(`${colour ? 'p' : 'q'}${(i * 5 + Math.floor(i / 10) * 3) % 8}`, at, [WHITE, BLUE, ORANGE, INK][colour]);
    });

  // Those who are still like you after each answer, acting it out.
  const looks = [{ back: ORANGE, ink: WHITE }, { back: BLUE, ink: WHITE }];
  const act1 = (row: Row, colour: string, eye: string) => figureSvg(act(sceneOf(row.q).o[row.k], 0, colour, eye, 0), colour, row.q.options[row.k].label);
  const rest = middle.map(({ row, left, label }, i) => {
    const y = 56 + first + i * between, { back, ink } = looks[i], n = Math.min(left + 1, MOST_ACTING);
    defs.push(`<g id="card-a${i}">${act1(row, WHITE, back)}</g>`, `<g id="card-m${i}">${act1(row, RED, WHITE)}</g>`);
    const b = m.box(act1(row, RED, WHITE)), x = Math.min(0, b.x), top = Math.min(-2, b.y);
    const space = { x, y: top, width: Math.max(32, b.x + b.width) - x, height: 40 - top };
    const row1 = places(n, y + 50, y + between - 1, space, 1.5, 1.04).map((at, j, all) => use(j === mine(all) ? `m${i}` : `a${i}`, at));
    return band(i + 1, y, between, back, caption(y, left + 1, t.ofUs, label, ink) + row1.join(''));
  });

  // You.
  const y = CARD.height - foot, last = list[list.length - 1], end = headline(list, results, lang);
  const you = dressed(list);
  const b = m.box(you), scale = Math.min((foot + 8) / (40 - Math.min(0, b.y)), 128 / Math.max(32, b.width), 4);
  const edge = RIGHT + 4 - b.width * scale, room = edge - LEFT - 10;
  const big = Math.min(50, (50 * room) / m.text(end.title, 50, 800)), under = fitText(end.line, 18, 700, room, m);
  const start = y + foot / 2 - (under.lines.length > 1 ? 6 : -2);
  const me =
    text(end.title, LEFT, start, big, 800, RED) + under.lines.map((l, i) => text(l, LEFT, start + 25 + i * under.size * 1.08, under.size, 700, INK)).join('') +
    `<g transform="translate(${(edge - b.x * scale).toFixed(1)} ${(CARD.height - 40 * scale).toFixed(1)}) scale(${scale.toFixed(3)})">${you}</g>`;

  const badge = results.rank != null && results.rank >= 50 && results.compared >= MIN_PLAYERS ? t.top(100 - results.rank) : t.edition(results.number);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD.width} ${CARD.height}" font-family="'Baloo 2', 'Trebuchet MS', sans-serif">` +
    `<defs>${defs.join('')}<clipPath id="card-shape"><rect width="${CARD.width}" height="${CARD.height}" rx="34"/></clipPath></defs>` +
    `<g clip-path="url(#card-shape)"><rect width="${CARD.width}" height="${CARD.height}" fill="${YELLOW}"/>` +
    band(0, 0, 56 + first, YELLOW, `<svg x="${LEFT}" y="17" width="37" height="30" viewBox="0 0 ${LOGO.width} ${LOGO.height}" color="${INK}">${logoSvg('card-logo')}</svg>` + text('RarerMe', LEFT + 44, 43, 22, 800, INK) + text(badge, RIGHT, 42, 18, 800, INK, true) + caption(56, results.players, t.playersCount(results.players), '', INK) + crowd.join('')) +
    `${rest.join('')}${band(middle.length + 1, y, foot, CREAM, me)}</g></svg>`
  );
}
