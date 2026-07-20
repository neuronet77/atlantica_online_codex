import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

type NPC = { npc_char: string; kind_id: number | null; name: string; is_quest: number; is_shop: number };
type Quest = { quest_unique: number; title: string | null; accept_level: number; quest_type: string | null; category: string | null };

export default async function NPCPage({ params }: { params: { char: string } }) {
  const ch = decodeURIComponent(params.char).toUpperCase();
  const npc = (await q<NPC>('SELECT * FROM npcs WHERE npc_char = ?', [ch]))[0];
  if (!npc) notFound();

  const quests = await q<Quest>(
    'SELECT quest_unique, title, accept_level, quest_type, category FROM quests WHERE npc = ? ORDER BY accept_level, title', [npc.name]);

  const locations = npc.kind_id != null ? await q<{ map_index: number; map: string | null; x: number; y: number; radius: number }>(
    `SELECT s.map_index, mn.name AS map, s.x, s.y, s.radius
     FROM spawns s LEFT JOIN map_names mn ON mn.map_index = s.map_index
     WHERE s.kind_id = ? AND s.is_npc = 1 ORDER BY s.radius ASC, mn.name`, [npc.kind_id]) : [];

  return (
    <div className="flex flex-col gap-4">
      <Link href="/npcs" className="text-sm text-[var(--muted)] hover:text-[var(--text)]">← Back to NPCs</Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          {npc.is_quest ? <span className="chip" style={{ color: 'var(--accent)' }}>quest-giver</span> : null}
          {npc.is_shop ? <span className="chip" style={{ color: 'var(--gold)' }}>shop / exchange</span> : null}
          {!npc.is_quest && !npc.is_shop ? <span className="chip">town NPC</span> : null}
          {npc.kind_id != null && <span className="chip">#{npc.kind_id}</span>}
        </div>
        <h1 className="mt-3 text-2xl font-semibold">{npc.name}</h1>
        {locations.length > 0 && (
          <p className="mt-2 text-sm text-[var(--muted)]">
            <span className="text-[var(--text)]">Location:</span>{' '}
            {locations.slice(0, 4).map((l, i) => (
              <span key={i}>{i > 0 ? ' · ' : ''}<Link href={`/map/${l.map_index}`} className="text-[var(--accent)] hover:underline">{l.map || `map #${l.map_index}`}</Link> <span className="tabular-nums">({l.x}, {l.y})</span>{l.radius > 1 ? <span className="text-[var(--border)]"> ~area</span> : null}</span>
            ))}
            {locations.length > 4 ? <span> · +{locations.length - 4} more</span> : null}
          </p>
        )}
      </div>

      <div className="card p-4">
        <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Quests offered ({quests.length})</div>
        {quests.length === 0 ? (
          <div className="text-sm text-[var(--muted)]">{npc.is_shop ? 'This NPC is a shop / exchange (no quests).' : 'No quests recorded for this NPC.'}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                  <th className="px-3 py-2 text-left font-medium">Level</th>
                  <th className="px-3 py-2 text-left font-medium">Quest</th>
                  <th className="px-3 py-2 text-left font-medium">Type</th>
                </tr>
              </thead>
              <tbody>
                {quests.map(r => (
                  <tr key={r.quest_unique} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--panel-2)]">
                    <td className="px-3 py-2"><Link href={`/quest/${r.quest_unique}`} className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: 'var(--gold)22', color: 'var(--gold)' }}>Lv {r.accept_level}</Link></td>
                    <td className="px-3 py-2"><Link href={`/quest/${r.quest_unique}`} className="font-medium hover:text-[var(--accent)]">{r.title || `Quest ${r.quest_unique}`}</Link>{r.category ? <span className="ml-2 text-xs text-[var(--muted)]">{r.category}</span> : null}</td>
                    <td className="px-3 py-2 text-[var(--muted)]">{r.quest_type || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {npc.is_shop ? (
        <div className="card p-4 text-sm text-[var(--muted)]">
          This NPC is a merchant / exchange. The client keeps buyable stock in two shared catalogs rather than
          per-vendor lists — browse the{' '}
          <Link href="/shops?catalog=general" className="text-[var(--accent)] hover:underline">General Merchant</Link> and{' '}
          <Link href="/shops?catalog=housing" className="text-[var(--accent)] hover:underline">Furniture Shop</Link> catalogs for items and prices.
        </div>
      ) : null}
    </div>
  );
}
