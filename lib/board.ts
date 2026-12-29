import { MIN_BOARD, MIN_PERSONAL } from './compare';
import type { Db } from './db';
import { PERSONAL } from './questions';
import type { Board } from './types';

/** The places whose rareness the screen shows: the first few players one by one, then where the top 10 and top 100 start. */
const MARKS = [1, 2, 3, 4, 10, 100];

/**
 * How rare every player is, over all their answers. An answer that 10% of players give is 90% rare. A player's figure
 * adds up all their answers and divides by how many there are, so answering more does not by itself make anyone rarer.
 * A place needs MIN_BOARD answers. Personal questions count once MIN_PERSONAL players have answered them.
 * This reads every answer: at tens of thousands of players, cache it.
 */
export async function getBoard(db: Db, id: string | null): Promise<Board> {
  const [r] = await db.query(
    `with counted as (
       select question_id, option_id, count(*)::float8 as n, sum(count(*)) over (partition by question_id)::float8 as total
       from answers group by 1, 2
     ), rareness as (
       select question_id, option_id, 100 * (1 - n / total) as rare
       from counted where total >= $2 or not question_id = any($1)
     ), scored as (
       -- Rounded, so that adding up in another order does not break a tie.
       select a.player_id, count(*)::int as answers, round(avg(r.rare)::numeric, 6) as rare
       from answers a left join rareness r using (question_id, option_id)
       group by 1 having count(*) >= $3 and count(r.rare) > 0
     ), placed as (
       select *, rank() over (order by rare desc)::int as place, row_number() over (order by rare desc)::int as nth from scored
     )
     select (select count(*)::int from placed) as players,
            (select json_object_agg(nth, rare) from placed where nth = any($4)) as marks,
            (select json_build_object('place', y.place, 'rare', y.rare, 'answers', y.answers,
                                      'same', (select count(*) from placed p where p.rare = y.rare) - 1)
             from placed y where y.player_id = $5) as you,
            (select count(*)::int from answers where player_id = $5) as answers`,
    [PERSONAL.map((q) => q.id), MIN_PERSONAL, MIN_BOARD, MARKS, id],
  );
  const parse = <T>(v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v) as T;
  return {
    players: r.players as number,
    marks: parse<Board['marks'] | null>(r.marks) ?? {},
    you: parse<Board['you']>(r.you),
    need: Math.max(0, MIN_BOARD - (r.answers as number)),
  };
}
