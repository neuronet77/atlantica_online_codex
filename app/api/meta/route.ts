import { NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const regions = await q<{ file_code: string; c: number }>(
    `SELECT file_code, COUNT(*) AS c FROM quests GROUP BY file_code ORDER BY file_code`
  );
  const types = await q<{ quest_type: string; c: number }>(
    `SELECT quest_type, COUNT(*) AS c FROM quests WHERE quest_type IS NOT NULL AND quest_type<>'' GROUP BY quest_type ORDER BY c DESC`
  );
  const npcs = await q<{ npc: string; c: number }>(
    `SELECT npc, COUNT(*) AS c FROM quests WHERE npc IS NOT NULL GROUP BY npc ORDER BY npc`
  );
  const stats = await q<{ total: number; minL: number; maxL: number }>(
    `SELECT COUNT(*) AS total, MIN(accept_level) AS minL, MAX(accept_level) AS maxL FROM quests`
  );
  return NextResponse.json({ regions, types, npcs, stats: stats[0] });
}
