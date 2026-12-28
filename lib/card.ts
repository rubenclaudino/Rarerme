import { MIN_PLAYERS } from './compare';
import { act, sceneOf } from './crowd';
import { escape, figureSvg } from './drawing';
import { TEXT, percent, type Lang } from './i18n';
import { portrait, portraitDefs, rosette } from './portrait';
import type { Row } from './summary';
import type { Answers, Results } from './types';

/* The card at the end, as one SVG string. The same string is shown on screen and saved as a picture. */

export const CARD = { width: 400, height: 540 };
export type Box = { x: number; y: number; width: number; height: number };
/** What only the browser knows: how wide text is, and how much room a drawing takes. */
export type Measure = { text: (t: string, size: number, weight: number) => number; box: (svg: string) => Box };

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

/** The answers on the card: those that single you out, then your rarest. Personal ones stay off, because the card is for sharing. */
export function cardRows(rows: Row[], results: Results): Row[] {
  const free = rows.filter((r) => !r.q.personal);
  const steps = results.cardSteps.length <= 3 ? results.cardSteps.flatMap((s) => free.find((r) => r.q.id === s.question) ?? []) : [];
  return [...steps, ...free.filter((r) => !steps.includes(r))].slice(0, 3).sort((a, b) => a.pct - b.pct);
}

/** Nobody else gave the same answers. Said only when it was counted. */
const alone = (steps: Results['steps']) => steps.length > 0 && steps[steps.length - 1].left === 0;

export function headline(results: Results, lang: Lang): { title: string; line: string } {
  const t = TEXT[lang], { players, steps, cardSteps } = results;
  if (alone(cardSteps) && cardSteps.length <= 3) return { title: t.oneOfOne, line: t.onlyWithMix(players) };
  if (alone(steps)) return { title: t.oneOfOne, line: t.setApart(steps.length, players) };
  return { title: t.playerNumber(results.number), line: players === 1 ? t.amongFirst : t.among(players) };
}

export function cardSvg(p: { lang: Lang; answers: Answers; rows: Row[]; results: Results }, m: Measure): string {
  const t = TEXT[p.lang], { results } = p;
  const { title, line } = headline(results, p.lang);
  const text = (s: string, x: number, y: number, size: number, weight: number, extra = '') =>
    `<text x="${x}" y="${y}" font-size="${size.toFixed(1)}" font-weight="${weight}" ${extra}>${escape(s)}</text>`;
  const middle = 'text-anchor="middle"', end = 'text-anchor="end"';
  const big = Math.min(50, (50 * 340) / m.text(title, 50, 800));
  const under = fitText(line, 16, 600, 340, m);
  const badge = results.rank != null && results.rank >= 50 && results.players >= MIN_PLAYERS ? t.top(100 - results.rank) : t.edition(results.number);

  const list = cardRows(p.rows, results).map((row, i) => {
    const y = 384 + i * 49;
    const figure = figureSvg(act(sceneOf(row.q).o[row.k], 0, '#c81e1e', '#ffffff', 0), '#c81e1e', row.q.options[row.k].label);
    const b = m.box(figure), scale = Math.min(36 / (b.width + 2), 36 / (b.height + 2));
    const share = row.total >= MIN_PLAYERS ? percent(row.pct, p.lang) : t.of(row.count, row.total);
    const room = 292 - m.text(share, 18, 800) - 14;
    const label = fitText(row.me, 17, 700, room, m);
    const step = label.size * 1.08, first = y + 20 + label.size * 0.34 - ((label.lines.length - 1) * step) / 2;
    return (
      (i ? `<path d="M80 ${y - 4.5}H372" stroke="#3b1604" stroke-opacity=".14"/>` : '') +
      `<rect x="28" y="${y}" width="40" height="40" rx="12" fill="#ffd56a"/>` +
      `<g transform="translate(${(48 - (b.x + b.width / 2) * scale).toFixed(2)} ${(y + 20 - (b.y + b.height / 2) * scale).toFixed(2)}) scale(${scale.toFixed(3)})">${figure}</g>` +
      label.lines.map((l, j) => text(l, 80, first + j * step, label.size, 700, 'fill="#3b1604"')).join('') +
      text(share, 372, y + 26.5, 18, 800, `${end} fill="#c81e1e"`)
    );
  });

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD.width} ${CARD.height}" font-family="'Baloo 2', 'Trebuchet MS', sans-serif">` +
    `<defs>${portraitDefs(p.answers)}` +
    '<radialGradient id="night" gradientUnits="userSpaceOnUse" cx="200" cy="140" r="230"><stop stop-color="#7d2a16"/><stop offset="1" stop-color="#260904"/></radialGradient>' +
    '<linearGradient id="foil" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0bd"/><stop offset=".22" stop-color="#d9931a"/><stop offset=".45" stop-color="#ffe08a"/><stop offset=".7" stop-color="#b9720c"/><stop offset="1" stop-color="#ffe7a3"/></linearGradient>' +
    '<clipPath id="window"><path d="M7 296V35A28 28 0 0 1 35 7H365A28 28 0 0 1 393 35V296z"/></clipPath></defs>' +
    `<rect width="${CARD.width}" height="${CARD.height}" rx="34" fill="url(#foil)"/>` +
    '<rect x="6" y="6" width="388" height="528" rx="29" fill="#fff6dc"/>' +
    `<g clip-path="url(#window)"><path d="M0 0H400V300H0z" fill="url(#night)"/>${rosette(p.answers)}` +
    '<circle cx="200" cy="140" r="112" fill="url(#halo)"/><circle cx="200" cy="140" r="104.5" fill="none" stroke="#fff6d5" stroke-width="1.3"/>' +
    `<g transform="translate(-7.2 -2) scale(1.036)">${portrait(p.answers)}</g></g>` +
    '<path d="M7 296H393" stroke="url(#foil)" stroke-width="5"/>' +
    text('RarerMe', 26, 40, 21, 800, 'fill="#fff6dc" letter-spacing="-.4"') +
    text(badge, 374, 39, 17, 700, `${end} fill="#ffd56a"`) +
    text(title, 200, 340, big, 800, `${middle} fill="#c81e1e" letter-spacing="-1.2"`) +
    under.lines.map((l, i) => text(l, 200, under.lines.length > 1 ? 357 + i * 15 : 363, under.lines.length > 1 ? Math.min(14, under.size) : under.size, 600, `${middle} fill="#3b1604"`)).join('') +
    `${list.join('')}</svg>`
  );
}
