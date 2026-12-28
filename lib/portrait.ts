import type { Answers } from './types';

/* Your portrait on the result card, drawn from the answers about how you look. It is one SVG string, so the
   screen and the saved picture are the same drawing. Coordinates: the head is centred on 200, 132. */

type Tone = { base: string; dark: string; light: string };
const HAIR: Record<string, Tone> = {
  black: { base: '#241917', dark: '#0f0908', light: '#6b5148' },
  dark_brown: { base: '#55301a', dark: '#2f170a', light: '#9a6440' },
  light_brown: { base: '#a0683a', dark: '#6d3f1b', light: '#d9a56c' },
  blonde: { base: '#efc662', dark: '#bd8a28', light: '#fff0b8' },
  red: { base: '#e47a2e', dark: '#a64912', light: '#ffbd7c' },
  other: { base: '#d6d0cb', dark: '#978e88', light: '#ffffff' },
};
const EYES: Record<string, [left: string, right: string]> = {
  brown: ['#6b3b1c', '#6b3b1c'],
  blue: ['#2f86dd', '#2f86dd'],
  green: ['#2f9150', '#2f9150'],
  hazel: ['#a2752a', '#a2752a'],
  grey: ['#7f8d99', '#7f8d99'],
  two_colours: ['#2f86dd', '#6b3b1c'],
  other: ['#8455cf', '#8455cf'],
};
const CLOTHES: Record<string, Tone> = {
  blue: { base: '#2650d6', dark: '#142f8c', light: '#6f92ff' },
  green: { base: '#24865a', dark: '#0f5134', light: '#69c596' },
  red: { base: '#7d1230', dark: '#4a0719', light: '#c74a6c' },
  purple: { base: '#6a3db5', dark: '#3f1f78', light: '#a986e6' },
  pink: { base: '#ee8fb0', dark: '#b9557a', light: '#ffd0df' },
  yellow: { base: '#ffd24a', dark: '#c58c0d', light: '#fff0b0' },
  orange: { base: '#f08a2c', dark: '#ae5410', light: '#ffc386' },
  black: { base: '#2b2624', dark: '#0f0d0c', light: '#6f6661' },
  white: { base: '#fff8ea', dark: '#cdbb9b', light: '#ffffff' },
  other: { base: '#2f9fa8', dark: '#13636b', light: '#84d9de' },
};
/** The disc behind the head. Blonde hair would disappear on gold. */
const halo = (answers: Answers) => (answers.q002 === 'blonde' ? ['#8fb0ff', '#3b62e0', '#17308f'] : ['#ffe9a6', '#ffc940', '#e8940c']);
const LINE = '#5c0d0a';
const CX = 200, CY = 132;
const f = (n: number) => String(Math.round(n * 10) / 10);

/** The same answers always give the same numbers, 0 to 1. */
export function seeded(answers: Answers) {
  let h = 2166136261;
  for (const c of JSON.stringify(Object.entries(answers).sort())) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5;
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };
}

/** Fine lines around the halo, like those on a banknote. No two sets of answers give the same ones. */
export function rosette(answers: Answers): string {
  const random = seeded(answers);
  const petals = 5 + Math.floor(random() * 8), inner = 2 + Math.floor(random() * 5);
  const depth = 14 + random() * 14, twist = 0.05 + random() * 0.12;
  let out = '';
  for (let line = 0; line < 16; line++) {
    const r = 118 + line * 8;
    const points = Array.from({ length: 181 }, (_, i) => {
      const a = (i / 180) * Math.PI * 2;
      const at = r + depth * Math.sin(petals * a + line * twist * petals) * Math.cos(inner * a + line * 0.1);
      return `${f(CX + at * Math.cos(a))} ${f(CY + at * Math.sin(a))}`;
    });
    out += `<path d="M${points.join('L')}Z" opacity="${f(0.75 - line * 0.035)}"/>`;
  }
  return `<g fill="none" stroke="#f3b63a" stroke-width=".7">${out}</g>`;
}

