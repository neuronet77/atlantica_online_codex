import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import { ExpandableList } from '@/components/ExpandableList';

export const dynamic = 'force-dynamic';

type Monster = {
  kind_id: number; name: string; level: number | null; type: string | null; difficulty: string | null;
  party_num: number | null; hp: number | null; phys_def: number | null; magic_def: number | null;
  str: number | null; vit: number | null; intl: number | null; dex: number | null;
  e_fire: number | null; e_water: number | null; e_grass: number | null; skills: string | null; has_stats: number;
};
type Drop = { item_id: number; item_name: string; rate: number; qty1: number; qty2: number; block: string };

const typeLabel = (t: string | null) => (t || '').replace(/^SYN_/, '') || '—';

export default async function MonsterPage({ params }: { params: { id: string } }) {
  const id = parseInt(params.id, 10);
  const m = (await q<Monster>('SELECT * FROM monsters WHERE kind_id = ?', [id]))[0];
  if (!m) notFound();
  const drops = await q<Drop>('SELECT * FROM monster_drops WHERE kind_id = ? ORDER BY rate DESC, item_name', [id]);
  const weakMagic = m.magic_def != null && m.magic_def < 0;

  const locations = await q<{ map_index: number; map: string | null; x: number; y: number; radius: number; spots: number }>(
    `SELECT s.map_index, mn.name AS map, s.x, s.y, s.radius, s.spots
     FROM spawns s LEFT JOIN map_names mn ON mn.map_index = s.map_index
     WHERE s.kind_id = ? AND s.is_npc = 0 ORDER BY s.spots DESC, mn.name`, [id]);

  // this monster's innate skills (", "-separated MAGIC_ kinds) with correct per-kind stats from magic_stats
  const humanize = (k: string) => k.replace(/^MAGIC_/, '').toLowerCase().replace(/(\d+)/g, ' $1').trim().replace(/\b\w/g, c => c.toUpperCase());
  const skillKinds = (m.skills || '').split(',').map(s => s.trim()).filter(Boolean);
  const statRows = skillKinds.length
    ? await q<{ magic_kind: string; label: string; element: string | null; target: string | null; shape: string | null; ap_cost: number; cooltime: number; d_hp: number }>(
        `SELECT magic_kind, label, element, target, shape, ap_cost, cooltime, d_hp FROM magic_stats WHERE magic_kind IN (${skillKinds.map(() => '?').join(',')})`, skillKinds)
    : [];
  const byKind = new Map(statRows.map(r => [r.magic_kind, r]));
  const monsterSkills = skillKinds.map(k => byKind.get(k) || { magic_kind: k, label: humanize(k), element: null, target: null, shape: null, ap_cost: 0, cooltime: 0, d_hp: 0 });

  return (
    <div className="flex flex-col gap-4">
      <Link href="/monsters" className="text-sm text-[var(--muted)] hover:text-[var(--text)]">← Back to monsters</Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          {m.level != null && <span className="chip" style={{ color: 'var(--gold)' }}>Lv {m.level}</span>}
          <span className="chip">#{m.kind_id}</span>
          {m.type && <span className="chip">{typeLabel(m.type)}</span>}
          {m.difficulty && <span className="chip">{m.difficulty}</span>}
          {(m.party_num ?? 0) > 0 && <span className="chip">party ×{m.party_num}</span>}
        </div>
        <h1 className="mt-3 text-2xl font-semibold">{m.name}</h1>

        {m.has_stats ? (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="Phys. Def (AC)" value={m.phys_def?.toLocaleString('en-US')} hint={m.phys_def != null && m.phys_def < 0 ? 'weak (melee)' : undefined} hintColor="#2a9d8f" />
              <Stat label="Magic Def" value={m.magic_def?.toLocaleString('en-US')} hint={weakMagic ? 'weak to magic' : undefined} hintColor="#2a9d8f" />
              <Stat label="STR" value={m.str?.toLocaleString('en-US')} />
              <Stat label="VIT" value={m.vit?.toLocaleString('en-US')} />
              <Stat label="INT" value={m.intl?.toLocaleString('en-US')} />
              <Stat label="DEX" value={m.dex?.toLocaleString('en-US')} />
            </div>
          </>
        ) : (
          <div className="mt-3 text-sm text-[var(--muted)]">Special kind (drops only — no combat stats table).</div>
        )}
      </div>

      {locations.length > 0 && (
        <div className="card p-4">
          <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Found in ({locations.length} {locations.length === 1 ? 'area' : 'areas'})</div>
          <div className="flex flex-col gap-1">
            {locations.map((l, i) => (
              <Link key={i} href={`/map/${l.map_index}`} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-[var(--panel-2)]">
                <span className="flex-1 font-medium hover:text-[var(--accent)]">{l.map || `map #${l.map_index}`}</span>
                <span className="text-sm tabular-nums text-[var(--muted)]">({l.x}, {l.y})</span>
                {l.radius > 1 && <span className="chip">radius {l.radius}</span>}
                {l.spots > 1 && <span className="chip">{l.spots} spawns</span>}
              </Link>
            ))}
          </div>
        </div>
      )}

      {monsterSkills.length > 0 && (
        <div className="card p-4">
          <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Skills ({monsterSkills.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                  <th className="px-3 py-2 text-left font-medium">Skill</th>
                  <th className="px-3 py-2 text-left font-medium">Element</th>
                  <th className="px-3 py-2 text-left font-medium">Target</th>
                  <th className="px-3 py-2 text-left font-medium">Shape</th>
                  <th className="px-3 py-2 text-right font-medium">AP</th>
                  <th className="px-3 py-2 text-right font-medium">CD</th>
                  <th className="px-3 py-2 text-right font-medium">Effect</th>
                </tr>
              </thead>
              <tbody>
                {monsterSkills.map((sk, i) => (
                  <tr key={i} className="border-b border-[var(--border)] last:border-0">
                    <td className="px-3 py-2 font-medium">{sk.label}</td>
                    <td className="px-3 py-2">{sk.element || '—'}</td>
                    <td className="px-3 py-2">{sk.target || '—'}</td>
                    <td className="px-3 py-2">{sk.shape || '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{sk.ap_cost || '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{sk.cooltime || '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {sk.d_hp < 0 ? <span style={{ color: '#ef476f' }}>−{Math.abs(sk.d_hp).toLocaleString('en-US')}</span>
                        : sk.d_hp > 0 ? <span style={{ color: '#2a9d8f' }}>+{sk.d_hp.toLocaleString('en-US')}</span> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-xs uppercase tracking-wide text-[var(--muted)]">Drops ({drops.length})</div>
          <div className="text-xs text-[var(--muted)]">sorted by drop rate</div>
        </div>
        {drops.length === 0 && <div className="text-sm text-[var(--muted)]">No recorded drops.</div>}
        <ExpandableList className="flex flex-col gap-1" limit={20}>
          {drops.map((d, i) => (
            <Link key={i} href={`/item/${d.item_id}`}
              className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-[var(--panel-2)]">
              <RateBar rate={d.rate} />
              <span className="w-16 text-right text-sm tabular-nums" style={{ color: d.rate >= 50 ? '#2a9d8f' : d.rate >= 5 ? 'var(--gold)' : 'var(--muted)' }}>
                {d.rate}%
              </span>
              <span className="flex-1">{d.item_name}{(d.qty1 > 1 || d.qty2 > 1) ? <span className="text-[var(--muted)]"> ×{d.qty1}{d.qty2 > d.qty1 ? `–${d.qty2}` : ''}</span> : null}</span>
              <span className="chip">{d.block === 'B' || d.block === 'G' ? 'bonus' : 'drop'}</span>
            </Link>
          ))}
        </ExpandableList>
      </div>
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
function RateBar({ rate }: { rate: number }) {
  const w = Math.max(3, Math.min(100, rate));
  const color = rate >= 50 ? '#2a9d8f' : rate >= 5 ? '#e9c46a' : '#5b8cff';
  return <span className="h-2 w-16 overflow-hidden rounded-full bg-[var(--panel-2)]"><span className="block h-full rounded-full" style={{ width: `${w}%`, background: color }} /></span>;
}
