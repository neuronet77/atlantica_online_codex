import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

// one row per map that has spawns: category + monster/npc variety + monster level range
const BASE = `
  SELECT s.map_index, mn.name, mm.category,
    COUNT(DISTINCT CASE WHEN s.is_npc=0 THEN s.kind_id END) AS monster_count,
    COUNT(DISTINCT CASE WHEN s.is_npc=1 THEN s.kind_id END) AS npc_count,
    MIN(CASE WHEN s.is_npc=0 THEN m.level END) AS lo,
    MAX(CASE WHEN s.is_npc=0 THEN m.level END) AS hi
  FROM spawns s
  LEFT JOIN map_names mn ON mn.map_index = s.map_index
  LEFT JOIN map_meta mm ON mm.map_index = s.map_index
  LEFT JOIN monsters m ON m.kind_id = s.kind_id AND s.is_npc = 0`;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get('meta')) {
    const stats = await q<{ maps: number; with_monsters: number; with_npcs: number }>(
      `SELECT COUNT(DISTINCT map_index) maps,
         COUNT(DISTINCT CASE WHEN is_npc=0 THEN map_index END) with_monsters,
         COUNT(DISTINCT CASE WHEN is_npc=1 THEN map_index END) with_npcs FROM spawns`);
    const cats = await q<{ category: string; n: number }>(
      `SELECT mm.category, COUNT(DISTINCT s.map_index) n FROM spawns s
       JOIN map_meta mm ON mm.map_index = s.map_index GROUP BY mm.category ORDER BY n DESC`);
    return NextResponse.json({ stats: stats[0], cats });
  }
  const search = (sp.get('q') || '').trim();
  const cat = (sp.get('cat') || '').trim();

  const having: string[] = [];
  const params: Record<string, any> = {};
  if (search) { having.push('mn.name LIKE :s'); params.s = `%${search}%`; }
  if (cat) { having.push('mm.category = :c'); params.c = cat; }
  const havingClause = having.length ? 'HAVING ' + having.join(' AND ') : '';

  const SORTS: Record<string, string> = { name: 'mn.name', monster_count: 'monster_count', npc_count: 'npc_count', level: 'lo' };
  const sortCol = SORTS[(sp.get('sort') || '').trim()] || 'monster_count';
  const dir = (sp.get('dir') || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const rows = await q(`${BASE} GROUP BY s.map_index, mn.name, mm.category ${havingClause}
    ORDER BY ${sortCol} ${dir}, mn.name ASC`, params);
  return NextResponse.json({ rows, total: rows.length });
}
