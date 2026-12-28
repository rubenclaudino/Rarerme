import { QUESTIONS } from './questions';
import type { Row } from './summary';

/* Your print: a fingerprint made of your answers. Every ridge is one question. The rarer your answer, the
   thicker and brighter its ridge, and a question you have not answered stays faint. Personal questions are left
   out, because the card is for sharing. One SVG string, so the screen and the saved picture are the same drawing. */

const OPEN = QUESTIONS.filter((q) => !q.personal);
export const PRINT = { x: 200, y: 151, width: 206, height: 256 };
const RINGS = 14, GAP = 9.4;
const FAINT = [94, 42, 22], GOLD = [[176, 112, 32], [240, 176, 58], [255, 240, 196]];
const RED = '#ff5038';
type Point = [x: number, y: number];

const f = (n: number) => String(Math.round(n * 10) / 10);
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

/** The same answers always give the same numbers, 0 to 1. */
export function seeded(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cuts the ridges of a finger into one piece for each question. */
function ridges(random: () => number): { points: Point[]; ring: number }[] {
  const lean = (random() - 0.5) * 0.7, turn = random() * 6.28;
  const waves = [2, 3, 5].map((n, i) => ({ n, size: [0.075, 0.05, 0.016][i] * (0.5 + random()), at: random() * 6.28, twist: (random() - 0.5) * 0.035 }));
  const core = { x: PRINT.x + (random() - 0.5) * 16, y: PRINT.y - 2 + random() * 14 }, narrow = 0.72 + random() * 0.14;
  const rough = Array.from({ length: 4 }, () => random() * 6.28);
  const inside = ([x, y]: Point) => {
    const u = (x - PRINT.x) / (PRINT.width / 2), v = (y - PRINT.y) / (PRINT.height / 2), a = Math.atan2(v, u);
    return Math.abs(u) ** 2.3 + Math.abs(v) ** 2.3 < 1 + 0.035 * Math.sin(7 * a + rough[0]) + 0.03 * Math.sin(17 * a + rough[1]);
  };
  const lines: { points: Point[]; ring: number; length: number }[] = [];
  for (let ring = 0; ring < RINGS + 5; ring++) {
    const r = 5 + ring * GAP, steps = Math.max(24, Math.round(r * 3));
    let run: Point[] = [];
    const keep = () => {
      if (run.length > 5) lines.push({ points: run, ring, length: run.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - run[i][0], p[1] - run[i][1]), 0) });
      run = [];
    };
    for (let i = 0; i <= steps; i++) {
      const a = turn + ring * 0.9 + (i / steps) * (Math.PI * 2 - Math.min(0.5, 5 / r));
      const bent = r * (1 + waves.reduce((s, w) => s + w.size * Math.sin(w.n * a + w.at + r * w.twist), 0));
      const x = bent * narrow * Math.cos(a), y = bent * Math.sin(a) * (Math.sin(a) > 0 ? 0.92 : 1.04);
      const p: Point = [core.x + x + lean * y * 0.35, core.y + y];
      if (inside(p)) run.push(p);
      else keep();
    }
    keep();
  }
  // Share the pieces out by length: each line gets one, and the next always goes to the line with the longest pieces.
  lines.sort((a, b) => b.length - a.length);
  const used = lines.slice(0, OPEN.length).map((l) => ({ ...l, pieces: 1 }));
  for (let n = used.length; n < OPEN.length; n++) used.reduce((a, b) => (b.length / b.pieces > a.length / a.pieces ? b : a)).pieces++;
  return used.flatMap((l) => {
    const cuts = Array.from({ length: l.pieces + 1 }, (_, i) => (i === 0 ? 0 : i === l.pieces ? 1 : (i + (random() - 0.5) * 0.5) / l.pieces));
    return cuts.slice(1).map((to, i) => {
      const last = l.points.length - 1, space = Math.ceil((last / l.length) * 6.5);
      return { ring: l.ring, points: l.points.slice(Math.round(cuts[i] * last), Math.max(Math.round(cuts[i] * last) + 2, Math.round(to * last) - (to < 1 ? space : 0) + 1)) };
    });
  });
}

const path = (p: Point[]) => {
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 2; i < p.length - 1; i += 2) d += `Q${f(p[i - 1][0])} ${f(p[i - 1][1])} ${f(p[i][0])} ${f(p[i][1])}`;
  return `${d}L${f(p[p.length - 1][0])} ${f(p[p.length - 1][1])}`;
};

/** `marked`: the answers listed on the card. Their ridges are red. */
export function print(rows: Row[], marked: Row[] = []): string {
  const mine = rows.filter((r) => !r.q.personal), byId = new Map(mine.map((r) => [r.q.id, r]));
  const random = seeded(mine.map((r) => `${r.q.id}:${r.q.options[r.k].id}:${r.q.options[r.k].label}`).sort().join());
  const pieces = ridges(random);
  const order = OPEN.map((q) => ({ id: q.id, at: random() })).sort((a, b) => a.at - b.at).map((x) => x.id);
  // The red ridges go where they show: long ones, away from the edge and from each other.
  const taken: number[] = [];
  marked.forEach((row, i) => {
    const middle = (k: number) => pieces[k].points[pieces[k].points.length >> 1];
    const score = (k: number) =>
      Math.min(pieces[k].points.length, 60) - Math.abs(pieces[k].ring - [8, 5, 10][i % 3]) * 14 +
      Math.min(80, ...taken.map((o) => Math.hypot(middle(o)[0] - middle(k)[0], middle(o)[1] - middle(k)[1]))) * 1.2;
    const best = pieces.map((_, k) => k).filter((k) => !taken.includes(k)).reduce((a, b) => (score(b) > score(a) ? b : a));
    const from = order.indexOf(row.q.id);
    [order[from], order[best]] = [order[best], order[from]];
    taken.push(best);
  });
  const lines = pieces.map(({ points, ring }, k) => {
    const row = byId.get(order[k]), red = taken.includes(k), [x, y] = points[points.length >> 1];
    const rare = row ? Math.min(1, Math.log2(100 / Math.max(row.pct, 1)) / 4.5) : 0;
    const light = Math.min(1, 0.12 + rare * 0.62 + 0.26 * (0.5 + 0.5 * Math.sin((x + y) / 38)));
    const gold = light < 0.5 ? mix(GOLD[0], GOLD[1], light * 2) : mix(GOLD[1], GOLD[2], light * 2 - 1);
    const colour = red ? RED : `rgb(${(row ? gold : FAINT).map(Math.round).join()})`;
    return { red, svg: `<path class="ridge" style="--n:${ring}" d="${path(points)}" stroke="${colour}" stroke-width="${f(red ? 6.4 : row ? 2.6 + rare * 3 : 2)}"/>` };
  });
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${lines.sort((a, b) => +a.red - +b.red).map((l) => l.svg).join('')}</g>`;
}
