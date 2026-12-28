import drawings from '@/content/drawings.json';
import { TYPED, type Figure } from './crowd';

export const PARTS = drawings.parts as Record<string, string>;
const BODY = '<path d="M3 40V29a13 12 0 0 1 26 0v11z"/><circle cx="16" cy="10" r="8.5"/>';

export const escape = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A shirt with the number a player typed. Longer numbers get smaller figures. */
export const typedShirt = (n: string) =>
  PARTS.nuQ.replace(/font-size="[^"]*"/, `font-size="${Math.min(17, 26 / Math.max(1, n.length * 0.62)).toFixed(1)}"`).replace(/>\?</, `>${escape(n)}<`);

/** One person with their drawings as plain SVG, for pictures that must stand on their own. */
export function figureSvg(figure: Figure, colour: string, typed: string): string {
  const props = figure.props.map((p) => `<g color="${p.colour}" opacity="${p.opacity}">${p.id === TYPED ? typedShirt(typed) : (PARTS[p.id] ?? '')}</g>`);
  return (
    `<g fill="${colour}" color="${colour}">${BODY}<circle cx="13" cy="10" r="1.4" fill="${figure.eyeL}"/><circle cx="19" cy="10" r="1.4" fill="${figure.eyeR}"/>` +
    `<g fill="currentColor">${props.join('')}</g></g>`
  );
}
