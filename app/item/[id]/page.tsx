import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import { ItemIcon } from '@/components/ItemIcon';
import { ItemTabs } from '@/components/ItemTabs';
import { fmtBonus, type Bonus } from '@/lib/sets';

export const dynamic = 'force-dynamic';

export default async function ItemPage({ params }: { params: { id: string } }) {
  const id = parseInt(params.id, 10);
  const item = (await q<{ name: string; code: string; item_type: string; grade: string; description: string; image_file: number; image_font: number }>('SELECT name, code, item_type, grade, description, image_file, image_font FROM items WHERE unique_id = ?', [id]))[0];
  const dropName = (await q<{ item_name: string }>('SELECT item_name FROM monster_drops WHERE item_id = ? LIMIT 1', [id]))[0];
  const itemName = item?.name || dropName?.item_name;
  if (!itemName) notFound();

  const droppers = await q<{ kind_id: number; name: string; level: number | null; type: string | null; rate: number; qty1: number; qty2: number }>(
    `SELECT m.kind_id, m.name, m.level, m.type, d.rate, d.qty1, d.qty2
     FROM monster_drops d JOIN monsters m ON d.kind_id = m.kind_id
     WHERE d.item_id = ? ORDER BY d.rate DESC, m.level, m.name`, [id]);

  const questRewards = await q<{ quest_unique: number; title: string; accept_level: number }>(
    `SELECT DISTINCT q.quest_unique, q.title, q.accept_level
     FROM quest_rewards r JOIN quests q ON r.quest_unique = q.quest_unique
     WHERE r.reward_type = 'ITEM' AND r.para1 = ? ORDER BY q.accept_level LIMIT 100`, [id]);

  const recipe = (await q<{ make_skill_level: number; work: number; product_qty: number }>('SELECT make_skill_level, work, product_qty FROM crafting WHERE product_id = ?', [id]))[0];
  const recipeMats = recipe ? await q<{ item_id: number; item_name: string; qty: number; image_file: number | null; image_font: number | null }>(
    `SELECT cm.item_id, cm.item_name, cm.qty, i.image_file, i.image_font
     FROM crafting_materials cm LEFT JOIN items i ON cm.item_id = i.unique_id
     WHERE cm.product_id = ? ORDER BY cm.qty DESC`, [id]) : [];
  const usedIn = await q<{ unique_id: number; name: string; item_type: string | null; grade: string | null; image_file: number | null; image_font: number | null; make_skill_level: number | null; need_qty: number }>(
    `SELECT i.unique_id, i.name, i.item_type, i.grade, i.image_file, i.image_font, c.make_skill_level, cm.qty AS need_qty
     FROM crafting_materials cm JOIN items i ON i.unique_id = cm.product_id
     LEFT JOIN crafting c ON c.product_id = i.unique_id
     WHERE cm.item_id = ? ORDER BY i.name LIMIT 400`, [id]);

  // box/pack contents (this item opened -> these items), and boxes that contain this item
  const boxContents = await q<{ item_id: number | null; item_name: string; qty: number; mode: string; image_file: number | null; image_font: number | null }>(
    `SELECT bc.item_id, bc.item_name, bc.qty, bc.mode, i.image_file, i.image_font
     FROM box_contents bc LEFT JOIN items i ON bc.item_id = i.unique_id
     WHERE bc.box_id = ? ORDER BY (bc.item_id IS NULL), bc.item_name`, [id]);
  const foundInBoxes = await q<{ box_id: number; name: string; mode: string }>(
    `SELECT bc.box_id, i.name, bc.mode FROM box_contents bc JOIN items i ON bc.box_id = i.unique_id WHERE bc.item_id = ? ORDER BY i.name LIMIT 60`, [id]);
  const shop = (await q<{ catalog: string; price: number }>('SELECT catalog, price FROM shop_items WHERE item_unique = ? LIMIT 1', [id]))[0];
  const SHOP_LABEL: Record<string, string> = { general: 'General Merchant', housing: 'Furniture Shop' };

  // equipment set this item belongs to
  const setRow = (await q<{ set_id: string; name: string }>('SELECT s.set_id, s.name FROM set_members m JOIN item_sets s ON s.set_id = m.set_id WHERE m.item_id = ? LIMIT 1', [id]))[0];
  const setMembers = setRow ? await q<{ item_id: number; name: string | null; image_file: number | null; image_font: number | null }>(
    `SELECT m.item_id, i.name, i.image_file, i.image_font FROM set_members m LEFT JOIN items i ON i.unique_id = m.item_id WHERE m.set_id = ?`, [setRow.set_id]) : [];
  const setBonuses = setRow ? await q<Bonus>('SELECT * FROM set_bonuses WHERE set_id = ? ORDER BY setnum', [setRow.set_id]) : [];
  const boxMode = boxContents[0]?.mode;
  const MODE_LABEL: Record<string, string> = { SELECT: 'select one', ALL: 'contains all', RANDOM: 'random reward', ROULETTE: 'roulette board' };

  // for boxes, strip the redundant contents list out of the description (it's shown in the Box contents tab)
  let displayDesc = item?.description || '';
  if (boxContents.length && displayDesc) {
    const cut = displayDesc.search(/(?:※|(?:\s-\s[A-Za-z0-9])|Contents|Composition|Acquirable|Obtainable|will receive|following items?|Included items?)/i);
    if (cut > 0) displayDesc = displayDesc.slice(0, cut).replace(/[\s:：*-]+$/, '').trim();
  }

  return (
    <div className="flex flex-col gap-4">
      <Link href="/items" className="text-sm text-[var(--muted)] hover:text-[var(--text)]">← Back to items</Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">item #{id}</span>
          {item?.item_type && <span className="chip">{item.item_type}</span>}
          {item?.grade && <span className="chip" style={{ color: 'var(--gold)' }}>{item.grade}</span>}
          {droppers.length > 0 && <span className="chip">{droppers.length} monster source{droppers.length !== 1 ? 's' : ''}</span>}
          {recipe && <span className="chip" style={{ color: '#2a9d8f' }}>craftable</span>}
          {usedIn.length > 0 && <span className="chip">crafting material</span>}
          {boxContents.length > 0 && <span className="chip" style={{ color: 'var(--gold)' }}>box · {MODE_LABEL[boxMode!] || boxMode}</span>}
          {shop && <Link href={`/shops?catalog=${shop.catalog}`} className="chip" style={{ color: 'var(--gold)' }}>sold by NPC · {shop.price.toLocaleString('en-US')} g</Link>}
          {setRow && <Link href="/sets" className="chip" style={{ color: '#c77dff' }}>{setRow.name}</Link>}
        </div>
        <div className="mt-3 flex items-start gap-4">
          {item && <ItemIcon file={item.image_file} font={item.image_font} size={56} />}
          <div>
            <h1 className="text-2xl font-semibold">{itemName}</h1>
            {displayDesc && <p className="narrative mt-2 max-w-3xl text-sm text-[var(--muted)]">{displayDesc}</p>}
            {shop && <p className="mt-2 text-sm text-[var(--muted)]">Available from the <Link href={`/shops?catalog=${shop.catalog}`} className="text-[var(--accent)] hover:underline">{SHOP_LABEL[shop.catalog]}</Link> for <span style={{ color: 'var(--gold)' }}>{shop.price.toLocaleString('en-US')} gold</span>.</p>}
          </div>
        </div>
      </div>

      {setRow && (
        <div className="card p-4">
          <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Part of the {setRow.name}</div>
          <div className="flex flex-wrap gap-2">
            {setMembers.map(mm => (
              <Link key={mm.item_id} href={`/item/${mm.item_id}`}
                className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${mm.item_id === id ? 'border-[var(--accent)]' : 'border-[var(--border)] hover:border-[var(--accent)]'} bg-[var(--bg)]`}>
                <ItemIcon file={mm.image_file} font={mm.image_font} size={28} />
                <span className="text-xs">{mm.name || `item #${mm.item_id}`}</span>
              </Link>
            ))}
          </div>
          {setBonuses.length > 0 && (
            <div className="mt-3 flex flex-col gap-1.5">
              {setBonuses.map((b, i) => (
                <div key={i} className="flex gap-2 text-sm">
                  <span className="mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: 'var(--gold)22', color: 'var(--gold)' }}>{b.setnum} pc</span>
                  <span className="text-[var(--muted)]">{fmtBonus(b).join(' · ') || '—'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ItemTabs
        droppers={droppers} boxContents={boxContents} boxMode={boxMode} foundInBoxes={foundInBoxes}
        recipe={recipe ?? null} recipeMats={recipeMats} usedIn={usedIn} questRewards={questRewards}
      />
    </div>
  );
}
