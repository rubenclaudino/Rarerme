import { db } from '@/lib/db';
import { playerId, reply } from '@/lib/http';
import { countOthers } from '@/lib/players';

export const GET = () => reply(async () => countOthers(await db(), await playerId()));
