'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { ItemIcon } from '@/components/ItemIcon';
import { DataTable, type Column } from '@/components/DataTable';

type Row = { unique_id: number; name: string; item_type: string | null; grade: string | null; description: string | null; image_file: number | null; image_font: number | null; craftable: number; dropped: number };
type Meta = { types: { item_type: string; c: number }[]; grades: { grade: string; c: number }[]; stats: { total: number } };

const GRADE_COLOR: Record<string, string> = { NORMAL: '#8d99ae', HIGH: '#5b8cff', RARE: '#e9c46a', LUXURY: '#ef8354', LEGEND: '#ef476f' };

function Items() {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [qtext, setQtext] = useState(sp.get('q') || '');
  const [type, setType] = useState(sp.get('type') || '');
  const [grade, setGrade] = useState(sp.get('grade') || '');
  const [craftable, setCraftable] = useState(sp.get('craftable') === '1');
  const [dropped, setDropped] = useState(sp.get('dropped') === '1');
  const [sort, setSort] = useState(sp.get('sort') || 'name');
  const [dir, setDir] = useState<'asc' | 'desc'>(sp.get('dir') === 'desc' ? 'desc' : 'asc');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => { fetch('/api/items?meta=1').then(r => r.json()).then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (qtext) p.set('q', qtext);
      if (type) p.set('type', type);
      if (grade) p.set('grade', grade);
      if (craftable) p.set('craftable', '1');
      if (dropped) p.set('dropped', '1');
      if (sort !== 'name') p.set('sort', sort);
      if (dir !== 'asc') p.set('dir', dir);
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });

      const ap = new URLSearchParams(p); ap.set('limit', '200'); ap.set('sort', sort); ap.set('dir', dir);
      setLoading(true);
      fetch('/api/items?' + ap).then(r => r.json()).then(d => { setRows(d.rows || []); setTotal(d.total || 0); }).finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(t);
  }, [qtext, type, grade, craftable, dropped, sort, dir, pathname, router]);

  const cols: Column<Row>[] = [
    { key: 'icon', header: '', sortable: false, width: '48px', render: r => <ItemIcon file={r.image_file} font={r.image_font} size={36} /> },
    { key: 'name', header: 'Name', render: r => <span><span className="font-medium">{r.name}</span> <span className="text-xs text-[var(--muted)]">#{r.unique_id}</span></span> },
    { key: 'item_type', header: 'Type', render: r => <span className="text-[var(--muted)]">{r.item_type || '—'}</span> },
    { key: 'grade', header: 'Grade', render: r => r.grade ? <span className="rounded px-2 py-0.5 text-xs font-semibold" style={{ background: (GRADE_COLOR[r.grade] || '#8d99ae') + '22', color: GRADE_COLOR[r.grade] || '#8d99ae' }}>{r.grade.toLowerCase()}</span> : '—' },
    { key: 'craftable', header: 'Craft', align: 'center', sortable: false, render: r => r.craftable ? <span style={{ color: '#2a9d8f' }}>✓</span> : <span className="text-[var(--border)]">·</span> },
    { key: 'dropped', header: 'Drops', align: 'center', sortable: false, render: r => r.dropped ? <span style={{ color: 'var(--gold)' }}>✓</span> : <span className="text-[var(--border)]">·</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Search {meta ? meta.stats.total.toLocaleString('en-US') : ''} items</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">type · grade · craftable · dropped — click a column to sort</p>
        <div className="mt-4 flex flex-col gap-3">
          <input autoFocus value={qtext} onChange={e => setQtext(e.target.value)} placeholder="Search items… (name or unique id)"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]" />
          <div className="flex flex-wrap items-center gap-2">
            <select value={type} onChange={e => setType(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
              <option value="">All types</option>
              {meta?.types.map(t => <option key={t.item_type} value={t.item_type}>{t.item_type} ({t.c})</option>)}
            </select>
            <select value={grade} onChange={e => setGrade(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
              <option value="">All grades</option>
              {meta?.grades.map(g => <option key={g.grade} value={g.grade}>{g.grade} ({g.c})</option>)}
            </select>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--muted)]"><input type="checkbox" checked={craftable} onChange={e => setCraftable(e.target.checked)} /> Craftable</label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--muted)]"><input type="checkbox" checked={dropped} onChange={e => setDropped(e.target.checked)} /> Dropped</label>
            <span className="ml-auto text-sm text-[var(--muted)]">{loading ? 'searching…' : `${total.toLocaleString('en-US')} results`}{rows.length < total ? ` · showing ${rows.length}` : ''}</span>
          </div>
        </div>
      </div>

      <div className="card p-2 sm:p-3">
        <DataTable columns={cols} rows={rows} rowKey={r => r.unique_id} rowHref={r => `/item/${r.unique_id}`}
          controlled={{ key: sort, dir, onChange: (k, d) => { setSort(k); setDir(d); } }}
          empty={loading ? 'Loading…' : 'No items match.'} />
      </div>
    </div>
  );
}

export default function ItemsPage() {
  return <Suspense fallback={<div className="card p-6 text-sm text-[var(--muted)]">Loading…</div>}><Items /></Suspense>;
}
