import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import { ExpandableList } from '@/components/ExpandableList';
import { ItemIcon } from '@/components/ItemIcon';

export const dynamic = 'force-dynamic';

type Skill = {
  id: number; skill_class: string; name: string; description: string | null; category: string | null;
  magic_kind: string | null; make_code: number | null; element: string | null; target: string | null;
  shape: string | null; reach: number; ap_cost: number; cooltime: number; mp_cost: number; d_hp: number; atk_dmg_rate: number; type: string | null;
};

const ELEMENT_COLOR: Record<string, string> = {
  FLAME: '#ef476f', FIRE: '#ef476f', FROST: '#5b8cff', THUNDER: '#e9c46a', POISON: '#9b5de5', VICE: '#8d99ae', DEVINE: '#f4d35e', NORMAL: '#8d99ae',
};
// craft skill make_code -> the items.item_type it produces (best-effort; only clear cases)
// craft/life skill make_code -> the items.item_type(s) it produces. Armor/Defence pieces share the 'Defence' type.
const MAKE_TYPE: Record<number, string[]> = {
  1: ['Sword'], 2: ['Spear'], 3: ['Axe'], 4: ['Bow'], 5: ['Gun'], 6: ['Cannon'], 7: ['Staff'], 34: ['Guitar'], 35: ['Saw'],
  8: ['Defence'], 9: ['Armor', 'Defence'], 10: ['Defence'], 11: ['Defence'], 12: ['Boots'], 13: ['Defence'],
  15: ['ARROW'], 16: ['BULLET'], 17: ['BALL'], 18: ['Food'], 19: ['Heal'], 20: ['Accessories'], 21: ['Mech'], 22: ['Building'], 23: ['CRYSTAL'],
  25: ['Scroll'], 26: ['STONE'], 27: ['Charm'], 28: ['Metal', 'Mineral'], 29: ['FISH'], 30: ['Tool'], 31: ['BOOK'], 32: ['Cloth'], 33: ['ACTIVESCROLL'], 36: ['Music'], 49: ['Quest'],
};
// newer weapons use the catch-all item_type 'Weapon'; their class is in the item Code prefix (SWORD360, SPEAR370, …)
const MAKE_CODE_PREFIX: Record<number, string> = {
  1: 'SWORD', 2: 'SPEAR', 3: 'AXE', 4: 'BOW', 5: 'GUN', 6: 'CANNON', 7: 'STAFF', 34: 'GUITAR', 35: 'SAW', 37: 'WHIP', 38: 'KNU',
};

