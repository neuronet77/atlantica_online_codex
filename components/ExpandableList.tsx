'use client';
import { Children, useState, type ReactNode } from 'react';

// Renders the first `limit` children with a "Show all N / Show less" toggle for long sections.
export function ExpandableList({ children, limit = 20, className = '' }: { children: ReactNode; limit?: number; className?: string }) {
  const [open, setOpen] = useState(false);
  const arr = Children.toArray(children);
  const shown = open ? arr : arr.slice(0, limit);
  return (
    <>
      <div className={className}>{shown}</div>
      {arr.length > limit && (
        <button
          onClick={() => setOpen(o => !o)}
          className="mt-3 rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text)]"
        >
          {open ? '▲ Show less' : `▼ Show all ${arr.length}`}
        </button>
      )}
    </>
  );
}
