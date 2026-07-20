'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ReactFlow, Background, Controls, MarkerType, type Node, type Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';

type ChainNode = { quest_unique: number; title: string | null; accept_level: number; file_code: string; prev_quest: number };
type ChainData = { root: number; nodes: ChainNode[]; edges: { from: number; to: number }[] };

export default function QuestChain({ questId }: { questId: number }) {
  const [data, setData] = useState<ChainData | null>(null);
  const router = useRouter();

  useEffect(() => {
    let ok = true;
    fetch(`/api/quests/${questId}/chain`).then(r => r.json()).then(d => { if (ok) setData(d); });
    return () => { ok = false; };
  }, [questId]);

  const { nodes, edges } = useMemo<{ nodes: Node[]; edges: Edge[] }>(() => {
    if (!data || data.nodes.length === 0) return { nodes: [], edges: [] };
    // longest-path depth (DAG-safe, bounded)
    const depth = new Map<number, number>();
    data.nodes.forEach(n => depth.set(n.quest_unique, 0));
    for (let i = 0; i < data.nodes.length; i++) {
      let changed = false;
      for (const e of data.edges) {
        const nd = (depth.get(e.from) || 0) + 1;
        if (nd > (depth.get(e.to) || 0)) { depth.set(e.to, nd); changed = true; }
      }
      if (!changed) break;
    }
    const perDepth: Record<number, number> = {};
    const nodes: Node[] = data.nodes.map(n => {
      const d = depth.get(n.quest_unique) ?? 0;
      const y = (perDepth[d] = (perDepth[d] || 0) + 1) - 1;
      const cur = n.quest_unique === questId;
      return {
        id: String(n.quest_unique),
        position: { x: d * 250, y: y * 96 },
        data: {
          label: (
            <div className="px-1 text-left">
              <div className="text-[10px] opacity-70">Lv {n.accept_level} · {n.file_code}</div>
              <div className="truncate text-[12px] font-medium" style={{ maxWidth: 170 }}>{n.title || `#${n.quest_unique}`}</div>
            </div>
          ),
        },
        style: {
          width: 190, borderRadius: 10, padding: 6, fontSize: 12,
          background: cur ? '#2a3a6e' : '#141b2e',
          color: '#e6ecff',
          border: `1px solid ${cur ? '#5b8cff' : '#263156'}`,
          boxShadow: cur ? '0 0 0 2px #5b8cff55' : 'none',
        },
      };
    });
    const edges: Edge[] = data.edges.map((e, i) => ({
      id: `e${i}`, source: String(e.from), target: String(e.to),
      type: 'smoothstep', animated: e.to === questId || e.from === questId,
      style: { stroke: '#3a4a7e' }, markerEnd: { type: MarkerType.ArrowClosed, color: '#3a4a7e' },
    }));
    return { nodes, edges };
  }, [data, questId]);

  if (!data) return <div className="text-sm text-[var(--muted)]">Loading chain…</div>;
  if (data.nodes.length <= 1) return <div className="text-sm text-[var(--muted)]">This quest is standalone — no chain.</div>;

  return (
    <div style={{ height: 440 }} className="overflow-hidden rounded-lg border border-[var(--border)]">
      <ReactFlow
        nodes={nodes} edges={edges} fitView
        nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, n) => router.push(`/quest/${n.id}`)}
        minZoom={0.2}
      >
        <Background color="#263156" gap={22} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
