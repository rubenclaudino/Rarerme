import { isSignedIn, merge } from './accounts';
import type { Db } from './db';

/* The app moved from its onrender.com address to its own domain. A cookie belongs to one address, so a player who comes to
 * the old one is sent on with their player id. Nothing here happens until PUBLIC_URL is set to another address than Render's. */

const origin = (address: string | undefined) => (address ? new URL(address).origin : null);
export const newHome = () => origin(process.env.PUBLIC_URL);

/** Render's own address of the app, if the app has moved away from it. */
export function oldHome(): string | null {
  const old = origin(process.env.RENDER_EXTERNAL_URL);
  return old && newHome() && old !== newHome() ? old : null;
}

/** Whether a request came in at the old address. */
export const isOldHome = (host: string | null) => !!host && oldHome() === `https://${host}`;

/** Sends the id on by itself. A form, because the browser then says which site it comes from, and the id stays out of addresses and logs. */
export const handOver = (id: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>RarerMe</title><body style="background:#ffc42e;font:700 18px system-ui;text-align:center;padding-top:40vh">
<form method="post" action="${newHome()}/api/move/arrive"><input type="hidden" name="player" value="${id}"><button>RarerMe is now at ${new URL(newHome()!).host}</button></form>
<script>document.forms[0].submit()</script></body></html>`;

/** Who to go on as at the new address: `moved` comes from the old one, `current` may already have played at the new one. */
export async function arrive(db: Db, current: string | null, moved: string): Promise<string | null> {
  const exists = async (id: string) => (await db.query('select 1 from players where id = $1', [id])).length > 0;
  if (current === moved || !(await exists(moved))) return current;
  if (!current || !(await exists(current))) return moved;
  if (!(await isSignedIn(db, current))) {
    await merge(db, current, moved);
    return moved;
  }
  // Two accounts stay apart. The one in use at the new address wins.
  if (!(await isSignedIn(db, moved))) await merge(db, moved, current);
  return current;
}
