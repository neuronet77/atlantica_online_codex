import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get('meta')) {
    const stats = await q<{ catalog: string; n: number; min_price: number; max_price: number }>(
      `SELECT catalog, COUNT(*) n, MIN(price) min_price, MAX(price) max_price FROM shop_items GROUP BY catalog`);
    return NextResponse.json({ stats });
  }
  const search = (sp.get('q') || '').trim();
  const catalog = (sp.get('catalog') || 'general').trim() === 'housing' ? 'housing' : 'general';

  const where: string[] = ['s.catalog = :cat'];
  const params: Record<string, any> = { cat: catalog };
  if (search) { where.push('i.name LIKE :s'); params.s = `%${search}%`; }
  const w = 'WHERE ' + where.join(' AND ');

  const SORTS: Record<string, string> = { name: 'i.name', type: 'i.item_type', price: 's.price' };
  const sortCol = SORTS[(sp.get('sort') || '').trim()] || 'i.name';
  const dir = (sp.get('dir') || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';

  const rows = await q(`SELECT s.item_unique, s.price, i.name, i.item_type, i.grade, i.image_file, i.image_font
    FROM shop_items s JOIN items i ON i.unique_id = s.item_unique
    ${w} ORDER BY ${sortCol} ${dir}, i.name ASC`, params);
  const total = (await q<{ c: number }>(`SELECT COUNT(*) c FROM shop_items s JOIN items i ON i.unique_id = s.item_unique ${w}`, params))[0]?.c ?? 0;
  return NextResponse.json({ rows, total });
}
