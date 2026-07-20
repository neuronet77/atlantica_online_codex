import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get('meta')) {
    const stats = await q<{ total: number; quest: number; shop: number }>(`SELECT COUNT(*) total, SUM(is_quest) quest, SUM(is_shop) shop FROM npcs`);
    return NextResponse.json({ stats: stats[0] });
  }
  const search = (sp.get('q') || '').trim();
  const fn = (sp.get('fn') || '').trim();       // 'quest' | 'shop'
  const limit = Math.min(300, Math.max(1, parseInt(sp.get('limit') || '150', 10) || 150));

  const where: string[] = [];
  const params: Record<string, any> = {};
  if (search) { where.push('name LIKE :s'); params.s = `%${search}%`; }
  if (fn === 'quest') where.push('is_quest = 1');
  if (fn === 'shop') where.push('is_shop = 1');
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const SORTS: Record<string, string> = { name: 'name', quest_count: 'quest_count', is_shop: 'is_shop' };
  const sortCol = SORTS[(sp.get('sort') || '').trim()] || 'name';
  const dir = (sp.get('dir') || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

  const rows = await q(`SELECT npc_char, kind_id, name, is_quest, is_shop,
      (SELECT COUNT(*) FROM quests WHERE quests.npc = npcs.name) AS quest_count
    FROM npcs ${w} ORDER BY ${sortCol} ${dir}, name ASC LIMIT ${limit}`, params);
  const total = (await q<{ c: number }>(`SELECT COUNT(*) c FROM npcs ${w}`, params))[0]?.c ?? 0;
  return NextResponse.json({ rows, total });
}
