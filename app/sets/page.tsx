import Link from 'next/link';
import { q } from '@/lib/db';
import { ItemIcon } from '@/components/ItemIcon';
import { fmtBonus, type Bonus } from '@/lib/sets';

export const dynamic = 'force-dynamic';

type SetRow = { set_id: string; name: string; piece_count: number };
type Member = { set_id: string; item_id: number; name: string | null; item_type: string | null; image_file: number | null; image_font: number | null };

export default async function SetsPage() {
  const sets = await q<SetRow>('SELECT set_id, name, piece_count FROM item_sets ORDER BY name');
  const members = await q<Member>(
    `SELECT sm.set_id, sm.item_id, i.name, i.item_type, i.image_file, i.image_font
     FROM set_members sm LEFT JOIN items i ON i.unique_id = sm.item_id ORDER BY sm.set_id`);
  const bonuses = await q<Bonus & { set_id: string }>('SELECT * FROM set_bonuses ORDER BY set_id, setnum');

  const byMembers = new Map<string, Member[]>();
  members.forEach(m => { (byMembers.get(m.set_id) || byMembers.set(m.set_id, []).get(m.set_id)!).push(m); });
  const byBonus = new Map<string, Bonus[]>();
  bonuses.forEach(b => { (byBonus.get(b.set_id) || byBonus.set(b.set_id, []).get(b.set_id)!).push(b); });

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Equipment Sets</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {sets.length} sets — wearing more pieces of a set unlocks escalating bonuses (Diablo-style set effects).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {sets.map(s => {
          const mem = byMembers.get(s.set_id) || [];
          const bon = byBonus.get(s.set_id) || [];
          return (
            <div key={s.set_id} className="card p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">{s.name}</h2>
                <span className="chip">{s.piece_count} pieces</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {mem.map(m => (
                  <Link key={m.item_id} href={`/item/${m.item_id}`} className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 hover:border-[var(--accent)]">
                    <ItemIcon file={m.image_file} font={m.image_font} size={28} />
                    <span className="text-xs">{m.name || `item #${m.item_id}`}</span>
                  </Link>
                ))}
              </div>
              {bon.length > 0 && (
                <div className="mt-3 flex flex-col gap-1.5">
                  {bon.map((b, i) => (
                    <div key={i} className="flex gap-2 text-sm">
                      <span className="mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: 'var(--gold)22', color: 'var(--gold)' }}>{b.setnum} pc</span>
                      <span className="text-[var(--muted)]">{fmtBonus(b).join(' · ') || '—'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
