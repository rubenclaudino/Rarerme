/** question id -> option id */
export type Answers = Record<string, string>;
export type Me = { answers: Answers; personalOk: boolean | null; signedIn: boolean; /** Ways to sign in that are set up. */ ways: Way[] };
export type Way = 'google' | 'email';
/** question id -> how many other players answered it. Never how they answered. */
export type Others = Record<string, number>;
/** How many players gave each answer to one question, in the question's own order. Includes you.
 * `counts` is empty while a personal question has too few answers to show them (MIN_PERSONAL). */
export type Tally = { counts: number[]; total: number };
export type Step = { question: string; left: number };
export type Results = {
  /** Everyone who has answered anything, you included. */
  players: number;
  /** Those with enough answers in common with you to be ranked against you, you included. */
  compared: number;
  /** You are the nth player to join. */
  number: number;
  /** Share of players you are rarer than, 1 to 99. Null with too few answers, or with nobody more or less rare than you. */
  rank: number | null;
  /** How many others you are rarer than, and how many are rarer than you. */
  below: number;
  above: number;
  /** The fewest of your answers that single you out, commonest first, with how many others are left after each. */
  steps: Step[];
  /** For the card you can share: up to three answers that shrink the crowd in stages. Never personal ones. */
  cardSteps: Step[];
  tallies: Record<string, Tally>;
};
