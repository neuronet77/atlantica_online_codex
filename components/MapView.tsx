'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

export type MarkerKind = 'monster' | 'npc' | 'town' | 'dungeon' | 'portal';
export type MapMarker = { x: number; y: number; label: string; kind: MarkerKind; href: string };

const MARKER: Record<MarkerKind, { color: string; shape: 'circle' | 'square' | 'diamond' }> = {
  monster: { color: 'var(--gold)', shape: 'circle' },
  npc: { color: 'var(--accent)', shape: 'circle' },
  town: { color: '#4ade80', shape: 'square' },      // town entrance
  dungeon: { color: '#f97316', shape: 'diamond' },  // dungeon entrance
  portal: { color: '#38e0c8', shape: 'diamond' },   // warp / region portal
};

type View = { tx: number; ty: number; z: number };   // z = absolute scale (image px -> screen px)

export function MapView({
  src, imageW, imageH, worldW, worldH, markers,
}: {
  src: string; imageW: number; imageH: number; worldW: number; worldH: number; markers: MapMarker[];
}) {
  const router = useRouter();
  const vpRef = useRef<HTMLDivElement>(null);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View | null>(null);
  const fit = useRef(1);
  const drag = useRef<{ px: number; py: number; tx: number; ty: number; moved: boolean } | null>(null);

  // measure the viewport (and re-measure on resize)
  useLayoutEffect(() => {
    const el = vpRef.current; if (!el) return;
    const measure = () => setVp({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // once measured, compute the fit scale + centre the map
  useEffect(() => {
    if (!vp.w || !vp.h) return;
    const f = Math.min(vp.w / imageW, vp.h / imageH) * 0.98;
    fit.current = f;
    setView(v => v ?? { z: f, tx: (vp.w - imageW * f) / 2, ty: (vp.h - imageH * f) / 2 });
  }, [vp.w, vp.h, imageW, imageH]);

  const clampView = useCallback((nv: View): View => {
    const z = Math.max(fit.current, Math.min(fit.current * 10, nv.z));
    const mapW = imageW * z, mapH = imageH * z;
    let { tx, ty } = nv;
    tx = mapW <= vp.w ? (vp.w - mapW) / 2 : Math.min(0, Math.max(vp.w - mapW, tx));
    ty = mapH <= vp.h ? (vp.h - mapH) / 2 : Math.min(0, Math.max(vp.h - mapH, ty));
    return { tx, ty, z };
  }, [imageW, imageH, vp.w, vp.h]);

  const zoomToward = useCallback((factor: number, cx: number, cy: number) => {
    setView(v => {
      if (!v) return v;
      const nz = Math.max(fit.current, Math.min(fit.current * 10, v.z * factor));
      const r = nz / v.z;
      return clampView({ z: nz, tx: cx - (cx - v.tx) * r, ty: cy - (cy - v.ty) * r });
    });
  }, [clampView]);

  // wheel zoom (native, non-passive so we can preventDefault the page scroll)
  useEffect(() => {
    const el = vpRef.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomToward(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomToward]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!view) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, tx: view.tx, ty: view.ty, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.px, dy = e.clientY - d.py;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    setView(v => (v ? clampView({ ...v, tx: d.tx + dx, ty: d.ty + dy }) : v));
  };
  const onPointerUp = () => { drag.current = null; };

  const btnZoom = (factor: number) => zoomToward(factor, vp.w / 2, vp.h / 2);
  const reset = () => setView(clampView({ z: fit.current, tx: (vp.w - imageW * fit.current) / 2, ty: (vp.h - imageH * fit.current) / 2 }));

  return (
    <div
      ref={vpRef}
      className="relative w-full select-none overflow-hidden rounded-lg bg-[var(--bg)]"
      style={{ height: 'min(72vh, 640px)', cursor: drag.current ? 'grabbing' : 'grab', touchAction: 'none' }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp}
    >
      {view && (
        <>
          {/* map texture */}
          <div style={{ position: 'absolute', top: 0, left: 0, width: imageW, height: imageH, transformOrigin: '0 0', transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.z})` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="map" width={imageW} height={imageH} draggable={false} style={{ display: 'block', imageRendering: view.z > 2 ? 'pixelated' : 'auto' }} />
          </div>
          {/* markers — screen-space so their size stays constant while zooming */}
          {markers.map((m, i) => {
            const sx = view.tx + view.z * (m.x / worldW * imageW);
            const sy = view.ty + view.z * (m.y / worldH * imageH);
            if (sx < -14 || sy < -14 || sx > vp.w + 14 || sy > vp.h + 14) return null;
            const spec = MARKER[m.kind];
            const round = spec.shape === 'circle' ? 'h-[11px] w-[11px] rounded-full' : 'h-[12px] w-[12px] rounded-[3px]';
            return (
              <button key={i} title={`${m.label} — (${m.x}, ${m.y})`}
                onClick={() => { if (m.href && !drag.current?.moved) router.push(m.href); }}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: sx, top: sy, cursor: m.href ? 'pointer' : 'default' }}>
                <span className="block" style={{ transform: spec.shape === 'diamond' ? 'rotate(45deg)' : undefined }}>
                  <span className={`block border border-black/60 transition-transform hover:scale-150 ${round}`}
                    style={{ background: spec.color, boxShadow: '0 0 0 1px rgba(255,255,255,.3)' }} />
                </span>
              </button>
            );
          })}
        </>
      )}

      {/* zoom controls */}
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        {[['+', () => btnZoom(1.4)], ['−', () => btnZoom(1 / 1.4)], ['⟲', reset]].map(([lbl, fn], i) => (
          <button key={i} onClick={fn as () => void} aria-label={lbl as string}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[rgba(11,15,26,0.85)] text-[var(--text)] backdrop-blur hover:bg-[var(--panel-2)]">
            {lbl as string}
          </button>
        ))}
      </div>
    </div>
  );
}
