'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { DataTable, type Column } from '@/components/DataTable';

type Row = { npc_char: string; kind_id: number | null; name: string; is_quest: number; is_shop: number; quest_count: number };
type Meta = { stats: { total: number; quest: number; shop: number } };

function NPCs() {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [qtext, setQtext] = useState(sp.get('q') || '');
  const [fn, setFn] = useState(sp.get('fn') || '');
  const [sort, setSort] = useState(sp.get('sort') || 'name');
  const [dir, setDir] = useState<'asc' | 'desc'>(sp.get('dir') === 'desc' ? 'desc' : 'asc');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => { fetch('/api/npcs?meta=1').then(r => r.json()).then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (qtext) p.set('q', qtext);
      if (fn) p.set('fn', fn);
      if (sort !== 'name') p.set('sort', sort);
      if (dir !== 'asc') p.set('dir', dir);
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      const ap = new URLSearchParams(p); ap.set('limit', '200'); ap.set('sort', sort); ap.set('dir', dir);
      setLoading(true);
      fetch('/api/npcs?' + ap).then(r => r.json()).then(d => { setRows(d.rows || []); setTotal(d.total || 0); }).finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(t);
  }, [qtext, fn, sort, dir, pathname, router]);

  const cols: Column<Row>[] = [
    { key: 'name', header: 'NPC', render: r => <span className="font-medium">{r.name}</span> },
    { key: 'function', header: 'Function', sortable: false, render: r => (
      <span className="flex flex-wrap gap-1">
        {r.is_quest ? <span className="chip" style={{ color: 'var(--accent)' }}>quest-giver</span> : null}
        {r.is_shop ? <span className="chip" style={{ color: 'var(--gold)' }}>shop / exchange</span> : null}
        {!r.is_quest && !r.is_shop ? <span className="text-[var(--muted)]">town NPC</span> : null}
      </span>
    ) },
    { key: 'quest_count', header: 'Quests', align: 'right', render: r => r.quest_count || <span className="text-[var(--border)]">·</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Search {meta ? meta.stats.total.toLocaleString('en-US') : ''} NPCs</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Non-monster NPCs — quest-givers, shops/exchange, and town NPCs{meta ? ` · ${meta.stats.quest} quest-givers · ${meta.stats.shop} shops` : ''}</p>
        <div className="mt-4 flex flex-col gap-3">
          <input autoFocus value={qtext} onChange={e => setQtext(e.target.value)} placeholder="Search NPCs by name…"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]" />
          <div className="flex flex-wrap items-center gap-2">
            <select value={fn} onChange={e => setFn(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
              <option value="">All functions</option>
              <option value="quest">Quest-givers</option>
              <option value="shop">Shops / exchange</option>
            </select>
            <span className="ml-auto text-sm text-[var(--muted)]">{loading ? 'searching…' : `${total.toLocaleString('en-US')} results`}{rows.length < total ? ` · showing ${rows.length}` : ''}</span>
          </div>
        </div>
      </div>

      <div className="card p-2 sm:p-3">
        <DataTable columns={cols} rows={rows} rowKey={r => r.npc_char}
          rowHref={r => `/npc/${encodeURIComponent(r.npc_char)}`}
          controlled={{ key: sort, dir, onChange: (k, d) => { setSort(k); setDir(d); } }}
          empty={loading ? 'Loading…' : 'No NPCs match.'} />
      </div>
    </div>
  );
}

export default function NPCsPage() {
  return <Suspense fallback={<div className="card p-6 text-sm text-[var(--muted)]">Loading…</div>}><NPCs /></Suspense>;
}
