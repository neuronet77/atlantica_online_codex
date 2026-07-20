'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { DataTable, type Column } from '@/components/DataTable';

type Row = { quest_unique: number; file_code: string; title: string | null; category: string | null; accept_level: number; prev_quest: number; next_count: number; npc: string | null; quest_type: string | null };
type Meta = { regions: { file_code: string; c: number }[]; types: { quest_type: string; c: number }[]; npcs: { npc: string; c: number }[]; stats: { total: number; minL: number; maxL: number } };

function LevelBadge({ n }: { n: number }) {
  const color = n >= 100 ? '#ef476f' : n >= 60 ? '#e9c46a' : n >= 30 ? '#5b8cff' : '#2a9d8f';
  return <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: color + '22', color }}>Lv {n}</span>;
}

function Quests() {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [qtext, setQtext] = useState(sp.get('q') || '');
  const [region, setRegion] = useState(sp.get('region') || '');
  const [npc, setNpc] = useState(sp.get('npc') || '');
  const [type, setType] = useState(sp.get('type') || '');
  const [levelMin, setLevelMin] = useState(sp.get('lmin') || '');
  const [levelMax, setLevelMax] = useState(sp.get('lmax') || '');
  const [chainsOnly, setChainsOnly] = useState(sp.get('chains') === '1');
  const [sort, setSort] = useState(sp.get('sort') || 'accept_level');
  const [dir, setDir] = useState<'asc' | 'desc'>(sp.get('dir') === 'desc' ? 'desc' : 'asc');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => { fetch('/api/meta').then(r => r.json()).then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (qtext) p.set('q', qtext);
      if (region) p.set('region', region);
      if (npc) p.set('npc', npc);
      if (type) p.set('type', type);
      if (levelMin) p.set('lmin', levelMin);
      if (levelMax) p.set('lmax', levelMax);
      if (chainsOnly) p.set('chains', '1');
      if (sort !== 'accept_level') p.set('sort', sort);
      if (dir !== 'asc') p.set('dir', dir);
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });

      const ap = new URLSearchParams(p); ap.set('limit', '150'); ap.set('sort', sort); ap.set('dir', dir);
      if (levelMin) ap.set('levelMin', levelMin); if (levelMax) ap.set('levelMax', levelMax);
      setLoading(true);
      fetch('/api/quests?' + ap).then(r => r.json()).then(d => { setRows(d.rows || []); setTotal(d.total || 0); }).finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(t);
  }, [qtext, region, npc, type, levelMin, levelMax, chainsOnly, sort, dir, pathname, router]);

  const cols: Column<Row>[] = [
    { key: 'accept_level', header: 'Level', render: r => <LevelBadge n={r.accept_level} /> },
    { key: 'title', header: 'Quest', render: r => <span><span className="font-medium">{r.title || `Quest ${r.quest_unique}`}</span>{r.category ? <span className="ml-2 text-xs text-[var(--muted)]">{r.category}</span> : null}</span> },
    { key: 'quest_type', header: 'Type', render: r => <span className="text-[var(--muted)]">{r.quest_type || '—'}</span> },
    { key: 'npc', header: 'NPC', render: r => r.npc ? <span style={{ color: 'var(--gold)' }}>{r.npc}</span> : '—' },
    { key: 'chain', header: 'Chain', sortable: false, render: r => <span className="flex gap-1 text-xs">{r.prev_quest > 0 && <span className="chip" style={{ color: 'var(--gold)' }}>prereq</span>}{r.next_count > 0 && <span className="chip" style={{ color: 'var(--accent)' }}>{r.next_count}→</span>}{r.prev_quest === 0 && r.next_count === 0 ? '—' : ''}</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Search {meta ? meta.stats.total.toLocaleString('en-US') : ''} quests</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">name · category · region · NPC · levels {meta?.stats.minL}–{meta?.stats.maxL} · click a column to sort</p>
        <div className="mt-4 flex flex-col gap-3">
          <input autoFocus value={qtext} onChange={e => setQtext(e.target.value)} placeholder="Search quests… (e.g. Antillia, Atlantis, 39974)"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]" />
          <div className="flex flex-wrap items-center gap-2">
            <select value={type} onChange={e => setType(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
              <option value="">All types</option>
              {meta?.types.map(t => <option key={t.quest_type} value={t.quest_type}>{t.quest_type} ({t.c})</option>)}
            </select>
            <input list="npc-list" value={npc} onChange={e => setNpc(e.target.value)} placeholder={`NPC — type to search (${meta?.npcs.length ?? 0})`}
              className="w-[240px] rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
            <datalist id="npc-list">{meta?.npcs.map(n => <option key={n.npc} value={n.npc}>{n.c} quest{n.c > 1 ? 's' : ''}</option>)}</datalist>
            {npc && <button onClick={() => setNpc('')} className="text-xs text-[var(--muted)] hover:text-[var(--text)]">clear NPC ✕</button>}
            <select value={region} onChange={e => setRegion(e.target.value)} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm">
              <option value="">All regions ({meta?.regions.length ?? 0})</option>
              {meta?.regions.map(r => <option key={r.file_code} value={r.file_code}>{r.file_code} ({r.c})</option>)}
            </select>
            <input value={levelMin} onChange={e => setLevelMin(e.target.value.replace(/\D/g, ''))} placeholder="Lv min" className="w-20 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
            <input value={levelMax} onChange={e => setLevelMax(e.target.value.replace(/\D/g, ''))} placeholder="Lv max" className="w-20 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--muted)]"><input type="checkbox" checked={chainsOnly} onChange={e => setChainsOnly(e.target.checked)} /> Chained only</label>
            <span className="ml-auto text-sm text-[var(--muted)]">{loading ? 'searching…' : `${total.toLocaleString('en-US')} results`}{rows.length < total ? ` · showing ${rows.length}` : ''}</span>
          </div>
        </div>
      </div>

      <div className="card p-2 sm:p-3">
        <DataTable columns={cols} rows={rows} rowKey={r => r.quest_unique} rowHref={r => `/quest/${r.quest_unique}`}
          controlled={{ key: sort, dir, onChange: (k, d) => { setSort(k); setDir(d); } }}
          empty={loading ? 'Loading…' : 'No quests match.'} />
      </div>
    </div>
  );
}

export default function QuestsPage() {
  return <Suspense fallback={<div className="card p-6 text-sm text-[var(--muted)]">Loading…</div>}><Quests /></Suspense>;
}