type Shape = { end: number; width: number; top: number };
/** The outside of the hair, from the bottom left over the crown to the bottom right. */
function outline({ end, width, top }: Shape, step: number): [number, number][] {
  const points: [number, number][] = [];
  const side = Math.max(0, end - CY);
  const flare = (y: number) => width + (y / 145) * 9;
  for (let y = side; y > 0; y -= step) points.push([CX - flare(y), CY + y]);
  const n = Math.round((Math.PI * (width + CY - top)) / 2 / step);
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (1 - i / n);
    points.push([CX + width * Math.cos(a), CY - (CY - top) * Math.sin(a)]);
  }
  for (let y = step; y <= side; y += step) points.push([CX + flare(y), CY + y]);
  return points;
}
const poly = (p: [number, number][]) => `M${p.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
const dots = (p: [number, number][], r: number) => p.map(([x, y], i) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * (i % 2 ? 1 : 0.86))}"/>`).join('');
const curls = (p: [number, number][], r: number) =>
  p.map(([x, y]) => `<path d="M${f(x - r * 0.5)} ${f(y + r * 0.1)}a${f(r * 0.52)} ${f(r * 0.52)} 0 0 1 ${f(r * 0.95)} ${f(-r * 0.2)}"/>`).join('');

function hair(texture: string, length: string): { back: string; front: string } {
  if (texture === 'i_have_none') return { back: '', front: '<path d="M176 92q12 -10 28 -9" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>' };
  if (length === 'shaved_or_bald')
    return { back: '', front: '<path d="M156 122C154 92 172 79 200 79s46 13 44 43c-3 -13 -8 -20 -14 -24q-30 -9 -60 0c-6 4 -11 11 -14 24z" fill="url(#hair)" opacity=".5"/>' };
  const tight = texture === 'coily', round = tight || texture === 'curly';
  const end = { short: 138, to_the_shoulders: 204, longer: 262 }[length] ?? 138;
  if (round) {
    const r = tight ? 9 : 14, grow = tight ? 16 : 6;
    const big = { end: tight ? Math.min(end, 225) : end, width: 47 + grow, top: 76 - grow };
    const edge = outline(big, r * 1.15);
    const inside = outline({ end: big.end - r, width: big.width - r * 1.3, top: big.top + r * 1.3 }, r * 1.5);
    const forehead: [number, number][] = Array.from({ length: tight ? 11 : 7 }, (_, i) => {
      const t = i / (tight ? 10 : 6);
      return [156 + t * 88, 116 - Math.sin(t * Math.PI) * (tight ? 26 : 24)];
    });
    const crown = outline({ end: CY - 1, width: 47, top: 82 }, r).filter(([, y]) => y < 108);
    return {
      back: `<g fill="url(#hair)"><path d="${poly(edge)}"/>${dots(edge, r)}</g><g fill="none" stroke="url(#shine)" stroke-width="1.6" stroke-linecap="round" opacity=".55">${curls([...edge, ...inside], r)}</g>`,
      front: `<g fill="url(#hair)"><path d="M156 116C152 86 172 74 200 74s48 12 44 42q-10 -24 -44 -25t-44 25z"/>${dots(crown, r * 0.8)}${dots(forehead, r * 0.85)}</g><g fill="none" stroke="url(#shine)" stroke-width="1.6" stroke-linecap="round" opacity=".7">${curls([...forehead, ...crown], r * 0.85)}</g>`,
    };
  }
  const wavy = texture === 'wavy';
  const edge = outline({ end, width: 51, top: 72 }, 3).map(([x, y]): [number, number] => {
    const down = Math.max(0, Math.min(1, (y - 105) / 30));
    return [x + (wavy ? Math.sin(y / 9 + (x < CX ? 0 : 1.2)) * 4.5 * down : 0), y];
  });
  // The ends curve in slightly instead of stopping in a straight cut.
  const [left, right] = [edge[0], edge[edge.length - 1]];
  const back = `${poly(edge).slice(0, -1)}Q${f(right[0] - 14)} ${f(end + 9)} ${f(right[0] - 30)} ${f(end + 5)}L${f(left[0] + 30)} ${f(end + 5)}Q${f(left[0] + 14)} ${f(end + 9)} ${f(left[0])} ${f(end)}Z`;
  const strands = end > 150
    ? [-1, 1].flatMap((s) => [0, 1, 2].map((i) => {
        const x = CX + s * (52 - i * 4), bend = wavy ? 5 : 1.5;
        return `<path d="M${f(x)} ${f(128 + i * 6)}q${bend * s} ${f((end - 135) / 4)} 0 ${f((end - 135) / 2)}t${s * 3} ${f((end - 145) / 2)}"/>`;
      })).join('')
    : '';
  const fringe = wavy
    ? 'M150 132C143 92 164 68 202 68s56 26 48 64c-3 -14 -7 -22 -12 -27c-7 2 -12 -2 -17 -8c-9 9 -20 6 -27 12c-8 7 -17 3 -26 5c-9 2 -14 8 -18 18z'
    : 'M150 134C143 92 164 69 202 69s56 25 48 65c-2 -16 -8 -27 -18 -36c-20 14 -46 16 -62 15c-10 3 -16 9 -20 21z';
  return {
    back: `<path d="${back}" fill="url(#hair)"/><g fill="none" stroke="url(#shine)" stroke-width="1.5" stroke-linecap="round" opacity=".5">${strands}</g>`,
    front: `<path d="${fringe}" fill="url(#hair)"/><g fill="none" stroke="url(#shine)" stroke-linecap="round" opacity=".75"><path d="M165 98q12 -19 35 -21" stroke-width="4"/><path d="M170 107q28 0 52 -14M160 112q4 -8 9 -12M229 88q9 8 12 19" stroke-width="1.6"/></g>`,
  };
}

