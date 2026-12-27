'use client';
import { useEffect, useState } from 'react';

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts up to the first number in `text`, such as "11%" or "3 of 12". Screen readers get the final text at once. */
export function BigNumber({ text, ms = 900, className = '' }: { text: string; ms?: number; className?: string }) {
  const m = /^(1 in )?([\d,.]+)(.*)$/.exec(text);
  const to = m && !m[2].includes('.') ? Number(m[2].replace(/,/g, '')) : null;
  const [n, setN] = useState(0);
  useEffect(() => {
    if (to == null) return;
    if (calm()) return setN(to);
    const from = performance.now();
    let frame = 0;
    const tick = () => {
      const k = Math.min(1, (performance.now() - from) / ms);
      setN(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [to, ms]);
  const shown = !m || to == null ? text : `${m[1] ?? ''}${n.toLocaleString('en')}${m[3]}`;
  const size = text.length <= 4 ? '' : text.length <= 7 ? ' mid' : ' small';
  return (
    <span className={`big${size} ${className}`}>
      <span aria-hidden="true">{shown}</span>
      <span className="sr">{text}</span>
    </span>
  );
}
