import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import { MapView, type MapMarker } from '@/components/MapView';

export const dynamic = 'force-dynamic';

type Mon = { kind_id: number; name: string; level: number | null; type: string | null; x: number; y: number; radius: number; spots: number };
type Npc = { npc_char: string; name: string; is_quest: number; is_shop: number; x: number; y: number; radius: number };

const typeLabel = (t: string | null) => (t || '').replace(/^SYN_/, '') || '—';

export default async function MapPage({ params }: { params: { index: string } }) {
  const idx = parseInt(params.index, 10);
  const mapRow = (await q<{ name: string | null }>('SELECT name FROM map_names WHERE map_index = ?', [idx]))[0];
  const meta = (await q<{ category: string | null; recommend_level: number | null; scene: string | null; image_w: number | null; image_h: number | null; world_w: number | null; world_h: number | null }>('SELECT category, recommend_level, scene, image_w, image_h, world_w, world_h FROM map_meta WHERE map_index = ?', [idx]))[0];
  const hasImage = meta?.image_w != null && meta?.scene != null;
  const canOverlay = hasImage && meta?.world_w != null && meta?.world_h != null;
  const hasSpawns = (await q<{ n: number }>('SELECT COUNT(*) n FROM spawns WHERE map_index = ?', [idx]))[0]?.n ?? 0;
  if (!mapRow && !hasSpawns) notFound();
  const mapName = mapRow?.name || `Map #${idx}`;
  const CAT_COLOR: Record<string, string> = { Town: 'var(--accent)', Region: 'var(--gold)', Dungeon: '#c77dff', Field: '#2a9d8f', Arena: '#ef476f', Housing: '#8d99ae' };

  const monsters = await q<Mon>(
    `SELECT m.kind_id, m.name, m.level, m.type, s.x, s.y, s.radius, s.spots
     FROM spawns s JOIN monsters m ON m.kind_id = s.kind_id
     WHERE s.map_index = ? AND s.is_npc = 0 ORDER BY m.level, m.name`, [idx]);
  const npcs = await q<Npc>(
    `SELECT n.npc_char, n.name, n.is_quest, n.is_shop, s.x, s.y, s.radius
     FROM spawns s JOIN npcs n ON n.kind_id = s.kind_id
     WHERE s.map_index = ? AND s.is_npc = 1 ORDER BY n.name`, [idx]);
  const gates = await q<{ src_x: number; src_y: number; dst_map: number; gate_name: string | null; dst_name: string | null; dst_cat: string | null }>(
    `SELECT g.src_x, g.src_y, g.dst_map, g.name AS gate_name, mn.name AS dst_name, mm.category AS dst_cat
     FROM gates g LEFT JOIN map_names mn ON mn.map_index = g.dst_map LEFT JOIN map_meta mm ON mm.map_index = g.dst_map
     WHERE g.src_map = ? AND g.src_x > 0 AND (mn.name IS NOT NULL OR g.name IS NOT NULL)
     GROUP BY g.src_x, g.src_y, g.dst_map, g.name`, [idx]);

  const levels = monsters.map(m => m.level).filter((l): l is number => l != null);
  const lo = levels.length ? Math.min(...levels) : null, hi = levels.length ? Math.max(...levels) : null;

  // spawn points (x,y) — used for the on-image markers and the fallback scatter
  const pts = [
    ...monsters.map(m => ({ x: m.x, y: m.y, label: `${m.name} (Lv ${m.level ?? '?'})`, npc: false })),
    ...npcs.map(n => ({ x: n.x, y: n.y, label: n.name, npc: true })),
  ].filter(p => p.x != null && p.y != null);
  // classify a gate: Town → town, Region → portal (world travel), else (Field/Arena/instanced dungeon) → dungeon
  const gateKind = (g: typeof gates[number]): 'town' | 'dungeon' | 'portal' =>
    g.dst_cat === 'Town' ? 'town' : g.dst_cat === 'Region' ? 'portal' : 'dungeon';
  const markers: MapMarker[] = [
    ...gates.map(g => {
      const linkable = g.dst_map >= 0 && g.dst_name;
      const dest = g.dst_name || g.gate_name || `map #${g.dst_map}`;
      return { x: g.src_x, y: g.src_y, label: `→ ${dest}`, kind: gateKind(g), href: linkable ? `/map/${g.dst_map}` : '' };
    }),
    ...monsters.map(m => ({ x: m.x, y: m.y, label: `${m.name} (Lv ${m.level ?? '?'})`, kind: 'monster' as const, href: `/monster/${m.kind_id}` })),
    ...npcs.map(n => ({ x: n.x, y: n.y, label: n.name, kind: 'npc' as const, href: `/npc/${encodeURIComponent(n.npc_char)}` })),
  ].filter(p => p.x != null && p.y != null);
  const gateCats = { town: 0, dungeon: 0, portal: 0 };
  gates.forEach(g => gateCats[gateKind(g)]++);
  const VB = 760, PAD = 24;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(1, maxX - minX), spanY = Math.max(1, maxY - minY);
  const span = Math.max(spanX, spanY);                       // keep aspect ratio square-ish
  const H_VB = PAD * 2 + (spanY / span) * (VB - PAD * 2);
  const sx = (x: number) => PAD + ((x - minX) / span) * (VB - PAD * 2);
  const sy = (y: number) => PAD + ((y - minY) / span) * (VB - PAD * 2);   // note: schematic orientation

  return (
    <div className="flex flex-col gap-4">
      <Link href="/maps" className="text-sm text-[var(--muted)] hover:text-[var(--text)]">← Back to maps</Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">map #{idx}</span>
          {meta?.category && <span className="chip" style={{ color: CAT_COLOR[meta.category] || 'var(--muted)' }}>{meta.category}</span>}
          {lo != null && <span className="chip" style={{ color: 'var(--gold)' }}>Lv {lo === hi ? lo : `${lo}–${hi}`}</span>}
          {meta?.recommend_level ? <span className="chip">rec. Lv {meta.recommend_level}</span> : null}
          {monsters.length > 0 && <span className="chip">{monsters.length} monster{monsters.length !== 1 ? 's' : ''}</span>}
          {npcs.length > 0 && <span className="chip">{npcs.length} NPC{npcs.length !== 1 ? 's' : ''}</span>}
        </div>
        <h1 className="mt-3 text-2xl font-semibold">{mapName}</h1>
      </div>

      {(hasImage || pts.length > 1) && (
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="text-xs uppercase tracking-wide text-[var(--muted)]">Map{pts.length ? ` · ${pts.length} spawn${pts.length !== 1 ? 's' : ''}` : ''}{gates.length ? ` · ${gates.length} portal${gates.length !== 1 ? 's' : ''}` : ''}</div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
              {monsters.length > 0 && <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full border border-black/50" style={{ background: 'var(--gold)' }} /> monster</span>}
              {npcs.length > 0 && <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full border border-black/50" style={{ background: 'var(--accent)' }} /> NPC</span>}
              {gateCats.town > 0 && <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-black/50" style={{ background: '#4ade80' }} /> town</span>}
              {gateCats.dungeon > 0 && <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rotate-45 rounded-[2px] border border-black/50" style={{ background: '#f97316' }} /> dungeon</span>}
              {gateCats.portal > 0 && <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rotate-45 rounded-[2px] border border-black/50" style={{ background: '#38e0c8' }} /> portal</span>}
            </div>
          </div>

          {canOverlay ? (
            <>
              <MapView src={`/maps/${encodeURIComponent(meta!.scene!)}.png`}
                imageW={meta!.image_w!} imageH={meta!.image_h!} worldW={meta!.world_w!} worldH={meta!.world_h!}
                markers={markers} />
              <p className="mt-2 text-xs text-[var(--muted)]">Real top-down map from the client texture. Scroll to zoom, drag to pan, hover a marker for its name, click to open it.</p>
            </>
          ) : hasImage ? (
            <>
              <div className="flex justify-center overflow-x-auto rounded-lg bg-[var(--bg)] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/maps/${encodeURIComponent(meta!.scene!)}.png`} alt={`${mapName} map`}
                  width={meta!.image_w!} height={meta!.image_h!} style={{ maxWidth: '100%', height: 'auto' }} />
              </div>
              <p className="mt-2 text-xs text-[var(--muted)]">Top-down map from the client texture ({meta!.image_w}×{meta!.image_h}).</p>
            </>
          ) : (
            <>
              {/* no image for this scene — fall back to a to-scale coordinate scatter */}
              <div className="overflow-x-auto">
                <svg viewBox={`0 0 ${VB} ${H_VB}`} width="100%" style={{ maxWidth: VB, background: 'var(--bg)', borderRadius: 8, border: '1px solid var(--border)' }}>
                  {pts.map((p, i) => (
                    <circle key={i} cx={sx(p.x).toFixed(1)} cy={sy(p.y).toFixed(1)} r={p.npc ? 5 : 4}
                      fill={p.npc ? 'var(--accent)' : 'var(--gold)'} fillOpacity={0.85} stroke="var(--bg)" strokeWidth="0.5">
                      <title>{p.label} — ({p.x}, {p.y})</title>
                    </circle>
                  ))}
                </svg>
              </div>
              <p className="mt-2 text-xs text-[var(--muted)]">Schematic layout — no map texture for this scene, so spawn coordinates are plotted to scale.</p>
            </>
          )}
        </div>
      )}

      {monsters.length > 0 && (
        <div className="card p-4">
          <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">Monsters ({monsters.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                  <th className="px-3 py-2 text-left font-medium">Level</th>
                  <th className="px-3 py-2 text-left font-medium">Monster</th>
                  <th className="px-3 py-2 text-left font-medium">Type</th>
                  <th className="px-3 py-2 text-right font-medium">Position</th>
                </tr>
              </thead>
              <tbody>
                {monsters.map(m => (
                  <tr key={m.kind_id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--panel-2)]">
                    <td className="px-3 py-2"><span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: 'var(--gold)22', color: 'var(--gold)' }}>Lv {m.level ?? '—'}</span></td>
                    <td className="px-3 py-2"><Link href={`/monster/${m.kind_id}`} className="font-medium hover:text-[var(--accent)]">{m.name}</Link></td>
                    <td className="px-3 py-2 text-[var(--muted)]">{typeLabel(m.type)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--muted)]">({m.x}, {m.y}){m.radius > 1 ? <span className="text-[var(--border)]"> r{m.radius}</span> : null}{m.spots > 1 ? <span className="ml-1 chip">×{m.spots}</span> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {npcs.length > 0 && (
        <div className="card p-4">
          <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">NPCs ({npcs.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                  <th className="px-3 py-2 text-left font-medium">NPC</th>
                  <th className="px-3 py-2 text-left font-medium">Function</th>
                  <th className="px-3 py-2 text-right font-medium">Position</th>
                </tr>
              </thead>
              <tbody>
                {npcs.map(n => (
                  <tr key={n.npc_char} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--panel-2)]">
                    <td className="px-3 py-2"><Link href={`/npc/${encodeURIComponent(n.npc_char)}`} className="font-medium hover:text-[var(--accent)]">{n.name}</Link></td>
                    <td className="px-3 py-2">
                      <span className="flex flex-wrap gap-1">
                        {n.is_quest ? <span className="chip" style={{ color: 'var(--accent)' }}>quest-giver</span> : null}
                        {n.is_shop ? <span className="chip" style={{ color: 'var(--gold)' }}>shop / exchange</span> : null}
                        {!n.is_quest && !n.is_shop ? <span className="text-[var(--muted)]">town NPC</span> : null}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-[var(--muted)]">({n.x}, {n.y})</td>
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