const gradient = (id: string, t: Tone) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${t.light}"/><stop offset=".28" stop-color="${t.base}"/><stop offset="1" stop-color="${t.dark}"/></linearGradient>`;

/** The gradients the portrait needs. Put these in the same SVG. */
export function portraitDefs(answers: Answers): string {
  const h = HAIR[answers.q002] ?? HAIR.dark_brown;
  const [a, b, c] = halo(answers);
  return (
    `<linearGradient id="halo" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>` +
    `<linearGradient id="hair" gradientUnits="userSpaceOnUse" x1="150" y1="50" x2="250" y2="260"><stop stop-color="${h.base}"/><stop offset="1" stop-color="${h.dark}"/></linearGradient>` +
    `<linearGradient id="shine" gradientUnits="userSpaceOnUse" x1="140" y1="60" x2="260" y2="250"><stop stop-color="${h.light}"/><stop offset="1" stop-color="${h.base}"/></linearGradient>` +
    gradient('wear', CLOTHES[answers.q028] ?? CLOTHES.blue) +
    '<linearGradient id="skin" x1=".15" y1="0" x2=".85" y2="1"><stop stop-color="#ff7d5f"/><stop offset=".5" stop-color="#e84a33"/><stop offset="1" stop-color="#c42d20"/></linearGradient>' +
    '<linearGradient id="neck" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#9f2217"/><stop offset="1" stop-color="#d23b28"/></linearGradient>' +
    '<radialGradient id="blush"><stop stop-color="#ff8a66" stop-opacity=".75"/><stop offset="1" stop-color="#ff8a66" stop-opacity="0"/></radialGradient>'
  );
}

