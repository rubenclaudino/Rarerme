import type { Lang } from './i18n';
import { QUESTIONS, narrow, optionIndex, saysLittle, translate, type Question } from './questions';
import type { Answers, Results } from './types';

/** One of your answers and how common it is. */
export type Row = { q: Question; k: number; me: string; count: number; total: number; pct: number; survey: number | null };
export type View = 'players' | 'surveys';

export function summary(answers: Answers, r: Results, lang: Lang = 'en'): Row[] {
  return QUESTIONS.flatMap((source) => {
    const t = r.tallies[source.id];
    if (!answers[source.id] || !t) return [];
    const q = narrow(translate(source, lang), answers[source.id], lang);
    const k = optionIndex(q, answers[q.id]);
    const o = q.options[k];
    return [{ q, k, me: o.me, count: t.counts[k], total: t.total, pct: (100 * t.counts[k]) / t.total, survey: o.survey ?? null }];
  }).sort((a, b) => a.pct - b.pct || +saysLittle(answers[a.q.id]) - +saysLittle(answers[b.q.id]));
}

export function rarest(rows: Row[], view: View): Row[] {
  const list = view === 'surveys' ? rows.filter((r) => r.survey != null).sort((a, b) => a.survey! - b.survey!) : rows;
  return list.slice(0, 4);
}
