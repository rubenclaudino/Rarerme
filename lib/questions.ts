import data from '@/content/questions.json';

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
export const optionIndex = (q: Question, id: string) => q.options.findIndex((o) => o.id === id);