/** Head and shoulders, without a background. */
export function portrait(answers: Answers): string {
  const texture = answers.q004 ?? 'straight', length = answers.q115 ?? 'short';
  const h = hair(texture, length);
  const [eyeL, eyeR] = EYES[answers.q003] ?? EYES.brown;
  const bare = texture === 'i_have_none' || length === 'shaved_or_bald';
  const brow = (HAIR[answers.q002] ?? HAIR.dark_brown).dark;
  const eye = (x: number, iris: string) =>
    `<ellipse cx="${x}" cy="136" rx="9" ry="7.2" fill="#fffaf0"/><circle cx="${x}" cy="136" r="5.7" fill="${iris}"/><circle cx="${x}" cy="136" r="2.7" fill="#1c0d08"/><circle cx="${x + 2}" cy="133.6" r="1.7" fill="#fff"/><path d="M${x - 10} 134.5q10 -11 20 0" fill="none" stroke="#3a0705" stroke-width="2.4" stroke-linecap="round"/>`;
  const speck = (x: number, y: number, r = 1.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffb27a"/>`;
  const few = [[170, 149], [177, 153], [223, 153], [230, 149]], more = [[164, 154], [171, 158], [184, 149], [192, 146], [200, 149], [208, 146], [216, 149], [229, 158], [236, 154], [181, 159], [219, 159]];
  const freckles = answers.q015 === 'a_few' ? few : answers.q015 === 'a_lot' ? [...few, ...more] : [];
  const dimple = (x: number) => `<path d="M${x} 163q${x < CX ? -3 : 3} 4 0 8" fill="none" stroke="${LINE}" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>`;
  const dimples = answers.q014 === 'both_cheeks' ? dimple(174) + dimple(226) : answers.q014 === 'one_cheek' ? dimple(226) : answers.q014 === 'chin_only' ? `<path d="M200 178v4" stroke="${LINE}" stroke-width="2" stroke-linecap="round" opacity=".6"/>` : '';
  const ring = (x: number) => `<circle cx="${x}" cy="156" r="4.6" fill="none" stroke="#ffd767" stroke-width="2.4"/>`;
  const rings = answers.q117 === 'both' ? ring(152) + ring(248) : answers.q117 === 'one' ? ring(248) : '';
  const glasses = ['glasses', 'both'].includes(answers.q103)
    ? '<g fill="#fff" fill-opacity=".16" stroke="#2a1008" stroke-width="3.2"><rect x="165.5" y="122" width="31" height="27" rx="12"/><rect x="203.5" y="122" width="31" height="27" rx="12"/></g><path d="M196.5 132q3.5 -3 7 0M165.5 131L154 128M234.5 131L246 128" fill="none" stroke="#2a1008" stroke-width="3.2" stroke-linecap="round"/><path d="M171 131l6 -5M209 131l6 -5" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>'
    : '';
  return (
    h.back +
    // neck, then the jumper with its collar and folds
    '<ellipse cx="200" cy="207" rx="27" ry="9" fill="url(#wear)"/><ellipse cx="200" cy="208" rx="26" ry="10" fill="#000" opacity=".35"/>' +
    '<path d="M181 172h38v38q-19 12 -38 0z" fill="url(#neck)"/>' +
    '<path d="M96 300C98 246 122 222 176 208q24 14 48 0C278 222 302 246 304 300z" fill="url(#wear)"/>' +
    '<path d="M173 206q27 19 54 0l4 9q-31 21 -62 0z" fill="url(#wear)" stroke="#000" stroke-opacity=".18" stroke-width="1.4"/>' +
    '<path d="M133 300q-2 -24 6 -40M267 300q2 -24 -6 -40" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M108 262q14 -26 44 -36" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="3" stroke-linecap="round"/>' +
    // ears and head
    '<g fill="url(#skin)"><ellipse cx="154" cy="140" rx="8" ry="12"/><ellipse cx="246" cy="140" rx="8" ry="12"/></g>' +
    '<path d="M156 122C156 92 174 78 200 78s44 14 44 44c0 38 -18 66 -44 66s-44 -28 -44 -66z" fill="url(#skin)"/>' +
    '<ellipse cx="175" cy="156" rx="13" ry="10" fill="url(#blush)"/><ellipse cx="225" cy="156" rx="13" ry="10" fill="url(#blush)"/>' +
    freckles.map(([x, y]) => speck(x, y)).join('') +
    eye(181, eyeL) + eye(219, eyeR) +
    `<g fill="none" stroke="${bare ? '#6d110d' : brow}" stroke-width="3.6" stroke-linecap="round"><path d="M170 122q10 -7 21 -2M209 120q11 -5 21 2"/></g>` +
    '<path d="M195.5 151q4.5 3.5 9 0" fill="none" stroke="#a3261a" stroke-width="2.4" stroke-linecap="round"/>' +
    `<path d="M186 165q14 11 28 0" fill="none" stroke="${LINE}" stroke-width="3.2" stroke-linecap="round"/>` +
    dimples + h.front + rings + glasses
  );
}
