import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get('meta')) {
    const classes = await q(`SELECT skill_class, COUNT(*) c FROM skills GROUP BY skill_class ORDER BY c DESC`);
    const elements = await q(`SELECT element, COUNT(*) c FROM skills WHERE element IS NOT NULL GROUP BY element ORDER BY c DESC`);
    const targets = await q(`SELECT target, COUNT(*) c FROM skills WHERE target IS NOT NULL AND target<>'' GROUP BY target ORDER BY c DESC`);
    const shapes = await q(`SELECT shape, COUNT(*) c FROM skills WHERE shape IS NOT NULL AND shape<>'' GROUP BY shape ORDER BY c DESC`);
    const stats = await q<{ total: number }>(`SELECT COUNT(*) total FROM skills`);
    return NextResponse.json({ classes, elements, targets, shapes, stats: stats[0] });
  }
  const search = (sp.get('q') || '').trim();
  const cls = (sp.get('class') || '').trim().toUpperCase();
  const element = (sp.get('element') || '').trim();
  const target = (sp.get('target') || '').trim();
  const shape = (sp.get('shape') || '').trim();
  const dmgOnly = sp.get('dmg') === '1';
  const limit = Math.min(500, Math.max(1, parseInt(sp.get('limit') || '200', 10) || 200));

  const where: string[] = [];
  const params: Record<string, any> = {};
  if (search) { where.push('(name LIKE :s OR description LIKE :s OR category LIKE :s OR magic_kind LIKE :s)'); params.s = `%${search}%`; }
  if (cls) { where.push('skill_class = :cls'); params.cls = cls; }
  if (element) { where.push('element = :element'); params.element = element; }
  if (target) { where.push('target = :target'); params.target = target; }
  if (shape) { where.push('shape = :shape'); params.shape = shape; }
  if (dmgOnly) where.push('d_hp < 0');
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';

  // sortable columns (whitelist)
  const SORTS: Record<string, string> = { name: 'name', element: 'element', target: 'target', ap_cost: 'ap_cost', cooltime: 'cooltime', d_hp: 'd_hp', category: 'category' };
  const sortCol = SORTS[(sp.get('sort') || '').trim()] || null;
  const dir = (sp.get('dir') || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
  const orderBy = sortCol ? `${sortCol} ${dir}, name ASC` : `name ASC`;

  const rows = await q(`SELECT id, skill_class, name, description, category, magic_kind, element, target, shape, ap_cost, cooltime, d_hp FROM skills ${w} ORDER BY ${orderBy} LIMIT ${limit}`, params);
  const total = (await q<{ c: number }>(`SELECT COUNT(*) c FROM skills ${w}`, params))[0]?.c ?? 0;
  return NextResponse.json({ rows, total });
}
