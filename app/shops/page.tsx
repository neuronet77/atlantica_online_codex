'use client';
import { useEffect, useState, Suspense } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { DataTable, type Column } from '@/components/DataTable';
import { ItemIcon } from '@/components/ItemIcon';

type Row = { item_unique: number; price: number; name: string; item_type: string | null; grade: string | null; image_file: number | null; image_font: number | null };
type Meta = { stats: { catalog: string; n: number; min_price: number; max_price: number }[] };

const CATALOGS: Record<string, { label: string; blurb: string }> = {
  general: { label: 'General Merchant', blurb: 'Standard town-merchant stock — weapons, armor, potions, food, materials, books, scrolls and tools sold at NPC shops.' },
  housing: { label: 'Furniture Shop', blurb: 'Housing / furniture vendor stock — furniture, wallpaper, decorations and production facilities (farms, mines, lathes).' },
};

function fmtGold(n: number) { return n.toLocaleString('en-US') + ' g'; }

function Shops() {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [catalog, setCatalog] = useState(sp.get('catalog') === 'housing' ? 'housing' : 'general');
  const [qtext, setQtext] = useState(sp.get('q') || '');
  const [sort, setSort] = useState(sp.get('sort') || 'name');
  const [dir, setDir] = useState<'asc' | 'desc'>(sp.get('dir') === 'desc' ? 'desc' : 'asc');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => { fetch('/api/shops?meta=1').then(r => r.json()).then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (catalog !== 'general') p.set('catalog', catalog);
      if (qtext) p.set('q', qtext);
      if (sort !== 'name') p.set('sort', sort);
      if (dir !== 'asc') p.set('dir', dir);
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      const ap = new URLSearchParams(); ap.set('catalog', catalog); if (qtext) ap.set('q', qtext); ap.set('sort', sort); ap.set('dir', dir);
      setLoading(true);
      fetch('/api/shops?' + ap).then(r => r.json()).then(d => { setRows(d.rows || []); setTotal(d.total || 0); }).finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(t);
  }, [catalog, qtext, sort, dir, pathname, router]);

  const cols: Column<Row>[] = [
    { key: 'name', header: 'Item', render: r => (
      <span className="flex items-center gap-2.5">
        <ItemIcon file={r.image_file} font={r.image_font} size={32} />
        <span className="font-medium">{r.name}</span>
      </span>
    ) },
    { key: 'type', header: 'Type', render: r => r.item_type ? <span className="chip">{r.item_type}</span> : <span className="text-[var(--border)]">·</span> },
    { key: 'price', header: 'Buy price', align: 'right', render: r => <span style={{ color: 'var(--gold)' }}>{fmtGold(r.price)}</span> },
  ];

  const stat = meta?.stats.find(s => s.catalog === catalog);

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">NPC Shops</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          The client keeps NPC-buyable items in two shared catalogs (the game does not map stock to
          individual vendors). Prices are the NPC buy price in gold.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {Object.entries(CATALOGS).map(([key, c]) => {
            const s = meta?.stats.find(x => x.catalog === key);
            const active = catalog === key;
            return (
              <button key={key} onClick={() => setCatalog(key)}
                className={`rounded-lg border px-4 py-2 text-sm transition ${active ? 'border-[var(--accent)] text-[var(--text)]' : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'}`}
                style={active ? { background: 'color-mix(in srgb, var(--accent) 12%, transparent)' } : {}}>
                {c.label}{s ? <span className="ml-2 text-xs text-[var(--muted)]">{s.n}</span> : null}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-[var(--muted)]">{CATALOGS[catalog].blurb}</p>
        <div className="mt-4 flex flex-col gap-3">
          <input autoFocus value={qtext} onChange={e => setQtext(e.target.value)} placeholder="Search this catalog by item name…"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]" />
          <span className="text-sm text-[var(--muted)]">{loading ? 'searching…' : `${total.toLocaleString('en-US')} items`}{stat ? ` · ${fmtGold(stat.min_price)} – ${fmtGold(stat.max_price)}` : ''}</span>
        </div>
      </div>

      <div className="card p-2 sm:p-3">
        <DataTable columns={cols} rows={rows} rowKey={r => r.item_unique}
          rowHref={r => `/item/${r.item_unique}`}
          controlled={{ key: sort, dir, onChange: (k, d) => { setSort(k); setDir(d); } }}
          empty={loading ? 'Loading…' : 'No items match.'} />
      </div>
    </div>
  );
}

export default function ShopsPage() {
  return <Suspense fallback={<div className="card p-6 text-sm text-[var(--muted)]">Loading…</div>}><Shops /></Suspense>;
}
