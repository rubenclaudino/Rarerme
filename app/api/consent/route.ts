import { db } from '@/lib/db';
import { body, playerId, rememberPlayer, reply } from '@/lib/http';
import { setConsent } from '@/lib/players';

export const POST = (req: Request) =>
  reply(async () => {
    const { ok } = await body(req);
    await rememberPlayer(await setConsent(await db(), await playerId(), ok));
    return {};
  });
