import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Opt = { type: string; name: string; is_rate: number; value_limit: number; r1: number; r2: number; r3: number; r4: number; r5: number; r6: number; r7: number; r8: number; r9: number; r10: number };

const fmt = (n: number) => n ? n.toLocaleString('en-US') : '—';

function Table({ title, opts }: { title: string; opts: Opt[] }) {
  if (!opts.length) return null;
  return (
    <div className="card p-4">
      <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">{title}</div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
              <th className="px-3 py-2 text-left font-medium">Option</th>
              {Array.from({ length: 10 }, (_, i) => <th key={i} className="px-2 py-2 text-right font-medium">R{i + 1}</th>)}
            </tr>
          </thead>
          <tbody>
            {opts.map(o => (
              <tr key={o.type} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--panel-2)]">
                <td className="px-3 py-2 font-medium">{o.name}</td>
                {[o.r1, o.r2, o.r3, o.r4, o.r5, o.r6, o.r7, o.r8, o.r9, o.r10].map((v, i) => (
                  <td key={i} className="px-2 py-2 text-right tabular-nums" style={{ color: i === 9 ? 'var(--gold)' : undefined }}>{fmt(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default async function ArtifactsPage() {
  const opts = await q<Opt>('SELECT * FROM artifact_options ORDER BY is_rate, name');
  const flat = opts.filter(o => !o.is_rate);
  const rate = opts.filter(o => o.is_rate);

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Artifact Engraving Options</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          The {opts.length} stats you can engrave onto an artifact socket, and the value each gives at engraving
          rank 1–10 (R10 = highest).
        </p>
      </div>

      <Table title="Flat bonuses" opts={flat} />
      <Table title="Percentage bonuses (basis points — divide by 100 for %)" opts={rate} />

      <p className="text-xs text-[var(--muted)]">
        Values are the raw engraving amounts from the client. Percentage options are stored as basis points, so a
        value of 11,000 corresponds to 110%.
      </p>
    </div>
  );
}
