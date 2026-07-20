import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Cls = {
  id: string; name: string; weapon: string; spec: string; awakening: number; level_req: number; description: string;
  str: number; dex: number; def: number; intel: number; vit: number; mdef: number;
  attack_type: string; ap_min: number; ap_max: number; vacancy: number; formation: string;
};
type Spec = { skill_kind: string; unlock_lv: number; max_lv: number; name: string; description: string | null; effect: string | null };

export default async function ClassPage({ params }: { params: { id: string } }) {
  const cls = (await q<Cls>('SELECT * FROM classes WHERE id = ?', [decodeURIComponent(params.id)]))[0];
  if (!cls) notFound();
  const specs = await q<Spec>('SELECT skill_kind, unlock_lv, max_lv, name, description, effect FROM class_spec WHERE wpn = ? ORDER BY unlock_lv, skill_kind', [cls.spec]);
  const specByLv = specs.reduce<Record<number, Spec[]>>((a, s) => { (a[s.unlock_lv] ||= []).push(s); return a; }, {});

  const hit = new Set(cls.formation.split(',').map(Number));
  const STATS = [
    { l: 'STR', v: cls.str }, { l: 'DEX', v: cls.dex }, { l: 'Def (AC)', v: cls.def },
    { l: 'INT', v: cls.intel }, { l: 'VIT', v: cls.vit }, { l: 'M. Def', v: cls.mdef },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Link href="/classes" className="text-sm text-[var(--muted)] hover:text-[var(--text)]">← Back to classes</Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip" style={{ color: 'var(--accent)' }}>{cls.weapon}</span>
          <span className="chip">main character class</span>
          {cls.awakening ? <span className="chip" style={{ color: 'var(--gold)' }}>advanced{cls.level_req ? ` · requires Lv ${cls.level_req}+` : ''}</span> : null}
        </div>
        <h1 className="mt-3 text-2xl font-semibold">{cls.name}</h1>
        {cls.description && <p className="narrative mt-2 max-w-3xl whitespace-pre-line text-sm text-[var(--muted)]">{cls.description}</p>}

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {STATS.map(s => (
            <div key={s.l} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="text-xs text-[var(--muted)]">{s.l}</div>
              <div className="mt-1 text-sm font-medium tabular-nums">{s.v.toLocaleString('en-US')}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-4">
        <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Basic attack</div>
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <div className="text-sm font-medium">{cls.attack_type}</div>
            <div className="mt-1 text-sm text-[var(--muted)]">Action Power <span className="tabular-nums text-[var(--text)]">{cls.ap_min}–{cls.ap_max}</span> · raised by vacancy {cls.vacancy}%</div>
          </div>
          {/* 3x3 attack pattern grid */}
          <div className="grid grid-cols-3 gap-1" title="attack pattern">
            {Array.from({ length: 9 }, (_, i) => (
              <div key={i} className="h-5 w-5 rounded-[3px] border border-[var(--border)]"
                style={{ background: i === 4 && hit.has(4) ? 'var(--gold)' : hit.has(i) ? 'var(--accent)' : 'var(--bg)' }} />
            ))}
          </div>
        </div>
      </div>

      {specs.length > 0 && (
        <div className="card p-4">
          <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Specialization tree ({specs.length}) — unlocked as you level</div>
          <div className="flex flex-col gap-4">
            {Object.entries(specByLv).map(([lv, list]) => (
              <div key={lv}>
                <div className="mb-2 text-xs font-semibold" style={{ color: 'var(--gold)' }}>Lv {lv}</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((s, i) => (
                    <div key={i} className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{s.name}</span>
                        {s.max_lv > 1 && <span className="chip">max {s.max_lv}</span>}
                      </div>
                      {s.effect && <p className="mt-1 text-xs text-[var(--muted)]">{s.effect}</p>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
