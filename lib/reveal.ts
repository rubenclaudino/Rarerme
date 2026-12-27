import { MIN_PLAYERS } from './compare';
import type { Question } from './questions';
import type { Tally } from './types';

export const commas = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
export const lower = (t: string) => t[0].toLowerCase() + t.slice(1);

export function percent(p: number): string {
  if (p < 1) return `1 in ${commas(Math.round(100 / p))}`;
  return p > 99.5 && p < 100 ? '99.9%' : `${Math.round(p)}%`;
}

/** What one answer's result is based on. Players once 100 have answered, before that a survey, or plain counts. */
export type Reveal = {
  kind: 'players' | 'survey' | 'few';
  /** For the crowd of 100, or the plain count when there are few players. */
  people: number;
  /** 0 to 100, for the sound. */
  pct: number;
  big: string;
  line: string;
  note: string;
};

export function reveal(q: Question, k: number, t: Tally): Reveal {
  const o = q.options[k];
  const count = t.counts[k];
  const pct = (100 * count) / t.total;
  const others = count - 1;
  if (t.total >= MIN_PLAYERS) {
    const like =
      others === 0 ? `${o.me}. Only you, so far.`
      : pct < 1 ? `${o.me}, like ${percent(pct)} players.`
      : pct > 99.5 ? `${o.me}, like almost everyone.`
      : `${o.me}, like ${Math.round(pct)} in every 100.`;
    return { kind: 'players', people: Math.max(1, Math.round(pct)), pct, big: percent(pct), line: like, note: `From ${commas(t.total)} players.` };
  }
  if (o.survey != null && q.survey)
    return {
      kind: 'survey',
      people: Math.max(1, Math.round(o.survey)),
      pct: o.survey,
      big: percent(o.survey),
      line: `${o.me}, like ${Math.round(o.survey)} in every 100.`,
      note: `${q.survey.note} ${t.total === 1 ? 'You are the first player to answer.' : `So far, ${count} of ${t.total} players.`}`,
    };
  return {
    kind: 'few',
    people: count,
    pct: t.total < 10 ? 50 : pct,
    big: t.total === 1 ? '1st' : `${count} of ${t.total}`,
    line:
      t.total === 1 ? `${o.me}. You are the first to answer.`
      : others === 0 ? `${o.me}. Only you, so far.`
      : others === t.total - 1 ? `${o.me}, like everyone so far.`
      : `${o.me}, like ${others} other player${others === 1 ? '' : 's'}.`,
    note: `Percentages start at ${MIN_PLAYERS} players.`,
  };
}
