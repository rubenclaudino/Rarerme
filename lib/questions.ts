import data from '@/content/questions.json';
import portuguese from '@/content/pt-BR.json';
import type { Lang } from './i18n';

export type Option = { id: string; label: string; /** How the answer reads about you. */ me: string; survey?: number };
export type Question = {
  id: string;
  text: string;
  /** Why the answer may be sensitive (health, ethnicity, religion), or null. These need the player's consent. */
  personal: string | null;
  options: Option[];
  /** A published figure. `place` says who it is about: never call a one-country survey the world. */
  survey: { place: string; note: string; url: string } | null;
};

export const QUESTIONS = data as Question[];
export const PERSONAL = QUESTIONS.filter((q) => q.personal);
const byId = new Map(QUESTIONS.map((q) => [q.id, q]));
export const question = (id: string) => byId.get(id);

type Translated = { text: string; options: Record<string, { label: string; me: string }>; place?: string; note?: string };
const PT = portuguese as Record<string, Translated>;
/** The same question with its text in another language. Ids and figures never change. */
const inPortuguese = new Map(
  QUESTIONS.map((q) => {
    const t = PT[q.id];
    if (!t) return [q.id, q];
    return [
      q.id,
      {
        ...q,
        text: t.text,
        options: q.options.map((o) => ({ ...o, ...t.options[o.id] })),
        survey: q.survey && { ...q.survey, place: t.place ?? q.survey.place, note: t.note ?? q.survey.note },
      },
    ];
  }),
);
export const translate = (q: Question, lang: Lang): Question => (lang === 'pt' ? inPortuguese.get(q.id)! : q);
export const optionIndex = (q: Question, id: string) => q.options.findIndex((o) => o.id === id);
