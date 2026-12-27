/** question id -> option id */
export type Answers = Record<string, string>;
export type Me = { answers: Answers; personalOk: boolean | null };
/** How many players gave each answer to one question, in the question's own order. Includes you. */
export type Tally = { counts: number[]; total: number };
export type Step = { question: string; left: number };
export type Results = {
  /** Players who can be compared with you, you included. */
  players: number;
  /** You are the nth player to join. */
  number: number;
  /** Share of players you are rarer than, 1 to 99. Null when there are too few players or answers. */
  rank: number | null;
  /** The fewest of your answers that single you out, commonest first, with how many others are left after each. */
  steps: Step[];
  tallies: Record<string, Tally>;
};
