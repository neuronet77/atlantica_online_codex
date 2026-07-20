import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import { ItemIcon } from '@/components/ItemIcon';

export const dynamic = 'force-dynamic';

type Merc = {
  kind_id: number; name: string; char_code: string | null; wpn: string; class: string; synastry: string | null;
  attack_type: string | null; level: number | null; grade: number; ac: number; magic_def: number;
  min_ap: number; max_ap: number; counter_rate: number; e_fire: number; e_water: number; e_grass: number; skills: string | null;
};

export default async function MercPage({ params }: { params: { id: string } }) {
  const id = parseInt(params.id, 10);
  const m = (await q<Merc>('SELECT * FROM mercs WHERE kind_id = ?', [id]))[0];
  if (!m) notFound();

  const humanize = (k: string) => k.replace(/^MAGIC_/, '').toLowerCase().replace(/(\d+)/g, ' $1').trim().replace(/\b\w/g, c => c.toUpperCase());
  const skillKinds = (m.skills || '').split(',').map(s => s.trim()).filter(Boolean);
  const statRows = skillKinds.length
    ? await q<{ magic_kind: string; label: string; element: string | null; target: string | null; shape: string | null; ap_cost: number; cooltime: number; d_hp: number }>(
        `SELECT magic_kind, label, element, target, shape, ap_cost, cooltime, d_hp FROM magic_stats WHERE magic_kind IN (${skillKinds.map(() => '?').join(',')})`, skillKinds)
    : [];
  const byKind = new Map(statRows.map(r => [r.magic_kind, r]));
  const skills = skillKinds.map(k => byKind.get(k) || { magic_kind: k, label: humanize(k), element: null, target: null, shape: null, ap_cost: 0, cooltime: 0, d_hp: 0 });

  const ELEM = [
    { k: 'e_fire', label: 'Fire', v: m.e_fire }, { k: 'e_water', label: 'Water', v: m.e_water }, { k: 'e_grass', label: 'Grass', v: m.e_grass },
  ];

  const recruit = (await q<{ price: number; need_level: number; crystal_id: number | null; crystal_num: number | null; crystal_name: string | null; crystal_file: number | null; crystal_font: number | null; atlas_id: number | null; atlas_num: number | null; atlas_name: string | null; atlas_file: number | null; atlas_font: number | null }>(
    `SELECT r.price, r.need_level, r.crystal_id, r.crystal_num, ci.name crystal_name, ci.image_file crystal_file, ci.image_font crystal_font,
            r.atlas_id, r.atlas_num, ai.name atlas_name, ai.image_file atlas_file, ai.image_font atlas_font
     FROM merc_recruit r LEFT JOIN items ci ON ci.unique_id = r.crystal_id LEFT JOIN items ai ON ai.unique_id = r.atlas_id
     WHERE r.kind_id = ?`, [id]))[0];
  const mats = recruit ? [
    { id: recruit.crystal_id, num: recruit.crystal_num, name: recruit.crystal_name, file: recruit.crystal_file, font: recruit.crystal_font },
    { id: recruit.atlas_id, num: recruit.atlas_num, name: recruit.atlas_name, file: recruit.atlas_file, font: recruit.atlas_font },
  ].filter(x => x.id && x.num) : [];

  return (
    <div className="flex flex-col gap-4">
      <Link href="/mercs" className="text-sm text-[var(--muted)] hover:text-[var(--text)]">← Back to mercenaries</Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip" style={{ color: 'var(--accent)' }}>{m.class}</span>
          <span className="chip">#{m.kind_id}</span>
          {m.level != null && <span className="chip" style={{ color: 'var(--gold)' }}>Lv {m.level}</span>}
          <span className="chip">grade {m.grade}</span>
          {m.synastry && <span className="chip">{m.synastry.toLowerCase()}</span>}
          {m.attack_type && <span className="chip">{m.attack_type.toLowerCase().replace(/_/g, ' ')}</span>}
        </div>
        <h1 className="mt-3 text-2xl font-semibold">{m.name}</h1>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Attack" value={`${m.min_ap.toLocaleString('en-US')}–${m.max_ap.toLocaleString('en-US')}`} />
          <Stat label="Phys. Def (AC)" value={m.ac.toLocaleString('en-US')} />
          <Stat label="Magic Def" value={m.magic_def.toLocaleString('en-US')} />
          <Stat label="Counter" value={m.counter_rate ? `${m.counter_rate}%` : '—'} />
          {ELEM.map(e => <Stat key={e.k} label={`${e.label} res.`} value={e.v ? `${e.v}` : '—'} hint={e.v < 0 ? 'weak' : e.v > 0 ? 'resist' : undefined} hintColor={e.v < 0 ? '#ef476f' : '#2a9d8f'} />)}
        </div>
      </div>

      {recruit && (recruit.price > 0 || mats.length > 0 || recruit.need_level > 0) && (
        <div className="card p-4">
          <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Recruitment</div>
          <div className="flex flex-wrap items-center gap-4">
            {recruit.price > 0 && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
                <div className="text-xs text-[var(--muted)]">Cost</div>
                <div className="mt-0.5 text-sm font-medium" style={{ color: 'var(--gold)' }}>{recruit.price.toLocaleString('en-US')} gold</div>
              </div>
            )}
            {recruit.need_level > 0 && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
                <div className="text-xs text-[var(--muted)]">Requires</div>
                <div className="mt-0.5 text-sm font-medium">character Lv {recruit.need_level}</div>
              </div>
            )}
            {mats.map((mat, i) => (
              <Link key={i} href={`/item/${mat.id}`} className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 hover:border-[var(--accent)]">
                <ItemIcon file={mat.file} font={mat.font} size={36} />
                <div>
                  <div className="text-sm font-medium">{mat.name || `item #${mat.id}`}</div>
                  <div className="text-xs text-[var(--muted)]">×{mat.num!.toLocaleString('en-US')}</div>
                </div>
              </Link>
            ))}
          </div>
          <p className="mt-3 text-xs text-[var(--muted)]">Recruited at the Mercenary Room with these materials.</p>
        </div>
      )}

      {skills.length > 0 && (
        <div className="card p-4">
          <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Skills ({skills.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                  <th className="px-3 py-2 text-left font-medium">Skill</th>
                  <th className="px-3 py-2 text-left font-medium">Element</th>
                  <th className="px-3 py-2 text-left font-medium">Target</th>
                  <th className="px-3 py-2 text-left font-medium">Shape</th>
                  <th className="px-3 py-2 text-right font-medium">AP</th>
                  <th className="px-3 py-2 text-right font-medium">CD</th>
                  <th className="px-3 py-2 text-right font-medium">Effect</th>
                </tr>
              </thead>
              <tbody>
                {skills.map((sk, i) => (
                  <tr key={i} className="border-b border-[var(--border)] last:border-0">
                    <td className="px-3 py-2 font-medium">{sk.label}</td>
                    <td className="px-3 py-2">{sk.element || '—'}</td>
                    <td className="px-3 py-2">{sk.target || '—'}</td>
                    <td className="px-3 py-2">{sk.shape || '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{sk.ap_cost || '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{sk.cooltime || '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {sk.d_hp < 0 ? <span style={{ color: '#ef476f' }}>−{Math.abs(sk.d_hp).toLocaleString('en-US')}</span>
                        : sk.d_hp > 0 ? <span style={{ color: '#2a9d8f' }}>+{sk.d_hp.toLocaleString('en-US')}</span> : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint, hintColor }: { label: string; value?: string | null; hint?: string; hintColor?: string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
      <div className="text-xs text-[var(--muted)]">{label}</div>
      <div className="mt-1 text-sm font-medium">{value ?? '—'}</div>
      {hint && <div className="text-xs" style={{ color: hintColor }}>{hint}</div>}
    </div>
  );
}
