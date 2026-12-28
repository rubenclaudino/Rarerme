import { emailKey, emailReady, signIn, toEmail, useCode } from '@/lib/accounts';
import { db } from '@/lib/db';
import { body, playerId, rememberPlayer, reply } from '@/lib/http';
import { BadRequest } from '@/lib/players';

export const POST = (req: Request) =>
  reply(async () => {
    if (!emailReady()) throw new BadRequest('Signing in by email is not set up');
    const { email, code } = await body(req);
    const address = toEmail(email), store = await db();
    if (!(await useCode(store, address, code))) return { ok: false };
    await rememberPlayer(await signIn(store, await playerId(), [emailKey(address)]));
    return { ok: true };
  });
