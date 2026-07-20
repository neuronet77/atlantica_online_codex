import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get('meta')) {
    const stats = await q<{ total: number }>('SELECT COUNT(*) total FROM mercs');
    const classes = await q<{ class: string; n: number }>('SELECT class, COUNT(*) n FROM mercs GROUP BY class ORDER BY n DESC');
    const grades = await q(`SELECT g.grade, g.enhance_gold, g.compose_exp, g.transfer_num, g.seal_num, i.name AS material
      FROM merc_grades g LEFT JOIN items i ON i.unique_id = g.transfer_item ORDER BY g.grade`);
    return NextResponse.json({ stats: stats[0], classes, grades });
  }
  const search = (sp.get('q') || '').trim();
  const cls = (sp.get('class') || '').trim();

  const where: string[] = [];
  const params: Record<string, any> = {};
  if (search) { where.push('name LIKE :s'); params.s = `%${search}%`; }
  if (cls) { where.push('class = :c'); params.c = cls; }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const SORTS: Record<string, string> = { name: 'name', level: 'level', grade: 'grade', attack: 'max_ap' };
  const sortCol = SORTS[(sp.get('sort') || '').trim()] || 'level';
  const dir = (sp.get('dir') || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const limit = Math.min(400, Math.max(1, parseInt(sp.get('limit') || '200', 10) || 200));

  const rows = await q(`SELECT kind_id, name, class, synastry, level, grade, min_ap, max_ap, ac, magic_def
    FROM mercs ${w} ORDER BY ${sortCol} ${dir}, name ASC LIMIT ${limit}`, params);
  const total = (await q<{ c: number }>(`SELECT COUNT(*) c FROM mercs ${w}`, params))[0]?.c ?? 0;
  return NextResponse.json({ rows, total });
}
