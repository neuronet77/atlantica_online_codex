import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get('meta')) {
    const types = await q(`SELECT type, COUNT(*) c FROM monsters WHERE type IS NOT NULL GROUP BY type ORDER BY c DESC`);
    const diffs = await q(`SELECT difficulty, COUNT(*) c FROM monsters WHERE difficulty IS NOT NULL AND difficulty<>'' GROUP BY difficulty ORDER BY c DESC`);
    const stats = await q<{ total: number; withDrops: number }>(`SELECT COUNT(*) total, SUM(drop_count>0) withDrops FROM monsters`);
    return NextResponse.json({ types, diffs, stats: stats[0] });
  }
  const search = (sp.get('q') || '').trim();
  const type = (sp.get('type') || '').trim();
  const difficulty = (sp.get('difficulty') || '').trim();
  const dropsOnly = sp.get('drops') === '1';
  const levelMin = parseInt(sp.get('levelMin') || '', 10);
  const levelMax = parseInt(sp.get('levelMax') || '', 10);
  const limit = Math.min(200, Math.max(1, parseInt(sp.get('limit') || '80', 10) || 80));

  const where: string[] = [];
  const params: Record<string, any> = {};
  if (search) { where.push('(name LIKE :s' + (/^\d+$/.test(search) ? ' OR kind_id = :kid' : '') + ')'); params.s = `%${search}%`; if (/^\d+$/.test(search)) params.kid = +search; }
  if (type) { where.push('type = :type'); params.type = type; }
  if (difficulty) { where.push('difficulty = :difficulty'); params.difficulty = difficulty; }
  if (dropsOnly) where.push('drop_count > 0');
  if (!Number.isNaN(levelMin)) { where.push('level >= :lmin'); params.lmin = levelMin; }
  if (!Number.isNaN(levelMax)) { where.push('level <= :lmax'); params.lmax = levelMax; }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const SORTS: Record<string, string> = { name: 'name', level: 'level', type: 'type', difficulty: 'difficulty', vit: 'vit', phys_def: 'phys_def', magic_def: 'magic_def', drop_count: 'drop_count' };
  const sortCol = SORTS[(sp.get('sort') || '').trim()] || '';
  const dir = (sp.get('dir') || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const orderBy = sortCol ? `(${sortCol} IS NULL), ${sortCol} ${dir}, name ASC` : `(level IS NULL), level, name`;

  const rows = await q(`SELECT kind_id, name, level, type, difficulty, phys_def, magic_def, vit, drop_count FROM monsters ${w} ORDER BY ${orderBy} LIMIT ${limit}`, params);
  const total = (await q<{ c: number }>(`SELECT COUNT(*) c FROM monsters ${w}`, params))[0]?.c ?? 0;
  return NextResponse.json({ rows, total });
}
