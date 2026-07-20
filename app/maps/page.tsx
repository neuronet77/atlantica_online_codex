'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { DataTable, type Column } from '@/components/DataTable';

type Row = { map_index: number; name: string | null; category: string | null; monster_count: number; npc_count: number; lo: number | null; hi: number | null };
type Meta = { stats: { maps: number; with_monsters: number; with_npcs: number }; cats: { category: string; n: number }[] };

function levelRange(lo: number | null, hi: number | null) {
  if (lo == null) return '—';
  return lo === hi ? `Lv ${lo}` : `Lv ${lo}–${hi}`;
}
const CAT_COLOR: Record<string, string> = { Town: 'var(--accent)', Region: 'var(--gold)', Dungeon: '#c77dff', Field: '#2a9d8f', Arena: '#ef476f', Housing: '#8d99ae' };

function Maps() {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [qtext, setQtext] = useState(sp.get('q') || '');
  const [cat, setCat] = useState(sp.get('cat') || '');
  const [sort, setSort] = useState(sp.get('sort') || 'monster_count');
  const [dir, setDir] = useState<'asc' | 'desc'>(sp.get('dir') === 'asc' ? 'asc' : 'desc');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => { fetch('/api/maps?meta=1').then(r => r.json()).then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (qtext) p.set('q', qtext);
      if (cat) p.set('cat', cat);
      if (sort !== 'monster_count') p.set('sort', sort);
      if (dir !== 'desc') p.set('dir', dir);
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      const ap = new URLSearchParams(); if (qtext) ap.set('q', qtext); if (cat) ap.set('cat', cat); ap.set('sort', sort); ap.set('dir', dir);
      setLoading(true);
      fetch('/api/maps?' + ap).then(r => r.json()).then(d => { setRows(d.rows || []); setTotal(d.total || 0); }).finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(t);
  }, [qtext, cat, sort, dir, pathname, router]);

  const cols: Column<Row>[] = [
    { key: 'name', header: 'Map', render: r => <span className="font-medium">{r.name || `Map #${r.map_index}`}</span> },
    { key: 'category', header: 'Type', sortable: false, render: r => r.category ? <span className="chip" style={{ color: CAT_COLOR[r.category] || 'var(--muted)' }}>{r.category}</span> : <span className="text-[var(--border)]">·</span> },
    { key: 'level', header: 'Monster levels', render: r => <span className="text-[var(--muted)]">{levelRange(r.lo, r.hi)}</span> },
    { key: 'monster_count', header: 'Monsters', align: 'right', render: r => r.monster_count || <span className="text-[var(--border)]">·</span> },
    { key: 'npc_count', header: 'NPCs', align: 'right', render: r => r.npc_count || <span className="text-[var(--border)]">·</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Maps</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Fields and dungeons with recorded spawns — what monsters and NPCs you&apos;ll find there, and the level range
          {meta ? ` · ${meta.stats.maps} maps · ${meta.stats.with_monsters} with monsters · ${meta.stats.with_npcs} with NPCs` : ''}
        </p>
        <div className="mt-4 flex flex-col gap-3">
          <input autoFocus value={qtext} onChange={e => setQtext(e.target.value)} placeholder="Search maps by name…"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]" />
          <div className="flex flex-wrap items-center gap-2">
            <select value={cat} onChange={e => setCat(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
              <option value="">All types</option>
              {(meta?.cats || []).map(c => <option key={c.category} value={c.category}>{c.category} ({c.n})</option>)}
            </select>
            <span className="ml-auto text-sm text-[var(--muted)]">{loading ? 'searching…' : `${total.toLocaleString('en-US')} maps`}</span>
          </div>
        </div>
      </div>

      <div className="card p-2 sm:p-3">
        <DataTable columns={cols} rows={rows} rowKey={r => r.map_index}
          rowHref={r => `/map/${r.map_index}`}
          controlled={{ key: sort, dir, onChange: (k, d) => { setSort(k); setDir(d); } }}
          empty={loading ? 'Loading…' : 'No maps match.'} />
      </div>
    </div>
  );
}

export default function MapsPage() {
  return <Suspense fallback={<div className="card p-6 text-sm text-[var(--muted)]">Loading…</div>}><Maps /></Suspense>;
}
