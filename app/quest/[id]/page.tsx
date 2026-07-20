import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import QuestChain from '@/components/QuestChain';

export const dynamic = 'force-dynamic';

type Quest = {
  quest_unique: number; file_code: string; title: string; category: string;
  accept_level: number; accept_skill: number; accept_skill_level: number;
  prev_quest: number; time_attack: number; npc: string | null; quest_type: string | null;
  greeting: string; middle: string; complete: string; prev_none: string;
};
type Cond = { cond_type: string; target: string; target_name: string; cnt: number; map_index: number; map_name: string | null; pos_x: number; pos_y: number; radius: number; cond_txt: string };
type Reward = { phase: string; reward_type: string; para1: number; para2: number; item_name: string | null };

const COND_LABEL: Record<string, string> = {
  QUEST_CLEAR_COND_KILLMON: 'Defeat monsters',
  QUEST_CLEAR_COND_OPENWORLDMAP: 'Open the World Map',
  QUEST_CLEAR_COND_MOVEMAP: 'Travel to a map',
  QUEST_CLEAR_COND_GETITEM: 'Obtain item',
  QUEST_CLEAR_COND_TALKNPC: 'Talk to an NPC',
  QUEST_CLEAR_COND_ARRIVE: 'Arrive at a location',
  QUEST_CLEAR_COND_USEITEM: 'Use item',
  QUEST_CLEAR_COND_LEVELUP: 'Reach a level',
  QUEST_CLEAR_COND_MAKEITEM: 'Craft item',
  QUEST_CLEAR_COND_COLLECT: 'Collect item',
  QUEST_CLEAR_COND_QUIZ: 'Quiz',
};
const prettyCond = (t: string) => COND_LABEL[t] || t.replace(/^QUEST_CLEAR_COND_/, '').replace(/_/g, ' ').toLowerCase();

function describeGoal(c: Cond) {
  // internal keys (e.g. quiz answer text keys) contain dots — never show them raw as a fallback
  const rawTarget = c.target && c.target !== '0' && c.target !== '-1' && !c.target.includes('.') ? c.target : '';
  const tgt = c.target_name || rawTarget;
  if (c.cond_type === 'QUEST_CLEAR_COND_QUIZ') return tgt ? `Quiz — answer: ${tgt}` : 'Quiz';
  if (c.cond_type === 'QUEST_CLEAR_COND_KILLMON') return `Defeat ${c.cnt}× ${tgt || 'enemy'}`;
  if (tgt) return `${prettyCond(c.cond_type)} — ${tgt}${c.cnt > 1 ? ` ×${c.cnt}` : ''}`;
  return prettyCond(c.cond_type) + (c.cnt > 1 ? ` ×${c.cnt}` : '');
}
function describeReward(r: Reward) {
  if (r.reward_type === 'CHAREXP') return `${r.para1.toLocaleString('en-US')} Character EXP`;
  if (r.reward_type === 'MERCEXP') return `${r.para1.toLocaleString('en-US')} Mercenary EXP`;
  if (r.reward_type === 'MONEY') return `${r.para1.toLocaleString('en-US')} Gold`;
  if (r.reward_type === 'ITEM') return `${r.item_name || `Item #${r.para1}`} ×${r.para2}`;
  return `${r.reward_type} ${r.para1}${r.para2 ? ` ×${r.para2}` : ''}`;
}

function Section({ title, text }: { title: string; text?: string }) {
  if (!text) return null;
  return (
    <div className="card p-4">
      <div className="mb-2 text-xs uppercase tracking-wide text-[var(--muted)]">{title}</div>
      <div className="narrative text-[15px]">{text}</div>
    </div>
  );
}

