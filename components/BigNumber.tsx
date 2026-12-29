'use client';
import { useEffect, useState } from 'react';
import { thousands, type Lang } from '@/lib/i18n';

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts up to the first number in `text`, such as "11%" or "3 of 12". Screen readers get the final text at once. */
export function BigNumber({ text, lang, ms = 900, className = '' }: { text: string; lang: Lang; ms?: number; className?: string }) {
  const m = /^(1 (?:in|em) )?([\d,.]+)(.*)$/.exec(text);
  const [group, decimal] = lang === 'pt' ? ['.', ','] : [',', '.'];
  const value = m && !m[2].includes(decimal) ? Number(m[2].replaceAll(group, '')) : null;
  const to = value != null && value > 1 ? value : null; // nothing to count up to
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
  const shown = !m || to == null ? text : `${m[1] ?? ''}${thousands(n, lang)}${m[3]}`;
  const size = text.length <= 3 ? '' : text.length === 4 ? ' four' : text.length <= 7 ? ' mid' : ' small';
  return (
    <span className={`big${size} ${className}`}>
      <span aria-hidden="true">{shown}</span>
      <span className="sr">{text}</span>
    </span>
  );
}
