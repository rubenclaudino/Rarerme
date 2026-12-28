import { randomUUID } from 'node:crypto';
import type { Db } from './db';
import { MIN_ANSWERS, shrink, singleOut } from './compare';
import { PERSONAL, QUESTIONS, isAnswer, isOpen, narrow, optionIndex, question, saysLittle, type Question } from './questions';
import type { Answers, Me, Others, Results, Tally } from './types';

/** Something the player's request got wrong, as opposed to a failure on our side. */
export class BadRequest extends Error {}

export async function getMe(db: Db, id: string | null): Promise<Me | null> {
  if (!id) return null;
  const [player] = await db.query('select personal_ok from players where id = $1', [id]);
  if (!player) return null;
  const rows = await db.query('select question_id, option_id from answers where player_id = $1', [id]);
  const answers: Answers = {};
  for (const r of rows) {
    const q = question(r.question_id as string);
    // A retired question or answer stays in the database but is no longer shown.
    if (q && isAnswer(q, r.option_id as string)) answers[q.id] = r.option_id as string;
  }
  return { answers, personalOk: player.personal_ok as boolean | null };
}

/** How many other players answered each question, to draw the crowd before you answer. It says nothing about their answers. */
export async function countOthers(db: Db, id: string | null): Promise<Others> {
  const rows = await db.query(
    'select question_id, count(*)::int as n from answers where player_id is distinct from $1::uuid group by 1',
    [id],
  );
  return Object.fromEntries(rows.map((r) => [r.question_id, r.n as number]));
}

/** The player's own id if it is still in the database, or a new player's. */
async function ensurePlayer(db: Db, id: string | null): Promise<string> {
  if (id && (await db.query('select 1 from players where id = $1', [id])).length) return id;
  const fresh = randomUUID();
  await db.query('insert into players (id) values ($1)', [fresh]);
  return fresh;
}

/** Counts for each question. An open one is counted as your answer against all the others. */
export async function tallies(db: Db, ids: string[], mine: Answers): Promise<Record<string, Tally>> {
  const rows = await db.query(
    'select question_id, option_id, count(*)::int as n from answers where question_id = any($1) group by 1, 2',
    [ids],
  );
  const out: Record<string, Tally> = {};
  for (const id of ids) {
    const q = question(id)!, own = rows.filter((r) => r.question_id === id);
    const count = (option: string) => (own.find((r) => r.option_id === option)?.n as number) ?? 0;
    const counts = isOpen(q)
      ? [count(mine[id]), own.reduce((n, r) => n + (r.n as number), 0) - count(mine[id])]
      : q.options.map((o) => count(o.id));
    out[id] = { counts, total: counts.reduce((a, b) => a + b, 0) };
  }
  return out;
}

export async function saveAnswer(db: Db, id: string | null, questionId: unknown, optionId: unknown) {
  const q = typeof questionId === 'string' ? question(questionId) : undefined;
  if (!q || typeof optionId !== 'string' || !isAnswer(q, optionId)) throw new BadRequest('Unknown answer');
  if (q.personal && (await getMe(db, id))?.personalOk !== true) throw new BadRequest('This answer needs consent first');
  const player = await ensurePlayer(db, id);
  await db.query(
    `insert into answers (player_id, question_id, option_id) values ($1, $2, $3)
     on conflict (player_id, question_id) do update set option_id = excluded.option_id, answered_at = now()`,
    [player, q.id, optionId],
  );
  return { player, tally: (await tallies(db, [q.id], { [q.id]: optionId }))[q.id] };
}

/** Declining also removes personal answers that were stored earlier. */
export async function setConsent(db: Db, id: string | null, ok: unknown): Promise<string> {
  if (typeof ok !== 'boolean') throw new BadRequest('Consent must be true or false');
  const player = await ensurePlayer(db, id);
  await db.query('update players set personal_ok = $2 where id = $1', [player, ok]);
  if (!ok)
    await db.query('delete from answers where player_id = $1 and question_id = any($2)', [
      player,
      PERSONAL.map((q) => q.id),
    ]);
  return player;
}

