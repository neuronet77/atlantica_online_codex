import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Stat = { magic_kind: string; label: string; element: string | null; target: string | null; shape: string | null; ap_cost: number; cooltime: number; d_hp: number };
type Combo = { id: number; add_magic: string; org_magic: string; result_magic: string };

const humanize = (k: string) => k.replace(/^MAGIC_/, '').toLowerCase().replace(/(\d+)/g, ' $1').trim().replace(/\b\w/g, c => c.toUpperCase());

function Chip({ s, code }: { s: Stat | undefined; code: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
      <div className="text-sm font-medium">{s?.label || humanize(code)}</div>
      <div className="mt-0.5 flex flex-wrap gap-1 text-xs text-[var(--muted)]">
        {s?.element && <span className="chip">{s.element}</span>}
        {s?.shape && <span className="chip">{s.shape}</span>}
        {s && s.d_hp < 0 && <span style={{ color: '#ef476f' }}>−{Math.abs(s.d_hp).toLocaleString('en-US')}</span>}
      </div>
    </div>
  );
}

export default async function CombosPage() {
  const combos = await q<Combo>('SELECT * FROM combos ORDER BY id');
  const codes = [...new Set(combos.flatMap(c => [c.add_magic, c.org_magic, c.result_magic]))];
  const stats = codes.length ? await q<Stat>(`SELECT magic_kind, label, element, target, shape, ap_cost, cooltime, d_hp FROM magic_stats WHERE magic_kind IN (${codes.map(() => '?').join(',')})`, codes) : [];
  const byKind = new Map(stats.map(s => [s.magic_kind, s]));

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Combo Magic</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {combos.length} combos — casting a skill on a target already affected by another transforms it into a
          stronger combo skill.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {combos.map(c => (
          <div key={c.id} className="card p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <div className="flex-1"><Chip s={byKind.get(c.add_magic)} code={c.add_magic} /></div>
              <div className="flex items-center justify-center text-lg text-[var(--muted)]">+</div>
              <div className="flex-1"><Chip s={byKind.get(c.org_magic)} code={c.org_magic} /></div>
            </div>
            <div className="my-2 text-center text-lg text-[var(--gold)]">↓</div>
            <div className="rounded-lg border p-2" style={{ borderColor: 'var(--gold)' }}>
              <Chip s={byKind.get(c.result_magic)} code={c.result_magic} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
