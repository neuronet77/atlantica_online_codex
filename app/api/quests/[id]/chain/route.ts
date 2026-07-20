import { NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Node = { quest_unique: number; title: string | null; accept_level: number; file_code: string; prev_quest: number };

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const id = parseInt(params.id, 10);
  if (!id) return NextResponse.json({ nodes: [], edges: [], root: null });

  // walk up to the chain root(s)
  const ups = await q<{ quest_unique: number; prev_quest: number }>(
    `WITH RECURSIVE up AS (
       SELECT quest_unique, prev_quest FROM quests WHERE quest_unique = ?
       UNION
       SELECT p.quest_unique, p.prev_quest FROM quests p JOIN up ON p.quest_unique = up.prev_quest
     ) SELECT quest_unique, prev_quest FROM up`,
    [id]
  );
  const roots = ups.filter(u => !u.prev_quest).map(u => u.quest_unique);
  const root = roots[0] ?? id;

  // all descendants of the root = the whole tree
  const nodes = await q<Node>(
    `WITH RECURSIVE dn AS (
       SELECT quest_unique, title, accept_level, file_code, prev_quest FROM quests WHERE quest_unique = ?
       UNION
       SELECT c.quest_unique, c.title, c.accept_level, c.file_code, c.prev_quest
       FROM quests c JOIN dn ON c.prev_quest = dn.quest_unique
     )
     SELECT quest_unique, title, accept_level, file_code, prev_quest FROM dn LIMIT 500`,
    [root]
  );

  const ids = new Set(nodes.map(n => n.quest_unique));
  const edges = nodes
    .filter(n => n.prev_quest && ids.has(n.prev_quest))
    .map(n => ({ from: n.prev_quest, to: n.quest_unique }));

  return NextResponse.json({ root, nodes, edges });
}
