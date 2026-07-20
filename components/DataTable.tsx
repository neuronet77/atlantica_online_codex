'use client';
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';

export type Column<T> = {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;                       // default true when `sort` is provided
  render: (row: T) => ReactNode;
  sort?: (row: T) => string | number | null | undefined;
  width?: string;
};

// Generic sortable table. Uncontrolled = client-side sort (detail lists). Controlled = server-side sort (index pages).
export function DataTable<T>({ columns, rows, initialSort, initialDir = 'asc', limit, rowKey, rowHref, empty, controlled }: {
  columns: Column<T>[];
  rows: T[];
  initialSort?: string;
  initialDir?: 'asc' | 'desc';
  limit?: number;
  rowKey: (row: T, i: number) => string | number;
  rowHref?: (row: T) => string | undefined;
  empty?: string;
  controlled?: { key?: string; dir: 'asc' | 'desc'; onChange: (key: string, dir: 'asc' | 'desc') => void };
}) {
  const router = useRouter();
  const [localKey, setLocalKey] = useState(initialSort);
  const [localDir, setLocalDir] = useState<'asc' | 'desc'>(initialDir);
  const [open, setOpen] = useState(false);
  const sortKey = controlled ? controlled.key : localKey;
  const dir = controlled ? controlled.dir : localDir;

  let sorted = rows;
  if (!controlled) {                                   // client-side sort of loaded rows
    const col = columns.find(c => c.key === sortKey);
    if (col?.sort) {
      sorted = [...rows].sort((a, b) => {
        const av = col.sort!(a), bv = col.sort!(b);
        const an = av == null || av === '', bn = bv == null || bv === '';
        if (an && bn) return 0; if (an) return 1; if (bn) return -1;
        const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv), undefined, { numeric: true });
        return dir === 'asc' ? cmp : -cmp;
      });
    }
  }
  const shown = limit && !open ? sorted.slice(0, limit) : sorted;

  const isSortable = (c: Column<T>) => c.sortable !== false && (controlled ? true : !!c.sort);
  const clickHeader = (c: Column<T>) => {
    if (!isSortable(c)) return;
    const nextDir: 'asc' | 'desc' = sortKey === c.key ? (dir === 'asc' ? 'desc' : 'asc') : 'asc';
    if (controlled) controlled.onChange(c.key, nextDir);
    else { setLocalKey(c.key); setLocalDir(nextDir); }
  };

  if (!rows.length) return <div className="px-3 py-6 text-sm text-[var(--muted)]">{empty || 'Nothing here.'}</div>;

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
              {columns.map(c => {
                const canSort = isSortable(c);
                return (
                  <th key={c.key} onClick={() => clickHeader(c)} style={c.width ? { width: c.width } : undefined}
                    className={`px-3 py-2 font-medium ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'} ${canSort ? 'cursor-pointer select-none hover:text-[var(--text)]' : ''}`}>
                    {c.header}{sortKey === c.key ? <span className="ml-1 text-[var(--accent)]">{dir === 'asc' ? '▲' : '▼'}</span> : canSort ? <span className="ml-1 opacity-30">↕</span> : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => {
              const href = rowHref?.(row);
              return (
                <tr key={rowKey(row, i)}
                  onClick={href ? () => router.push(href) : undefined}
                  className={`border-b border-[var(--border)] last:border-0 ${href ? 'cursor-pointer hover:bg-[var(--panel-2)]' : ''}`}>
                  {columns.map(c => (
                    <td key={c.key} className={`px-3 py-2 ${c.align === 'right' ? 'text-right tabular-nums' : c.align === 'center' ? 'text-center' : 'text-left'}`}>
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {limit && sorted.length > limit && (
        <button onClick={() => setOpen(o => !o)}
          className="mt-3 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text)]">
          {open ? '▲ Show less' : `▼ Show all ${sorted.length}`}
        </button>
      )}
    </div>
  );
}