export default async function SkillPage({ params }: { params: { code: string } }) {
  const id = parseInt(params.code, 10);
  const s = (await q<Skill>('SELECT * FROM skills WHERE id = ?', [id]))[0];
  if (!s) notFound();

  const isCraft = s.skill_class === 'CRAFT' || s.skill_class === 'LIFE';
  const elColor = (s.element && ELEMENT_COLOR[s.element]) || '#8d99ae';

  // MAGIC: monsters whose innate skill list contains this magic_kind
  const users = !isCraft && s.magic_kind
    ? await q<{ kind_id: number; name: string; level: number | null; type: string | null }>(
        `SELECT kind_id, name, level, type FROM monsters
         WHERE FIND_IN_SET(?, REPLACE(skills, ', ', ',')) ORDER BY (level IS NULL), level, name LIMIT 120`, [s.magic_kind])
    : [];

  // CRAFT/LIFE: items of the produced type(s) that have a recipe (+ newer 'Weapon'-type items by Code prefix)
  const itemTypes = isCraft && s.make_code != null ? MAKE_TYPE[s.make_code] : null;
  const codePrefix = isCraft && s.make_code != null ? MAKE_CODE_PREFIX[s.make_code] : null;
  const crafted = itemTypes
    ? await q<{ unique_id: number; name: string; grade: string | null; make_skill_level: number; image_file: number | null; image_font: number | null }>(
        `SELECT i.unique_id, i.name, i.grade, i.image_file, i.image_font, c.make_skill_level
         FROM items i JOIN crafting c ON i.unique_id = c.product_id
         WHERE (i.item_type IN (?)${codePrefix ? " OR (i.item_type = 'Weapon' AND i.code LIKE ?)" : ''})
         ORDER BY c.make_skill_level, i.name LIMIT 400`, codePrefix ? [itemTypes, codePrefix + '%'] : [itemTypes])
    : [];

  const dmg = s.d_hp < 0;

  return (
    <div className="flex flex-col gap-4">
      <Link href="/skills" className="text-sm text-[var(--muted)] hover:text-[var(--text)]">← Back to skills</Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: (isCraft ? '#e9c46a' : '#5b8cff') + '22', color: isCraft ? '#e9c46a' : '#5b8cff', border: `1px solid ${(isCraft ? '#e9c46a' : '#5b8cff')}55` }}>{s.skill_class.toLowerCase()}</span>
          {s.category && <span className="chip">{s.category}</span>}
          {s.element && <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: elColor + '22', color: elColor, border: `1px solid ${elColor}55` }}>{s.element.toLowerCase()}</span>}
          {s.target && <span className="chip">{s.target.toLowerCase()}</span>}
        </div>
        <h1 className="mt-3 text-2xl font-semibold">{s.name}</h1>
        {s.description && <p className="narrative mt-2 max-w-3xl text-sm text-[var(--muted)]">{s.description}</p>}
        {s.magic_kind && <div className="mt-1 text-xs text-[var(--muted)]">{s.magic_kind}</div>}

        {!isCraft && (s.ap_cost || s.cooltime || s.d_hp || s.shape) ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Shape" value={s.shape?.toLowerCase()} />
            <Stat label="Reach" value={s.reach ? String(s.reach) : '—'} />
            <Stat label="Action Power" value={s.ap_cost ? String(s.ap_cost) : '—'} />
            <Stat label="Cooldown" value={s.cooltime ? `${s.cooltime} turns` : '—'} />
            <Stat label="Mana cost" value={s.mp_cost ? s.mp_cost.toLocaleString('en-US') : '—'} />
            <Stat label={dmg ? 'HP damage' : 'HP effect'} value={s.d_hp ? Math.abs(s.d_hp).toLocaleString('en-US') : '—'} hint={dmg ? 'damage' : s.d_hp > 0 ? 'heal/buff' : undefined} hintColor={dmg ? '#ef476f' : '#2a9d8f'} />
            <Stat label="Atk dmg rate" value={s.atk_dmg_rate ? `${s.atk_dmg_rate}%` : '—'} />
            <Stat label="Type" value={s.type?.toLowerCase()} />
          </div>
        ) : null}
        {!isCraft && !s.element && !s.ap_cost && !s.d_hp && (
          <div className="mt-3 text-xs text-[var(--muted)]">No combat stats matched for this skill (name-only reference entry).</div>
        )}
      </div>

      {!isCraft && s.magic_kind && (
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-xs uppercase tracking-wide text-[var(--muted)]">Monsters that use this skill</div>
            <div className="text-xs text-[var(--muted)]">{users.length}{users.length === 120 ? '+' : ''}</div>
          </div>
          {users.length === 0 && <div className="text-sm text-[var(--muted)]">No monster in the database uses this skill.</div>}
          <ExpandableList className="grid grid-cols-1 gap-1 sm:grid-cols-2" limit={20}>
            {users.map(u => (
              <Link key={u.kind_id} href={`/monster/${u.kind_id}`} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-[var(--panel-2)]">
                {u.level != null && <span className="w-12 text-right text-xs tabular-nums text-[var(--gold)]">Lv {u.level}</span>}
                <span className="flex-1 truncate">{u.name}</span>
                {u.type && <span className="chip">{u.type.replace(/^SYN_/, '')}</span>}
              </Link>
            ))}
          </ExpandableList>
        </div>
      )}

      {isCraft && (
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-xs uppercase tracking-wide text-[var(--muted)]">Items made with this skill</div>
            <div className="text-xs text-[var(--muted)]">{crafted.length}{crafted.length === 200 ? '+' : ''}</div>
          </div>
          {crafted.length === 0 && <div className="text-sm text-[var(--muted)]">No mapped recipes for this profession yet.</div>}
          <ExpandableList className="flex flex-col gap-1" limit={20}>
            {crafted.map(it => (
              <Link key={it.unique_id} href={`/item/${it.unique_id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-[var(--panel-2)]">
                <ItemIcon file={it.image_file} font={it.image_font} size={32} />
                <span className="w-14 text-right text-xs tabular-nums text-[var(--muted)]">Lv {it.make_skill_level}</span>
                <span className="flex-1 truncate">{it.name}</span>
                {it.grade && <span className="chip" style={{ color: 'var(--gold)' }}>{it.grade}</span>}
              </Link>
            ))}
          </ExpandableList>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint, hintColor }: { label: string; value?: string | null; hint?: string; hintColor?: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
      <div className="text-xs text-[var(--muted)]">{label}</div>
      <div className="mt-1 text-sm font-medium">{value ?? '—'}</div>
      {hint && <div className="text-xs" style={{ color: hintColor }}>{hint}</div>}
    </div>
  );
}
