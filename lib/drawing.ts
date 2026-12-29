import drawings from '@/content/drawings.json';
import { TYPED, type Figure } from './crowd';
import { shirt } from './numbers';

export const PARTS = drawings.parts as Record<string, string>;
/** The eight heads in the crowd, the first without a hat. */
export const PEOPLE_HATS = drawings.hats;
const BODY = '<path d="M3 40V29a13 12 0 0 1 26 0v11z"/><circle cx="16" cy="10" r="8.5"/>';

export const escape = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A shirt with the number a player typed. Longer numbers get smaller figures. */
export function typedShirt(n: string): string {
  const s = shirt(n), values: Record<string, string | number> = { nT: escape(s.text), nS: s.size, nY: s.y, nC: s.fill };
  return PARTS.shirtN.replace(/\{\{ (\w+) \}\}/g, (_, k) => String(values[k]));
}

/** Tattoos take the colour of the eyes, because white ink cannot be seen on a white person. */
const drawn = (id: string, { eyeL }: Figure) => (id.startsWith('ink') ? PARTS[id].replaceAll('#ffffff', eyeL) : (PARTS[id] ?? ''));

/** One person with their drawings as plain SVG, for pictures that must stand on their own. */
export function figureSvg(figure: Figure, colour: string, typed: string): string {
  const props = figure.props.map((p) => `<g color="${p.colour}" opacity="${p.opacity}">${p.id === TYPED ? typedShirt(typed) : drawn(p.id, figure)}</g>`);
  return (
    `<g fill="${colour}" color="${colour}">${BODY}<circle cx="13" cy="10" r="1.4" fill="${figure.eyeL}"/><circle cx="19" cy="10" r="1.4" fill="${figure.eyeR}"/>` +
    `<g fill="currentColor">${props.join('')}</g></g>`
  );
}
