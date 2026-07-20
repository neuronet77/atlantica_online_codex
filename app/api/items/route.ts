import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get('meta')) {
    const types = await q(`SELECT item_type, COUNT(*) c FROM items WHERE item_type IS NOT NULL GROUP BY item_type ORDER BY c DESC`);
    const grades = await q(`SELECT grade, COUNT(*) c FROM items WHERE grade IS NOT NULL AND grade<>'' GROUP BY grade ORDER BY c DESC`);
    const stats = await q<{ total: number }>(`SELECT COUNT(*) total FROM items`);
    return NextResponse.json({ types, grades, stats: stats[0] });
  }
  const search = (sp.get('q') || '').trim();
  const type = (sp.get('type') || '').trim();
  const grade = (sp.get('grade') || '').trim();
  const craftable = sp.get('craftable') === '1';
  const dropped = sp.get('dropped') === '1';
  const limit = Math.min(300, Math.max(1, parseInt(sp.get('limit') || '150', 10) || 150));

  const where: string[] = [];
  const params: Record<string, any> = {};
  if (search) { where.push('(name LIKE :s' + (/^\d+$/.test(search) ? ' OR unique_id = :uid' : '') + ')'); params.s = `%${search}%`; if (/^\d+$/.test(search)) params.uid = +search; }
  if (type) { where.push('item_type = :type'); params.type = type; }
  if (grade) { where.push('grade = :grade'); params.grade = grade; }
  if (craftable) where.push('EXISTS (SELECT 1 FROM crafting c WHERE c.product_id = items.unique_id)');
  if (dropped) where.push('EXISTS (SELECT 1 FROM monster_drops d WHERE d.item_id = items.unique_id)');
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const SORTS: Record<string, string> = { name: 'name', item_type: 'item_type', grade: 'grade', unique_id: 'unique_id' };
  const sortCol = SORTS[(sp.get('sort') || '').trim()] || 'name';
  const dir = (sp.get('dir') || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

  const rows = await q(`SELECT unique_id, name, item_type, grade, description, image_file, image_font,
      EXISTS(SELECT 1 FROM crafting c WHERE c.product_id = items.unique_id) AS craftable,
      EXISTS(SELECT 1 FROM monster_drops d WHERE d.item_id = items.unique_id) AS dropped
    FROM items ${w} ORDER BY ${sortCol} ${dir}, name ASC LIMIT ${limit}`, params);
  const total = (await q<{ c: number }>(`SELECT COUNT(*) c FROM items ${w}`, params))[0]?.c ?? 0;
  return NextResponse.json({ rows, total });
}
