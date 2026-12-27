import { db } from '@/lib/db';
import { body, forgetPlayer, playerId, reply } from '@/lib/http';
import { forget, getMe } from '@/lib/players';
import type { Me } from '@/lib/types';

export const GET = () =>
  reply(async (): Promise<Me> => (await getMe(await db(), await playerId())) ?? { answers: {}, personalOk: null });

/** keep: true hands the device to someone else and leaves the answers counted. Otherwise they are deleted. */
export const DELETE = (req: Request) =>
  reply(async () => {
    const { keep } = await body(req);
    if (keep !== true) await forget(await db(), await playerId());
    await forgetPlayer();
    return {};
  });
