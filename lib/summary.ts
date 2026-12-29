import type { Lang } from './i18n';
import { PLAY, QUESTIONS, narrow, optionIndex, saysLittle, translate, type Question } from './questions';
import type { Answers, Results } from './types';

/** One of your answers and how common it is. */
export type Row = { q: Question; k: number; me: string; count: number; total: number; pct: number; survey: number | null };
export type View = 'players' | 'surveys';

export function summary(answers: Answers, r: Results, lang: Lang = 'en'): Row[] {
  return QUESTIONS.flatMap((source) => {
    const t = r.tallies[source.id];
    if (!answers[source.id] || !t?.counts.length) return [];
    const q = narrow(translate(source, lang), answers[source.id], lang);
    const k = optionIndex(q, answers[q.id]);
    const o = q.options[k];
    return [{ q, k, me: o.me, count: t.counts[k], total: t.total, pct: (100 * t.counts[k]) / t.total, survey: o.survey ?? null }];
  }).sort((a, b) => a.pct - b.pct || +saysLittle(answers[a.q.id]) - +saysLittle(answers[b.q.id]));
}

/**
 * The answer that leads the result: your rarest one, never a personal one unless there is nothing else. With few players
 * many are equally rare. Then the one furthest in the order of play leads, so that every session brings a new result.
 */
export function headline(rows: Row[]): Row | null {
  const open = rows.filter((r) => !r.q.personal), [first] = open.length ? open : rows;
  if (!first) return null;
  const vague = (r: Row) => saysLittle(r.q.options[r.k].id), place = (r: Row) => PLAY.findIndex((q) => q.id === r.q.id);
  const equal = (open.length ? open : rows).filter((r) => r.pct === first.pct && vague(r) === vague(first));
  return equal.reduce((a, b) => (place(b) > place(a) ? b : a));
}

export function rarest(rows: Row[], view: View): Row[] {
  const list = view === 'surveys' ? rows.filter((r) => r.survey != null).sort((a, b) => a.survey! - b.survey!) : rows;
  return list.slice(0, 4);
}
