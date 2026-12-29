'use client';
import { memo, useEffect, useRef, useState } from 'react';
import drawings from '@/content/drawings.json';
import { TYPED, type Figure, type Person, type Prop } from '@/lib/crowd';
import { PARTS, typedShirt } from '@/lib/drawing';

const OVER = drawings.over as Record<string, string>;
const SPRITE =
  '<g id="bod"><path d="M3 40V29a13 12 0 0 1 26 0v11z"/><circle cx="16" cy="10" r="8.5"/></g>' +
  drawings.hats.map((h, i) => `<g id="hat${i}">${h}</g>`).join('') +
  Object.entries(PARTS).filter(([id]) => id !== 'shirtN').map(([id, svg]) => `<g id="${id}">${svg}</g>`).join('') +
  Object.entries(OVER).map(([id, svg]) => `<g id="over-${id}">${svg}</g>`).join('');

/** Every drawing, defined once and reused by each person. The content is our own, from content/drawings.json. */
export const Sprite = memo(function Sprite({ typed }: { typed: string }) {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs dangerouslySetInnerHTML={{ __html: `${SPRITE}<g id="${TYPED}">${typedShirt(typed)}</g>` }} />
    </svg>
  );
});

const Props = ({ list }: { list: Prop[] }) =>
  list.map((p, i) => (
    <g key={i} className={p.move} style={{ animationDelay: `${p.delay}ms`, opacity: p.opacity, color: p.colour }}>
      <use href={`#${p.id}`} />
    </g>
  ));

const Body = ({ hat, eyeL, eyeR }: { hat: number; eyeL: string; eyeR: string }) => (
  <>
    <use href="#bod" />
    {hat > 0 && <use href={`#hat${hat}`} />}
    <circle cx="13" cy="10" r="1.4" fill={eyeL} />
    <circle cx="19" cy="10" r="1.4" fill={eyeR} />
  </>
);

/** The crowd of 100. Changing `scene` restarts the movements while people keep their place and colour.
 * `standing`: they fill the width, and only the whole lines that fit are seen, around you, with their feet on what is below. */
export function Crowd({ people, scene, loop, over, standing = false }: { people: Person[]; scene: string; loop: boolean; standing?: boolean; over?: [name: string, move: string] }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = box.current!;
    const fit = () => setSize({ w: el.clientWidth / 342, h: el.clientHeight });
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const scale = size && (standing ? size.w : Math.min(size.w, size.h / 400));
  // A line is 40 high, and the tallest hat reaches 5 above it.
  const lines = standing && size ? Math.max(0, Math.min(10, Math.floor((size.h / size.w - 5) / 40))) : 10;
  const first = Math.max(0, Math.min(10 - lines, 4 - Math.floor(lines / 2)));
  const seen = (p: Person) => p.y >= first * 40 && p.y < (first + lines) * 40;
  return (
    <div className="crowd" ref={box} aria-hidden="true">
      <div className={loop ? 'hundred loop' : 'hundred'} style={{ transform: `translateX(-50%) scale(${scale ?? 1})`, visibility: scale ? undefined : 'hidden' }}>
        {people.map((p, i) => (
          <div key={i} className="p" style={{ zIndex: p.z, color: p.colour, opacity: seen(p) ? p.opacity : 0, transform: `translate(${p.x}px, ${p.y + (10 - lines - first) * 40}px) scale(${p.scale})` }}>
            <div className="z foot" style={{ transform: `scale(${p.size})` }}>
              <div key={scene} className={`${p.move} foot`} style={{ animationDelay: `${p.delay}ms` }}>
                <svg viewBox="0 0 32 40" width="33" height="41" fill="currentColor">
                  <Body hat={p.hat} eyeL={p.eyeL} eyeR={p.eyeR} />
                  <Props list={p.props} />
                </svg>
              </div>
            </div>
          </div>
        ))}
        {over && (
          <svg key={scene} className="over" viewBox="0 0 342 400" width="342" height="400">
            <g className={over[1]}><use href={`#over-${over[0]}`} /></g>
          </svg>
        )}
      </div>
    </div>
  );
}

const Sun = () => (
  <svg className="sunup" width="150" height="150" viewBox="-75 -75 150 150" style={{ position: 'absolute', left: -28, top: -34 }}>
    <circle r="44" fill="#fff" />
    <path d="M0 -54V-70M0 54V70M-54 0H-70M54 0H70M-38 -38L-50 -50M38 -38L50 -50M-38 38L-50 50M38 38L50 50" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
  </svg>
);
const Ruler = () => (
  <svg width="18" height="136" viewBox="0 0 20 150" style={{ position: 'absolute', left: -24, bottom: 0 }}>
    <path d="M18 0V150M18 1H4M18 26H10M18 51H4M18 76H10M18 101H4M18 126H10M18 149H4" fill="none" stroke="#3b1604" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

/** You, large, next to the number. */
export function Hero({ figure, sun, ruler }: { figure: Figure; sun: boolean; ruler: boolean }) {
  const size = figure.size > 1 ? 1 + (figure.size - 1) * 0.6 : figure.size;
  return (
    <div className="corner" aria-hidden="true">
      {sun && <Sun />}
      {ruler && <Ruler />}
      <div className="hero">
        <div className={`${figure.move} foot`} style={{ animationDelay: '250ms' }}>
          <svg viewBox="0 0 32 40" width="94" height="118" fill="currentColor" className="foot" style={{ transform: `scale(${size})` }}>
            <Body hat={0} eyeL={figure.eyeL} eyeR={figure.eyeR} />
            <Props list={figure.props} />
          </svg>
        </div>
      </div>
    </div>
  );
}
