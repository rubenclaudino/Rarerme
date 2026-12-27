import { db } from '@/lib/db';
import { playerId, reply } from '@/lib/http';
import { getResults } from '@/lib/players';

export const GET = () => reply(async () => getResults(await db(), await playerId()));
