import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const search = (sp.get('q') || '').trim();
  const region = (sp.get('region') || '').trim();
  const levelMin = parseInt(sp.get('levelMin') || '', 10);
  const levelMax = parseInt(sp.get('levelMax') || '', 10);
  const chainsOnly = sp.get('chains') === '1';
  const limit = Math.min(200, Math.max(1, parseInt(sp.get('limit') || '60', 10) || 60));
  const offset = Math.max(0, parseInt(sp.get('offset') || '0', 10) || 0);

  const where: string[] = [];
  const params: Record<string, any> = {};
  if (search) {
    where.push('(q.title LIKE :s OR q.category LIKE :s OR q.file_code LIKE :s' +
      (/^\d+$/.test(search) ? ' OR q.quest_unique = :qid' : '') + ')');
    params.s = `%${search}%`;
    if (/^\d+$/.test(search)) params.qid = parseInt(search, 10);
  }
  const npc = (sp.get('npc') || '').trim();
  const type = (sp.get('type') || '').trim();
  if (region) { where.push('q.file_code = :region'); params.region = region; }
  if (npc) { where.push('q.npc = :npc'); params.npc = npc; }
  if (type) { where.push('q.quest_type = :type'); params.type = type; }
  if (!Number.isNaN(levelMin)) { where.push('q.accept_level >= :lmin'); params.lmin = levelMin; }
  if (!Number.isNaN(levelMax)) { where.push('q.accept_level <= :lmax'); params.lmax = levelMax; }
  if (chainsOnly) where.push('(q.prev_quest > 0 OR q.quest_unique IN (SELECT prev_quest FROM quests WHERE prev_quest > 0))');
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const SORTS: Record<string, string> = { accept_level: 'q.accept_level', title: 'q.title', quest_type: 'q.quest_type', npc: 'q.npc', file_code: 'q.file_code' };
  const sortCol = SORTS[(sp.get('sort') || '').trim()] || 'q.accept_level';
  const dir = (sp.get('dir') || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

  const rows = await q(
    `SELECT q.quest_unique, q.file_code, q.title, q.category, q.accept_level, q.prev_quest, q.npc, q.quest_type,
            (SELECT COUNT(*) FROM quests c WHERE c.prev_quest = q.quest_unique) AS next_count
     FROM quests q ${w}
     ORDER BY ${sortCol} ${dir}, q.quest_unique
     LIMIT ${limit} OFFSET ${offset}`,
    params
  );
  const totalRow = await q<{ c: number }>(`SELECT COUNT(*) AS c FROM quests q ${w}`, params);
  return NextResponse.json({ rows, total: totalRow[0]?.c ?? 0, limit, offset });
}
