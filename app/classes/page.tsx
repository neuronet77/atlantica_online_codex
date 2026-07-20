import Link from 'next/link';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Row = { id: string; name: string; weapon: string; awakening: number; level_req: number; attack_type: string; ap_min: number; ap_max: number };

export default async function ClassesPage() {
  const rows = await q<Row>('SELECT id, name, weapon, awakening, level_req, attack_type, ap_min, ap_max FROM classes ORDER BY seq');

  return (
    <div className="flex flex-col gap-5">
      <div className="card p-5">
        <h1 className="text-lg font-semibold">Main Character Classes</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          The {rows.length} classes your own character can be — each with its weapon, basic attack, stats and a
          specialization skill tree. As shown in the in-game Class book.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(r => (
          <Link key={r.id} href={`/class/${r.id}`} className="card p-4 transition hover:border-[var(--accent)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{r.name}</h2>
              <span className="chip" style={{ color: 'var(--accent)' }}>{r.weapon}</span>
            </div>
            <p className="mt-1 text-sm text-[var(--muted)]">{r.attack_type} · {r.ap_min}–{r.ap_max} AP</p>
            {r.awakening ? <span className="mt-2 inline-block chip" style={{ color: 'var(--gold)' }}>advanced{r.level_req ? ` · Lv ${r.level_req}+` : ''}</span> : null}
          </Link>
        ))}
      </div>
    </div>
  );
}
