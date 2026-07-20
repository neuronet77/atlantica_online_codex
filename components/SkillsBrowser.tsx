'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { DataTable, type Column } from '@/components/DataTable';

type Row = { id: number; skill_class: string; name: string; description: string | null; category: string | null; element: string | null; target: string | null; shape: string | null; ap_cost: number; cooltime: number; d_hp: number };
type Meta = { classes: { skill_class: string; c: number }[]; elements: { element: string; c: number }[]; targets: { target: string; c: number }[]; shapes: { shape: string; c: number }[] };

const ELEMENT_COLOR: Record<string, string> = { FLAME: '#ef476f', FIRE: '#ef476f', FROST: '#5b8cff', THUNDER: '#e9c46a', POISON: '#9b5de5', VICE: '#8d99ae', DEVINE: '#f4d35e', NORMAL: '#8d99ae' };
const PAGES = [{ cls: 'MAGIC', slug: 'magic', label: 'Magic Skills' }, { cls: 'CRAFT', slug: 'craft', label: 'Craft Skills' }];

function Dot({ el }: { el: string | null }) {
  const c = (el && ELEMENT_COLOR[el]) || '#39415a';
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c }} title={el || ''} />;
}

export function SkillsBrowser({ cls }: { cls: string }) {
  const router = useRouter(); const pathname = usePathname(); const sp = useSearchParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [qtext, setQtext] = useState(sp.get('q') || '');
  const [element, setElement] = useState(sp.get('element') || '');
  const [target, setTarget] = useState(sp.get('target') || '');
  const [shape, setShape] = useState(sp.get('shape') || '');
  const [dmgOnly, setDmgOnly] = useState(sp.get('dmg') === '1');
  const [sort, setSort] = useState(sp.get('sort') || 'name');
  const [dir, setDir] = useState<'asc' | 'desc'>(sp.get('dir') === 'desc' ? 'desc' : 'asc');
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => { fetch('/api/skills?meta=1').then(r => r.json()).then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (qtext) p.set('q', qtext);
      if (cls === 'MAGIC' && element) p.set('element', element);
      if (cls === 'MAGIC' && target) p.set('target', target);
      if (cls === 'MAGIC' && shape) p.set('shape', shape);
      if (cls === 'MAGIC' && dmgOnly) p.set('dmg', '1');
      if (sort !== 'name') p.set('sort', sort);
      if (dir !== 'asc') p.set('dir', dir);
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });   // keep filters in the URL for back/forward

      const ap = new URLSearchParams(p); ap.set('class', cls); ap.set('limit', '500'); if (!ap.get('sort')) ap.set('sort', sort); ap.set('dir', dir);
      setLoading(true);
      fetch('/api/skills?' + ap).then(r => r.json()).then(d => { setRows(d.rows || []); setTotal(d.total || 0); }).finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(t);
  }, [qtext, element, target, shape, dmgOnly, sort, dir, cls, pathname, router]);

  const classCount = (k: string) => meta?.classes.find(c => c.skill_class === k)?.c ?? '';
  const label = PAGES.find(p => p.cls === cls)?.label || 'Skills';

  const magicCols: Column<Row>[] = [
    { key: 'name', header: 'Skill', render: r => <span className="font-medium">{r.name}</span> },
    { key: 'category', header: 'Source', render: r => <span className="text-[var(--muted)]">{r.category || '—'}</span> },
    { key: 'description', header: 'Description', sortable: false, render: r => <span className="text-[var(--muted)]">{r.description || '—'}</span> },
  ];
  const craftCols: Column<Row>[] = [
    { key: 'name', header: 'Skill', render: r => <span className="font-medium">{r.name}</span> },
    { key: 'category', header: 'Category', render: r => <span className="text-[var(--muted)]">{r.category || '—'}</span> },
    { key: 'description', header: 'Notes', sortable: false, render: r => <span className="text-[var(--muted)]">{r.description || '—'}</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">{label} <span className="text-sm font-normal text-[var(--muted)]">{classCount(cls)}</span></h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {cls === 'MAGIC' ? 'Combat magic — element, target, shape, AP, cooldown, damage.' : cls === 'CRAFT' ? 'Crafting professions — the weapon/armor/consumable trades.' : 'Life skills — cooking, fishing, and medicine.'}
        </p>

        <div className="mt-4 flex flex-col gap-3">
          <input autoFocus value={qtext} onChange={e => setQtext(e.target.value)} placeholder={`Search ${label.toLowerCase()}…`}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]" />
          <div className="text-sm text-[var(--muted)]">{loading ? 'searching…' : `${total.toLocaleString('en-US')} ${label.toLowerCase()}`}{rows.length < total ? ` · showing ${rows.length}` : ''}</div>
        </div>
      </div>

      <div className="card p-2 sm:p-3">
        <DataTable columns={cls === 'MAGIC' ? magicCols : craftCols} rows={rows} rowKey={r => r.id} rowHref={r => `/skill/${r.id}`}
          controlled={{ key: sort, dir, onChange: (k, d) => { setSort(k); setDir(d); } }}
          empty={loading ? 'Loading…' : 'No skills match.'} />
      </div>
    </div>
  );
}
