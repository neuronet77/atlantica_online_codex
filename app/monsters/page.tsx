'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { DataTable, type Column } from '@/components/DataTable';

type Row = { kind_id: number; name: string; level: number | null; type: string | null; difficulty: string | null; phys_def: number | null; magic_def: number | null; vit: number | null; drop_count: number };
type Meta = { types: { type: string; c: number }[]; diffs: { difficulty: string; c: number }[]; stats: { total: number; withDrops: number } };

function LevelBadge({ n }: { n: number | null }) {
  if (n == null) return <span className="text-[var(--muted)]">—</span>;
  const c = n >= 130 ? '#ef476f' : n >= 80 ? '#e9c46a' : n >= 40 ? '#5b8cff' : '#2a9d8f';
  return <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: c + '22', color: c }}>Lv {n}</span>;
}

function Monsters() {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [qtext, setQtext] = useState(sp.get('q') || '');
  const [type, setType] = useState(sp.get('type') || '');
  const [difficulty, setDifficulty] = useState(sp.get('difficulty') || '');
  const [dropsOnly, setDropsOnly] = useState(sp.get('drops') === '1');
  const [levelMin, setLevelMin] = useState(sp.get('lmin') || '');
  const [levelMax, setLevelMax] = useState(sp.get('lmax') || '');
  const [sort, setSort] = useState(sp.get('sort') || 'level');
  const [dir, setDir] = useState<'asc' | 'desc'>(sp.get('dir') === 'desc' ? 'desc' : 'asc');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => { fetch('/api/monsters?meta=1').then(r => r.json()).then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (qtext) p.set('q', qtext);
      if (type) p.set('type', type);
      if (difficulty) p.set('difficulty', difficulty);
      if (dropsOnly) p.set('drops', '1');
      if (levelMin) p.set('lmin', levelMin);
      if (levelMax) p.set('lmax', levelMax);
      if (sort !== 'level') p.set('sort', sort);
      if (dir !== 'asc') p.set('dir', dir);
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });

      const ap = new URLSearchParams(p); ap.set('limit', '200'); ap.set('sort', sort); ap.set('dir', dir);
      if (levelMin) ap.set('levelMin', levelMin); if (levelMax) ap.set('levelMax', levelMax);
      setLoading(true);
      fetch('/api/monsters?' + ap).then(r => r.json()).then(d => { setRows(d.rows || []); setTotal(d.total || 0); }).finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(t);
  }, [qtext, type, difficulty, dropsOnly, levelMin, levelMax, sort, dir, pathname, router]);

  const cols: Column<Row>[] = [
    { key: 'name', header: 'Monster', render: r => <span className="font-medium">{r.name}</span> },
    { key: 'level', header: 'Level', render: r => <LevelBadge n={r.level} /> },
    { key: 'type', header: 'Type', render: r => <span className="text-[var(--muted)]">{(r.type || '—').replace(/^SYN_/, '')}</span> },
    { key: 'phys_def', header: 'P.Def', align: 'right', render: r => r.phys_def == null ? '—' : <span style={{ color: r.phys_def < 0 ? '#2a9d8f' : undefined }}>{r.phys_def.toLocaleString('en-US')}</span> },
    { key: 'magic_def', header: 'M.Def', align: 'right', render: r => r.magic_def == null ? '—' : <span style={{ color: r.magic_def < 0 ? '#2a9d8f' : undefined }}>{r.magic_def.toLocaleString('en-US')}</span> },
    { key: 'vit', header: 'VIT', align: 'right', render: r => r.vit?.toLocaleString('en-US') ?? '—' },
    { key: 'drop_count', header: 'Drops', align: 'right', render: r => r.drop_count || <span className="text-[var(--border)]">·</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Search {meta ? meta.stats.total.toLocaleString('en-US') : ''} monsters</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">{meta ? `${meta.stats.withDrops.toLocaleString('en-US')} have drops` : ''} · level · defense · negative M.Def = weak to magic · click a column to sort</p>
        <div className="mt-4 flex flex-col gap-3">
          <input autoFocus value={qtext} onChange={e => setQtext(e.target.value)} placeholder="Search monsters… (name or kind id)"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]" />
          <div className="flex flex-wrap items-center gap-2">
            <select value={type} onChange={e => setType(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
              <option value="">All types</option>
              {meta?.types.map(t => <option key={t.type} value={t.type}>{t.type.replace(/^SYN_/, '')} ({t.c})</option>)}
            </select>
            <select value={difficulty} onChange={e => setDifficulty(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
              <option value="">All difficulties</option>
              {meta?.diffs.map(d => <option key={d.difficulty} value={d.difficulty}>{d.difficulty} ({d.c})</option>)}
            </select>
            <input value={levelMin} onChange={e => setLevelMin(e.target.value.replace(/\D/g, ''))} placeholder="Lv min" className="w-20 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
            <input value={levelMax} onChange={e => setLevelMax(e.target.value.replace(/\D/g, ''))} placeholder="Lv max" className="w-20 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--muted)]"><input type="checkbox" checked={dropsOnly} onChange={e => setDropsOnly(e.target.checked)} /> Has drops</label>
            <span className="ml-auto text-sm text-[var(--muted)]">{loading ? 'searching…' : `${total.toLocaleString('en-US')} results`}{rows.length < total ? ` · showing ${rows.length}` : ''}</span>
          </div>
        </div>
      </div>

      <div className="card p-2 sm:p-3">
        <DataTable columns={cols} rows={rows} rowKey={r => r.kind_id} rowHref={r => `/monster/${r.kind_id}`}
          controlled={{ key: sort, dir, onChange: (k, d) => { setSort(k); setDir(d); } }}
          empty={loading ? 'Loading…' : 'No monsters match.'} />
      </div>
    </div>
  );
}

export default function MonstersPage() {
  return <Suspense fallback={<div className="card p-6 text-sm text-[var(--muted)]">Loading…</div>}><Monsters /></Suspense>;
}
