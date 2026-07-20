'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ItemIcon } from '@/components/ItemIcon';

type Result = { id: number | string; name: string; sub: string | null; image_file?: number | null; image_font?: number | null; href: string };
type Group = { type: string; items: Result[] };

const DOT: Record<string, string> = { Items: 'var(--gold)', Monsters: '#ef476f', NPCs: 'var(--accent)', Quests: 'var(--accent)', Mercenaries: '#38e0c8', Maps: '#2a9d8f', Sets: '#c77dff' };

export function GlobalSearch() {
  const router = useRouter();
  const [term, setTerm] = useState('');
  const [groups, setGroups] = useState<Group[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (term.trim().length < 2) { setGroups([]); return; }
    const t = setTimeout(() => {
      setLoading(true);
      fetch('/api/search?q=' + encodeURIComponent(term))
        .then(r => r.json()).then(d => { setGroups(d.groups || []); setActive(0); setOpen(true); })
        .finally(() => setLoading(false));
    }, 160);
    return () => clearTimeout(t);
  }, [term]);

  // close on outside click
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const flat = groups.flatMap(g => g.items);
  const go = (href: string) => { setOpen(false); router.push(href); };

  const onKey = (e: React.KeyboardEvent) => {
    if (!open || !flat.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, flat.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (flat[active]) go(flat[active].href); }
    else if (e.key === 'Escape') setOpen(false);
  };

  let idx = -1;
  return (
    <div ref={boxRef} className="relative mx-auto mt-5 max-w-xl text-left">
      <input
        value={term} onChange={e => setTerm(e.target.value)} onKeyDown={onKey} onFocus={() => term.length >= 2 && setOpen(true)}
        placeholder="Search everything — items, monsters, NPCs, quests, mercs, maps, sets…"
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-[15px] outline-none focus:border-[var(--accent)]" />

      {open && (loading || flat.length > 0 || term.trim().length >= 2) && (
        <div className="absolute z-40 mt-2 max-h-[60vh] w-full overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--panel)] p-1 shadow-xl">
          {flat.length === 0 ? (
            <div className="px-3 py-3 text-sm text-[var(--muted)]">{loading ? 'Searching…' : 'No matches.'}</div>
          ) : groups.map(g => (
            <div key={g.type} className="py-1">
              <div className="px-3 py-1 text-[11px] uppercase tracking-wide text-[var(--muted)]">{g.type}</div>
              {g.items.map(r => {
                idx++; const i = idx; const isActive = i === active;
                return (
                  <button key={g.type + r.id} onMouseEnter={() => setActive(i)} onClick={() => go(r.href)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${isActive ? 'bg-[var(--panel-2)]' : ''}`}>
                    {g.type === 'Items'
                      ? <ItemIcon file={r.image_file ?? null} font={r.image_font ?? null} size={24} />
                      : <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: DOT[g.type] || 'var(--muted)' }} />}
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
                    {r.sub && <span className="shrink-0 text-xs text-[var(--muted)]">{r.sub}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
