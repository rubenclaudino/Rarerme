import { getBoard } from '@/lib/board';
import { db } from '@/lib/db';
import { playerId, reply } from '@/lib/http';

export const GET = () => reply(async () => getBoard(await db(), await playerId()));
