import { playerId, rememberPlayer } from '@/lib/http';
import { handOver, isOldHome, newHome } from '@/lib/move';

/** What a player with a cookie gets at the old address: a page that takes them to the new one. */
export async function GET(req: Request) {
  if (!isOldHome(req.headers.get('host'))) return new Response(null, { status: 404 });
  const id = await playerId();
  if (!id) return Response.redirect(newHome()!);
  // Kept a little longer in case the move is interrupted, then gone, so that an old link can't bring back someone who left.
  await rememberPlayer(id, 600);
  return new Response(handOver(id), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