export async function forget(db: Db, id: string | null) {
  if (id) await db.query('delete from players where id = $1', [id]);
}

/**
 * The questions you can be compared on: those that nearly all comparable players answered too. Otherwise someone who
 * was never asked a newer question would look different from you. At least ten stay, those with the most answers.
 */
async function shared(db: Db, id: string, answered: Question[]): Promise<Question[]> {
  const ids = answered.map((q) => q.id);
  const rows = await db.query(
    `with others as (
       select player_id from answers where question_id = any($1) and player_id <> $2 group by 1 having count(*) >= $3
     )
     select question_id, count(*)::int as n, (select count(*)::int from others) as players
     from answers join others using (player_id) where question_id = any($1) group by 1`,
    [ids, id, Math.min(MIN_ANSWERS, ids.length)],
  );
  const by = new Map(rows.map((r) => [r.question_id, r.n as number])), count = (q: Question) => by.get(q.id) ?? 0;
  const tenth = answered.map(count).sort((a, b) => b - a)[Math.min(MIN_ANSWERS, ids.length) - 1];
  const enough = Math.min(tenth, 0.8 * ((rows[0]?.players as number) ?? 0));
  return answered.filter((q) => count(q) >= enough);
}

/**
 * How you compare. Only questions you answered count, and only players who answered enough of them.
 * Each answer scores log2(1/share), so one very rare answer counts for more than several slightly
 * unusual ones. This reads every player's answers: at tens of thousands of players, cache the scores.
 */
export async function getResults(db: Db, id: string | null): Promise<Results | null> {
  const me = await getMe(db, id);
  if (!me) return null;
  const answered = QUESTIONS.filter((q) => me.answers[q.id]);
  if (!answered.length) return null;
  const all = await tallies(db, answered.map((q) => q.id), me.answers);
  const mine = await shared(db, id!, answered);
  const ids = mine.map((q) => q.id);
  const needed = Math.min(MIN_ANSWERS, ids.length);

  const rows = await db.query(
    `with mine as (
       select * from unnest($1::text[], $2::text[]) with ordinality as m (question_id, option_id, i)
     ), shares as (
       select question_id, option_id, count(*)::float8 / sum(count(*)) over (partition by question_id)::float8 as share
       from answers where question_id = any($1) group by 1, 2
     ), scored as (
       select a.player_id,
              avg(-ln(s.share)) as score,
              array_agg((m.i - 1)::int order by m.i) filter (where a.option_id = m.option_id) as same_as_you
       from answers a join mine m using (question_id) join shares s on s.question_id = a.question_id and s.option_id = a.option_id
       group by 1 having count(*) >= $4
     ), you as (select score as mine from scored where player_id = $3)
     select same_as_you, count(*)::int as n,
            count(*) filter (where score < mine - 1e-9)::int as below,
            count(*) filter (where abs(score - mine) <= 1e-9)::int as same
     from scored, you where player_id <> $3 group by 1`,
    [ids, ids.map((q) => me.answers[q]), id, needed],
  );
  const sum = (k: string) => rows.reduce((n, r) => n + (r[k] as number), 0);
  const others = sum('n');
  const below = sum('below'), above = others - below - sum('same');
  const ranked = below + above > 0 && ids.length >= MIN_ANSWERS;
  const groups = rows.map((r) => ({ same: new Set(r.same_as_you as number[] | null), players: r.n as number }));
  const shares = mine.map((q) => all[q.id].counts[optionIndex(narrow(q, me.answers[q.id], 'en'), me.answers[q.id])]);
  const [{ n: number }] = await db.query(
    'select count(*)::int as n from players p join players y on y.id = $1 where (p.created_at, p.id) <= (y.created_at, y.id)',
    [id],
  );
  return {
    players: others + 1,
    number: number as number,
    rank: ranked ? Math.max(1, Math.min(99, Math.floor((100 * (below + sum('same') / 2)) / others))) : null,
    below,
    above,
    steps: singleOut(groups, ids, shares),
    cardSteps: shrink(groups, ids, mine.map((q) => !q.personal), mine.map((q) => saysLittle(me.answers[q.id]))),
    tallies: all,
  };
}
