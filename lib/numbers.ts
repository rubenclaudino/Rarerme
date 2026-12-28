import type { SoundEvent } from './sound';

/* Favourite number, from design/kit/numbers.js: every number has its own shirt and its own sound. */
const LIMIT = 999999, DECIMALS = 4;

/** What was typed as one spelling per number, so 7, 07 and 7.0 are the same answer. Null if it is not a number we
 * take: six digits at most, so that nobody stores a phone number. `comma`: a comma marks decimals, as in Portuguese. */
export function toNumber(typed: string, comma = false): string | null {
  let s = typed.trim().replace(/[\s\u00a0]/g, '').replace(/\u2212/g, '-');
  const [thousands, decimal] = comma ? ['.', ','] : [',', '.'];
  if (new RegExp(`^[+-]?\\d{1,3}(\\${thousands}\\d{3})+(\\${decimal}\\d+)?$`).test(s)) s = s.split(thousands).join('');
  else if (!s.includes(decimal) && s.split(thousands).length === 2) s = s.replace(thousands, decimal);
  s = s.replace(decimal, '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = +(+s).toFixed(DECIMALS);
  return Math.abs(n) > LIMIT ? null : String(n === 0 ? 0 : n);
}

const COLOURS = ['#ffffff', '#8fd0f5', '#ff8fa3', '#ffc42e', '#fff6dc'];
const OWN: Record<string, string> = { 3: '#ffffff', 4: '#8fd0f5', 5: '#ff8fa3', 7: '#ffc42e', 8: '#fff6dc', 9: '#ffffff', 13: '#8fd0f5' };

/** The shirt for a number as shown to the player: one digit is large, and longer numbers shrink to fit the chest. */
export function shirt(shown: string) {
  const wide = [...shown].reduce((sum, c) => sum + (/[.,]/.test(c) ? 0.3 : c === '-' ? 0.45 : 0.62), 0);
  const size = +Math.min(shown.length > 1 ? 14 : 17, 20.5 / wide).toFixed(2);
  const n = shown.replace(',', '.');
  return { text: shown.replace('-', '\u2212'), size, y: +(32 + size * 0.35).toFixed(2), fill: OWN[n] ?? COLOURS[Math.floor(Math.abs(+n)) % 5] ?? COLOURS[0] };
}

const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 24];
const TAP_LEVELS = [2.4, 1.6, 1.46, 1.23, 1.09, 1.02, 0.95, 1.04, 1.07, 1, 0.95, 0.9, 0.87];

/** Up to 13 you hear that many taps. Any other number plays its digits as a tune. `level` is the volume correction. */
export function numberSound(id: string): { len: number; level: number; ev: SoundEvent[] } {
  const n = +id;
  const mar = (note: number, at: number, g: number, p: number): SoundEvent => ['mar', note, +at.toFixed(3), g, { w: 0.28, p: +p.toFixed(2) }];
  const hit = (name: string, at: number, g: number, o = {}): SoundEvent => [name, null, +at.toFixed(3), g, { w: 0.18, ...o }];
  if (Number.isInteger(n) && n > 0 && n < 14) {
    const gap = n > 9 ? 0.09 : n > 6 ? 0.12 : 0.17, known = [3, 4, 5, 7, 8, 9, 13].indexOf(n), low = 58 + ((known < 0 ? n : known) % 3) * 2;
    const ev = Array.from({ length: n }, (_, i) => [mar(low + SCALE[i], 0.08 + i * gap, 0.23, -0.5 + i / n), hit('tockHi', 0.08 + i * gap, 0.2, { r: 1 + i * 0.02 })]);
    return { len: +(0.5 + n * gap).toFixed(2), level: TAP_LEVELS[n - 1], ev: ev.flat() };
  }
  const chars = [...id], gap = Math.min(0.17, 1.2 / chars.length);
  const ev = chars.flatMap((c, i) => {
    const at = 0.08 + i * gap, p = -0.5 + (chars.length > 1 ? i / (chars.length - 1) : 0.5);
    if (c === '-') return [hit('whoosh', at, 0.2, { d: 0.2 })];
    if (c === '.') return [hit('popS', at, 0.34)];
    return [mar(c === '0' ? 48 : 58 + SCALE[+c], at, 0.25, p), hit('tockHi', at, 0.18, { r: c === '0' ? 0.8 : 1 + +c * 0.03 })];
  });
  return { len: +(0.08 + chars.length * gap + 0.35).toFixed(2), level: [1.8, 1.5][chars.length - 1] ?? (chars.length < 7 ? 1.35 : 1), ev };
}
