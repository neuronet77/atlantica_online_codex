import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { SkillsBrowser } from '@/components/SkillsBrowser';

export const dynamic = 'force-dynamic';

const MAP: Record<string, string> = { magic: 'MAGIC', craft: 'CRAFT', life: 'CRAFT' };

export default function SkillsClassPage({ params }: { params: { cls: string } }) {
  const cls = MAP[params.cls];
  if (!cls) notFound();
  return <Suspense fallback={<div className="card p-6 text-sm text-[var(--muted)]">Loading…</div>}><SkillsBrowser cls={cls} /></Suspense>;
}