export default async function QuestPage({ params }: { params: { id: string } }) {
  const id = parseInt(params.id, 10);
  const rows = await q<Quest>('SELECT * FROM quests WHERE quest_unique = ?', [id]);
  const quest = rows[0];
  if (!quest) notFound();

  const conds = await q<Cond>('SELECT * FROM quest_conditions WHERE quest_unique = ? ORDER BY seq', [id]);
  const rewards = await q<Reward>('SELECT * FROM quest_rewards WHERE quest_unique = ? ORDER BY seq', [id]);
  const prev = quest.prev_quest
    ? (await q<{ quest_unique: number; title: string }>('SELECT quest_unique, title FROM quests WHERE quest_unique = ?', [quest.prev_quest]))[0]
    : null;
  const next = await q<{ quest_unique: number; title: string; accept_level: number }>(
    'SELECT quest_unique, title, accept_level FROM quests WHERE prev_quest = ? ORDER BY accept_level', [id]);

  return (
    <div className="flex flex-col gap-4">
      <Link href="/" className="text-sm text-[var(--muted)] hover:text-[var(--text)]">← Back to search</Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip" style={{ color: 'var(--gold)' }}>Lv {quest.accept_level}</span>
          <span className="chip">#{quest.quest_unique}</span>
          {quest.quest_type && (
            <Link href={`/?type=${encodeURIComponent(quest.quest_type)}`} className="chip hover:border-[var(--accent)]">
              {quest.quest_type}
            </Link>
          )}
          {quest.npc && (
            <Link href={`/?npc=${encodeURIComponent(quest.npc)}`} className="chip hover:border-[var(--accent)]" style={{ color: 'var(--gold)' }}>
              🧑 {quest.npc}
            </Link>
          )}
          <span className="chip">{quest.file_code}</span>
          {quest.accept_skill > 0 && <span className="chip">needs skill #{quest.accept_skill} lv{quest.accept_skill_level}</span>}
          {quest.time_attack > 0 && <span className="chip" style={{ color: '#ef476f' }}>timed: {quest.time_attack}s</span>}
        </div>
        <h1 className="mt-3 text-2xl font-semibold">{quest.title || `Quest ${quest.quest_unique}`}</h1>
        {quest.category && <div className="mt-1 text-sm text-[var(--muted)]">{quest.category}</div>}

        {(prev || next.length > 0) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            {prev && (
              <Link href={`/quest/${prev.quest_unique}`} className="chip hover:border-[var(--accent)]">
                ← prereq: {prev.title || prev.quest_unique}
              </Link>
            )}
            {next.map(n => (
              <Link key={n.quest_unique} href={`/quest/${n.quest_unique}`} className="chip hover:border-[var(--accent)]" style={{ color: 'var(--accent)' }}>
                next: {n.title || n.quest_unique} →
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Section title="Greeting" text={quest.greeting} />
          <Section title="In Progress" text={quest.middle} />
          <Section title="Completion" text={quest.complete} />
          {!quest.greeting && !quest.middle && !quest.complete && (
            <div className="card p-4 text-sm text-[var(--muted)]">No narrative text recorded for this quest.</div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <div className="card p-4">
            <div className="mb-2 text-xs uppercase tracking-wide text-[var(--muted)]">Goals</div>
            {conds.length === 0 && <div className="text-sm text-[var(--muted)]">No tracked objectives.</div>}
            <ul className="flex flex-col gap-2">
              {conds.map((c, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <span className="mt-1 text-[var(--gold)]">◆</span>
                  <div>
                    <div>{describeGoal(c)}</div>
                    {(c.map_name || c.map_index >= 0) && (
                      <div className="text-xs text-[var(--muted)]">
                        📍 {c.map_name || `map #${c.map_index}`}
                        {(c.pos_x > 0 || c.pos_y > 0) && <span> · ({c.pos_x}, {c.pos_y}){c.radius > 0 ? ` r${c.radius}` : ''}</span>}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-4">
            <div className="mb-2 text-xs uppercase tracking-wide text-[var(--muted)]">Rewards</div>
            {rewards.length === 0 && <div className="text-sm text-[var(--muted)]">No rewards recorded.</div>}
            <div className="flex flex-wrap gap-2">
              {rewards.map((r, i) => (
                r.reward_type === 'ITEM' ? (
                  <Link key={i} href={`/item/${r.para1}`} className="chip hover:border-[var(--accent)]" style={{ color: 'var(--gold)' }}>
                    {describeReward(r)}
                  </Link>
                ) : (
                  <span key={i} className="chip">{describeReward(r)}</span>
                )
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card p-4">
        <div className="mb-2 text-xs uppercase tracking-wide text-[var(--muted)]">Quest Chain</div>
        <QuestChain questId={id} />
      </div>
    </div>
  );
}
