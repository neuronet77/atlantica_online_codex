import { NextRequest, NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

// One box, many domains. Each domain returns up to `LIMIT` best name matches (prefix first, then shortest).
const LIMIT = 6;

export async function GET(req: NextRequest) {
  const term = (req.nextUrl.searchParams.get('q') || '').trim();
  if (term.length < 2) return NextResponse.json({ groups: [] });
  const p = { like: `%${term}%`, prefix: `${term}%` };
  const order = 'ORDER BY (name LIKE :prefix) DESC, LENGTH(name) ASC';

  const [items, monsters, npcs, quests, mercs, maps, sets] = await Promise.all([
    q<any>(`SELECT unique_id id, name, item_type sub, image_file, image_font FROM items WHERE name LIKE :like ${order} LIMIT ${LIMIT}`, p),
    q<any>(`SELECT kind_id id, name, CONCAT('Lv ', COALESCE(level,'?')) sub FROM monsters WHERE name LIKE :like ${order} LIMIT ${LIMIT}`, p),
    q<any>(`SELECT npc_char id, name, IF(is_shop,'shop', IF(is_quest,'quest-giver','NPC')) sub FROM npcs WHERE name LIKE :like ${order} LIMIT ${LIMIT}`, p),
    q<any>(`SELECT quest_unique id, title name, CONCAT('Lv ', accept_level) sub FROM quests WHERE title LIKE :like ORDER BY (title LIKE :prefix) DESC, LENGTH(title) ASC LIMIT ${LIMIT}`, p),
    q<any>(`SELECT kind_id id, name, class sub FROM mercs WHERE name LIKE :like ${order} LIMIT ${LIMIT}`, p),
    q<any>(`SELECT mn.map_index id, mn.name, mm.category sub FROM map_names mn JOIN map_meta mm ON mm.map_index = mn.map_index WHERE mn.name LIKE :like ${order.replace(/name/g, 'mn.name')} LIMIT ${LIMIT}`, p),
    q<any>(`SELECT set_id id, name, CONCAT(piece_count,' pieces') sub FROM item_sets WHERE name LIKE :like ${order} LIMIT ${LIMIT}`, p),
  ]);

  const groups = [
    { type: 'Items', items: items.map(r => ({ ...r, href: `/item/${r.id}` })) },
    { type: 'Monsters', items: monsters.map(r => ({ ...r, href: `/monster/${r.id}` })) },
    { type: 'NPCs', items: npcs.map(r => ({ ...r, href: `/npc/${encodeURIComponent(r.id)}` })) },
    { type: 'Quests', items: quests.map(r => ({ ...r, href: `/quest/${r.id}` })) },
    { type: 'Mercenaries', items: mercs.map(r => ({ ...r, href: `/merc/${r.id}` })) },
    { type: 'Maps', items: maps.map(r => ({ ...r, href: `/map/${r.id}` })) },
    { type: 'Sets', items: sets.map(r => ({ ...r, href: `/sets` })) },
  ].filter(g => g.items.length);

  return NextResponse.json({ groups });
}
