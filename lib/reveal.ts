import { TEXT, percent, type Lang } from './i18n';
import type { Question } from './questions';
import { MIN_PERSONAL } from './compare';
import type { Tally } from './types';

/** One answer's result, counted from every player so far, you included. */
export type Reveal = {
  /** 0 to 100, for the sound. Neutral for the very first players, or everyone would sound common. */
  pct: number;
  big: string;
  line: string;
  note: string;
};

export function reveal(q: Question, k: number, t: Tally, lang: Lang = 'en'): Reveal {
  const text = TEXT[lang], me = q.options[k].me;
  if (!t.counts.length) {
    const more = MIN_PERSONAL - t.total;
    return { pct: 50, big: String(more), line: text.untilShown(more, me), note: text.whyHidden };
  }
  const count = t.counts[k];
  const pct = (100 * count) / t.total;
  const line =
    t.total === 1 ? text.first(me)
    : count === 1 ? text.onlyYou(me)
    : count === t.total ? text.everyone(me)
    : pct < 1 ? text.likeFew(me, percent(pct, lang))
    : pct > 99.5 ? text.almostEveryone(me)
    : text.like(me, Math.round(pct));
  return { pct: t.total < 10 ? 50 : pct, big: t.total === 1 ? text.firstShort : percent(pct, lang), line, note: text.counted(count, t.total) };
}
