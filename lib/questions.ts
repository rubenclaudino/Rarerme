import data from '@/content/questions.json';
import portuguese from '@/content/pt-BR.json';
import type { Lang } from './i18n';
import { toNumber } from './numbers';

export type Option = { id: string; label: string; /** How the answer reads about you. */ me: string; survey?: number };
export type Question = {
  id: string;
  text: string;
  /** The question's place in the bucket. Permanent, and the same for everyone. */
  number: number;
  section: string;
  /** Why the answer may be sensitive (health, ethnicity, religion), or null. These need the player's consent. */
  personal: string | null;
  options: Option[];
  /** A published figure. `place` says who it is about: never call a one-country survey the world. */
  survey: { place: string; note: string; url: string | null } | null;
  /** Set once an open question is narrowed to your answer: which of its scenes and sounds each option uses. */
  scenes?: number[];
};

export const QUESTIONS = data as Question[];
/** Players answer this many questions, see their result, and choose whether to do more. */
export const SESSION = 10;
/**
 * The order of play, the same for everyone so that players can be compared after one session. Every section is spread
 * evenly over the whole bucket, so each session mixes basic and playful questions, and the basics of a section come first.
 */
export const PLAY = (() => {
  const sections = new Map<string, Question[]>();
  for (const q of QUESTIONS) sections.set(q.section, [...(sections.get(q.section) ?? []), q]);
  const spread = [...sections.values()].flatMap((list) => list.map((q, i) => ({ q, at: (i + 0.5) / list.length })));
  return spread.sort((a, b) => a.at - b.at || a.q.number - b.q.number).map((x) => x.q);
})();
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

/** Questions where players type a number. The figure is the answer id, so equal numbers match each other. */
const OPEN: Record<string, Record<Lang, (n: string) => string>> = {
  q044: { en: (n) => `Favourite number is ${n}`, pt: (n) => `Número favorito: ${n.replace('.', ',')}` },
};
export const isOpen = (q: Question) => q.id in OPEN;

/** From before the question was open. Still counted in the total, but it says no number, so the player is asked again. */
export const UNKNOWN_NUMBER = 'another_number';

export const isAnswer = (q: Question, id: string) =>
  (id !== UNKNOWN_NUMBER && q.options.some((o) => o.id === id)) || (isOpen(q) && toNumber(id) === id);

/** An open question becomes your number against all the others. Any other question stays as it is. */
export function narrow(q: Question, id: string, lang: Lang): Question {
  if (!isOpen(q) || !id) return q;
  const rest = q.options.findIndex((o) => o.id === UNKNOWN_NUMBER), known = q.options.findIndex((o) => o.id === id);
  const mine = known >= 0 ? q.options[known] : { id, label: lang === 'pt' ? id.replace('.', ',') : id, me: OPEN[q.id][lang](id) };
  return { ...q, options: [mine, { ...q.options[rest], id: 'others' }], scenes: [known >= 0 ? known : rest, rest] };
}
/** The buttons under the number box, such as not having one. */
export const besideNumber = (q: Question) => q.options.filter((o) => o.id !== UNKNOWN_NUMBER && toNumber(o.id) == null);
/** Answers that say little about you, such as "Not sure" or "Something else". Between equally rare ones, the others go first. */
export const saysLittle = (option: string) => /^(not_sure|i_have_no_idea|other|another_.*|some(thing|where)_else|it_varies|no_fixed_time|no_preference|none_of_these|i_don_t_(care|want_to_know))$/.test(option);
export const optionIndex = (q: Question, id: string) => q.options.findIndex((o) => o.id === id);
