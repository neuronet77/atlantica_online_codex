'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { DataTable, type Column } from '@/components/DataTable';

type Row = { kind_id: number; name: string; class: string; synastry: string | null; level: number | null; grade: number; min_ap: number; max_ap: number; ac: number; magic_def: number };
type Grade = { grade: number; enhance_gold: number; compose_exp: number; transfer_num: number; seal_num: number; material: string | null };
type Meta = { stats: { total: number }; classes: { class: string; n: number }[]; grades: Grade[] };

function big(n: number) {
  if (n >= 1e9) return (n / 1e9).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'B';
  if (n >= 1e6) return (n / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'M';
  if (n >= 1e3) return (n / 1e3).toLocaleString('en-US', { maximumFractionDigits: 0 }) + 'K';
  return n.toLocaleString('en-US');
}

function Mercs() {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [qtext, setQtext] = useState(sp.get('q') || '');
  const [cls, setCls] = useState(sp.get('class') || '');
  const [sort, setSort] = useState(sp.get('sort') || 'level');
  const [dir, setDir] = useState<'asc' | 'desc'>(sp.get('dir') === 'asc' ? 'asc' : 'desc');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => { fetch('/api/mercs?meta=1').then(r => r.json()).then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (qtext) p.set('q', qtext);
      if (cls) p.set('class', cls);
      if (sort !== 'level') p.set('sort', sort);
      if (dir !== 'desc') p.set('dir', dir);
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      const ap = new URLSearchParams(); if (qtext) ap.set('q', qtext); if (cls) ap.set('class', cls); ap.set('sort', sort); ap.set('dir', dir); ap.set('limit', '250');
      setLoading(true);
      fetch('/api/mercs?' + ap).then(r => r.json()).then(d => { setRows(d.rows || []); setTotal(d.total || 0); }).finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(t);
  }, [qtext, cls, sort, dir, pathname, router]);

  const cols: Column<Row>[] = [
    { key: 'name', header: 'Mercenary', render: r => <span className="font-medium">{r.name}</span> },
    { key: 'class', header: 'Class', sortable: false, render: r => <span className="flex flex-wrap items-center gap-1"><span className="chip" style={{ color: 'var(--accent)' }}>{r.class}</span>{r.synastry && r.synastry !== 'HUMAN' ? <span className="chip">{r.synastry.toLowerCase()}</span> : null}</span> },
    { key: 'level', header: 'Lv', align: 'right', render: r => r.level ?? '—' },
    { key: 'grade', header: 'Grade', align: 'right', render: r => <span style={{ color: 'var(--gold)' }}>{r.grade}</span> },
    { key: 'attack', header: 'Attack', align: 'right', render: r => <span className="tabular-nums">{r.min_ap.toLocaleString('en-US')}–{r.max_ap.toLocaleString('en-US')}</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Mercenaries</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">The recruitable units that fill your formation{meta ? ` · ${meta.stats.total.toLocaleString('en-US')} mercenaries across ${meta.classes.length} classes` : ''}</p>
        <div className="mt-4 flex flex-col gap-3">
          <input autoFocus value={qtext} onChange={e => setQtext(e.target.value)} placeholder="Search mercenaries by name…"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]" />
          <div className="flex flex-wrap items-center gap-2">
            <select value={cls} onChange={e => setCls(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
              <option value="">All classes</option>
              {(meta?.classes || []).map(c => <option key={c.class} value={c.class}>{c.class} ({c.n})</option>)}
            </select>
            <span className="ml-auto text-sm text-[var(--muted)]">{loading ? 'searching…' : `${total.toLocaleString('en-US')} results`}{rows.length < total ? ` · showing ${rows.length}` : ''}</span>
          </div>
        </div>
      </div>

      <div className="card p-2 sm:p-3">
        <DataTable columns={cols} rows={rows} rowKey={r => r.kind_id}
          rowHref={r => `/merc/${r.kind_id}`}
          controlled={{ key: sort, dir, onChange: (k, d) => { setSort(k); setDir(d); } }}
          empty={loading ? 'Loading…' : 'No mercenaries match.'} />
      </div>

      {meta && meta.grades?.length > 0 && (
        <details className="card p-4">
          <summary className="cursor-pointer text-sm font-medium">Grade-up costs <span className="text-[var(--muted)]">— gold to enhance, EXP to compose, and {meta.grades[0]?.material || 'material'} to transfer / seal at each grade</span></summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                  <th className="px-3 py-2 text-left font-medium">Grade</th>
                  <th className="px-3 py-2 text-right font-medium">Enhance (gold)</th>
                  <th className="px-3 py-2 text-right font-medium">Compose (EXP)</th>
                  <th className="px-3 py-2 text-right font-medium">Transfer</th>
                  <th className="px-3 py-2 text-right font-medium">Seal</th>
                </tr>
              </thead>
              <tbody>
                {meta.grades.map(g => (
                  <tr key={g.grade} className="border-b border-[var(--border)] last:border-0">
                    <td className="px-3 py-2 font-medium">{g.grade}</td>
                    <td className="px-3 py-2 text-right tabular-nums" style={{ color: 'var(--gold)' }}>{big(g.enhance_gold)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{big(g.compose_exp)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--muted)]">{g.transfer_num ? `×${g.transfer_num.toLocaleString('en-US')}` : '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--muted)]">{g.seal_num ? `×${g.seal_num.toLocaleString('en-US')}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

export default function MercsPage() {
  return <Suspense fallback={<div className="card p-6 text-sm text-[var(--muted)]">Loading…</div>}><Mercs /></Suspense>;
}
