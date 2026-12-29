import { randomUUID } from 'node:crypto';
import { getBoard } from './board';
import type { Db } from './db';
import { MIN_ANSWERS, MIN_PERSONAL, MIN_PLAYERS, MIN_SHARED, shrink, singleOut, type Group } from './compare';
import { PERSONAL, QUESTIONS, isAnswer, isOpen, narrow, optionIndex, question, saysLittle } from './questions';
import type { Answers, Me, Others, Results, Tally } from './types';

/** Something the player's request got wrong, as opposed to a failure on our side. */
export class BadRequest extends Error {}

export async function getMe(db: Db, id: string | null): Promise<Pick<Me, 'answers' | 'personalOk'> | null> {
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
export async function ensurePlayer(db: Db, id: string | null): Promise<string> {
  if (id && (await db.query('select 1 from players where id = $1', [id])).length) return id;
  const fresh = randomUUID();
  await db.query('insert into players (id) values ($1)', [fresh]);
  return fresh;
}

/** Counts for each question, held back while a personal one has few answers. An open one is counted as your answer against all the others. */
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
    const total = counts.reduce((a, b) => a + b, 0);
    out[id] = { counts: q.personal && total < MIN_PERSONAL ? [] : counts, total };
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
     on conflict (player_id, question_id) do update set option_id = excluded.option_id, answered_at = excluded.answered_at`,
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
 * How you compare. You and another player are compared only on the questions that you both answered, so nobody counts
 * as different, rarer or more typical because of a question they have not reached.
 * Each answer is as rare as the share of players who did not give it, and a player is as rare as their answers on average,
 * as on the leaderboard. Once you have a place there among enough players, your rank is that place, so the two agree.
 * This reads every player's answers: at tens of thousands of players, cache the scores.
 */
export async function getResults(db: Db, id: string | null): Promise<Results | null> {
  const me = await getMe(db, id);
  if (!me) return null;
  const answered = QUESTIONS.filter((q) => me.answers[q.id]);
  if (!answered.length) return null;
  const all = await tallies(db, answered.map((q) => q.id), me.answers);
  // Answers that are held back must not show through in the rank either.
  const mine = answered.filter((q) => all[q.id].counts.length), ids = mine.map((q) => q.id);

  const rows = await db.query(
    `with mine as (
       select * from unnest($1::text[], $2::text[]) with ordinality as m (question_id, option_id, i)
     ), shares as (
       select question_id, option_id, count(*)::float8 / sum(count(*)) over (partition by question_id)::float8 as share
       from answers where question_id = any($1) group by 1, 2
     ), scored as (
       select a.player_id,
              count(*) < $4 as thin,
              avg(1 - s.share) as score,
              avg(1 - own.share) as mine,
              array_agg((m.i - 1)::int order by m.i) filter (where a.option_id = m.option_id) as same_as_you,
              array_agg((m.i - 1)::int order by m.i) filter (where a.option_id <> m.option_id) as unlike_you
       from answers a join mine m using (question_id) join shares s on s.question_id = a.question_id and s.option_id = a.option_id
            join shares own on own.question_id = m.question_id and own.option_id = m.option_id
       where a.player_id <> $3
       group by 1
     )
     select same_as_you, unlike_you, thin, count(*)::int as n,
            count(*) filter (where score < mine - 1e-9)::int as below,
            count(*) filter (where abs(score - mine) <= 1e-9)::int as same
     from scored group by 1, 2, 3`,
    [ids, ids.map((q) => me.answers[q]), id, Math.min(MIN_SHARED, ids.length)],
  );
  const sum = (k: string) => rows.reduce((n, r) => n + (r.thin ? 0 : (r[k] as number)), 0);
  const others = sum('n');
  const below = sum('below'), above = others - below - sum('same');
  const ranked = below + above > 0 && answered.length >= MIN_ANSWERS;
  const groups: Group[] = rows.map((r) => ({
    same: new Set(r.same_as_you as number[] | null), other: new Set(r.unlike_you as number[] | null), players: r.n as number, thin: r.thin as boolean,
  }));
  const shares = mine.map((q) => all[q.id].counts[optionIndex(narrow(q, me.answers[q.id], 'en'), me.answers[q.id])]);
  // Everyone who has answered anything, so that no other count can be larger.
  const [{ n: players, number }] = await db.query(
    `select count(*)::int as n, (count(*) filter (where p.joined <= y.joined))::int as number
     from players p join players y on y.id = $1 where exists (select 1 from answers a where a.player_id = p.id)`,
    [id],
  );
  const unmet = (players as number) - 1 - rows.reduce((n, r) => n + (r.n as number), 0);
  if (unmet > 0) groups.push({ same: new Set(), other: new Set(), players: unmet, thin: true });
  const open = mine.map((q) => !q.personal), steps = singleOut(groups, ids, shares, open);
  const board = await getBoard(db, id);
  const on = board.you && board.players >= MIN_PLAYERS ? { ...board.you, others: board.players - 1 } : null;
  const share = (rarer: number, same: number, of: number) => Math.max(1, Math.min(99, Math.floor((100 * (rarer + same / 2)) / of)));
  return {
    players: players as number,
    compared: others + 1,
    number: number as number,
    rank: on ? share(on.others - on.same - on.place + 1, on.same, on.others) : ranked ? share(below, sum('same'), others) : null,
    board: on && on.others,
    below,
    above,
    steps,
    cardSteps: shrink(groups, ids, open, mine.map((q) => saysLittle(me.answers[q.id])), steps),
    tallies: all,
  };
}
