import { db } from '@/lib/db';
import { body, playerId, rememberPlayer, reply } from '@/lib/http';
import { saveAnswer } from '@/lib/players';

export const POST = (req: Request) =>
  reply(async () => {
    const { question, option } = await body(req);
    const { player, tally } = await saveAnswer(await db(), await playerId(), question, option);
    await rememberPlayer(player);
    return tally;
  });
