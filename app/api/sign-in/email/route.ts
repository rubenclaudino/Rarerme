import { TooMany, emailReady, newCode, toEmail } from '@/lib/accounts';
import { db } from '@/lib/db';
import { sendCode } from '@/lib/email';
import { body, reply } from '@/lib/http';
import { BadRequest } from '@/lib/players';

/** Answers the same whether or not the address has played before. */
export const POST = (req: Request) =>
  reply(async () => {
    if (!emailReady()) throw new BadRequest('Signing in by email is not set up');
    const { email, lang } = await body(req);
    const address = toEmail(email);
    try {
      await sendCode(address, await newCode(await db(), address), lang === 'pt' ? 'pt' : 'en');
    } catch (e) {
      if (e instanceof TooMany) return { sent: false };
      throw e;
    }
    return { sent: true };
  });
