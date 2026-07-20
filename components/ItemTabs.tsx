'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ItemIcon } from './ItemIcon';
import { ExpandableList } from './ExpandableList';
import { DataTable, type Column } from './DataTable';

type Dropper = { kind_id: number; name: string; level: number | null; type: string | null; rate: number; qty1: number; qty2: number };
type BoxContent = { item_id: number | null; item_name: string; qty: number; mode: string; image_file: number | null; image_font: number | null };
type FoundInBox = { box_id: number; name: string; mode: string };
type RecipeMat = { item_id: number; item_name: string; qty: number; image_file: number | null; image_font: number | null };
type UsedIn = { unique_id: number; name: string; item_type: string | null; grade: string | null; image_file: number | null; image_font: number | null; make_skill_level: number | null; need_qty: number };
type QuestReward = { quest_unique: number; title: string; accept_level: number };
type Recipe = { make_skill_level: number; work: number; product_qty: number };

const MODE_LABEL: Record<string, string> = { SELECT: 'select one', ALL: 'contains all', RANDOM: 'random reward', ROULETTE: 'roulette board' };

function RateBar({ rate }: { rate: number }) {
  const w = Math.max(3, Math.min(100, rate));
  const color = rate >= 50 ? '#2a9d8f' : rate >= 5 ? '#e9c46a' : '#5b8cff';
  return <span className="h-2 w-16 overflow-hidden rounded-full bg-[var(--panel-2)]"><span className="block h-full rounded-full" style={{ width: `${w}%`, background: color }} /></span>;
}
function Head({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 text-xs uppercase tracking-wide text-[var(--muted)]">{children}</div>;
}

export function ItemTabs(props: {
  droppers: Dropper[]; boxContents: BoxContent[]; boxMode?: string; foundInBoxes: FoundInBox[];
  recipe: Recipe | null; recipeMats: RecipeMat[]; usedIn: UsedIn[]; questRewards: QuestReward[];
}) {
  const { droppers, boxContents, boxMode, foundInBoxes, recipe, recipeMats, usedIn, questRewards } = props;

  const tabs: { key: string; label: string; count?: number }[] = [];
  const hasSource = droppers.length || foundInBoxes.length || questRewards.length;
  if (boxContents.length) tabs.push({ key: 'box', label: 'Box contents', count: boxContents.length });
  if (recipe) tabs.push({ key: 'recipe', label: 'Craft recipe' });
  if (hasSource) tabs.push({ key: 'source', label: 'Source', count: droppers.length + foundInBoxes.length + questRewards.length });
  if (usedIn.length) tabs.push({ key: 'used', label: 'Used to craft', count: usedIn.length });

  const [active, setActive] = useState(tabs[0]?.key);

  const dropperCols: Column<Dropper>[] = [
    { key: 'rate', header: 'Rate', align: 'right', render: d => <span style={{ color: d.rate >= 50 ? '#2a9d8f' : d.rate >= 5 ? 'var(--gold)' : 'var(--muted)' }}>{d.rate}%</span>, sort: d => d.rate },
    { key: 'name', header: 'Monster', render: d => <span className="font-medium">{d.name}</span>, sort: d => d.name },
    { key: 'level', header: 'Level', align: 'right', render: d => d.level ?? '—', sort: d => d.level ?? -1 },
    { key: 'type', header: 'Type', render: d => (d.type || '—').replace(/^SYN_/, ''), sort: d => d.type },
    { key: 'qty', header: 'Qty', align: 'right', sortable: false, render: d => (d.qty1 > 1 || d.qty2 > 1) ? `${d.qty1}${d.qty2 > d.qty1 ? '–' + d.qty2 : ''}` : '1' },
  ];
  const boxCols: Column<BoxContent>[] = [
    { key: 'icon', header: '', sortable: false, width: '44px', render: b => <ItemIcon file={b.image_file} font={b.image_font} size={32} /> },
    { key: 'name', header: 'Item', render: b => b.item_name, sort: b => b.item_name },
    { key: 'qty', header: 'Qty', align: 'right', render: b => b.qty > 1 ? `×${b.qty.toLocaleString('en-US')}` : '', sort: b => b.qty },
  ];
  const usedCols: Column<UsedIn>[] = [
    { key: 'icon', header: '', sortable: false, width: '44px', render: u => <ItemIcon file={u.image_file} font={u.image_font} size={32} /> },
    { key: 'name', header: 'Item', render: u => <span className="font-medium">{u.name}</span>, sort: u => u.name },
    { key: 'need_qty', header: 'Need', align: 'right', render: u => <span className="text-[var(--gold)]">×{u.need_qty}</span>, sort: u => u.need_qty },
    { key: 'item_type', header: 'Type', render: u => <span className="text-[var(--muted)]">{u.item_type || '—'}</span>, sort: u => u.item_type },
    { key: 'grade', header: 'Grade', render: u => u.grade ? u.grade.toLowerCase() : '—', sort: u => u.grade },
    { key: 'make_skill_level', header: 'Craft Lv', align: 'right', render: u => u.make_skill_level ?? '—', sort: u => u.make_skill_level ?? -1 },
  ];
  const questCols: Column<QuestReward>[] = [
    { key: 'accept_level', header: 'Level', render: q => <span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ background: 'var(--gold)22', color: 'var(--gold)' }}>Lv {q.accept_level}</span>, sort: q => q.accept_level },
    { key: 'title', header: 'Quest', render: q => <span className="font-medium">{q.title || `Quest ${q.quest_unique}`}</span>, sort: q => q.title },
  ];
  const boxSrcCols: Column<FoundInBox>[] = [
    { key: 'name', header: 'Box', render: b => <span className="font-medium">{b.name}</span>, sort: b => b.name },
    { key: 'mode', header: 'Type', render: b => <span className="text-[var(--muted)]">{MODE_LABEL[b.mode] || b.mode}</span>, sort: b => b.mode },
  ];
  if (!tabs.length) return null;

  return (
    <div className="card overflow-hidden p-0">
      <div className="flex flex-wrap border-b border-[var(--border)]">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setActive(t.key)}
            className={`px-4 py-3 text-sm font-medium transition-colors ${active === t.key ? 'border-b-2 border-[var(--accent)] text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}>
            {t.label}{t.count != null ? <span className="ml-1.5 text-xs text-[var(--muted)]">{t.count}</span> : null}
          </button>
        ))}
      </div>

      <div className="p-4">
        {active === 'box' && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <Head>Box contents</Head>
              <div className="text-xs" style={{ color: 'var(--gold)' }}>{MODE_LABEL[boxMode!] || boxMode} · {boxContents.length} item{boxContents.length !== 1 ? 's' : ''}</div>
            </div>
            <DataTable columns={boxCols} rows={boxContents} rowKey={(b, i) => b.item_id ?? 'x' + i} rowHref={b => b.item_id ? `/item/${b.item_id}` : undefined} limit={30} initialSort="name" />
          </div>
        )}

        {active === 'recipe' && recipe && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <Head>Craft recipe</Head>
              <div className="text-xs text-[var(--muted)]">craft skill Lv {recipe.make_skill_level} · {recipe.work.toLocaleString('en-US')} work{recipe.product_qty > 1 ? ` · makes ×${recipe.product_qty}` : ''}</div>
            </div>
            <div className="flex flex-col gap-1">
              {recipeMats.map((mt, i) => (
                <Link key={i} href={`/item/${mt.item_id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-[var(--panel-2)]">
                  <ItemIcon file={mt.image_file} font={mt.image_font} size={32} />
                  <span className="w-12 text-right text-sm tabular-nums text-[var(--gold)]">×{mt.qty}</span>
                  <span className="flex-1">{mt.item_name || `#${mt.item_id}`}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {active === 'source' && (
          <div className="flex flex-col gap-5">
            {droppers.length > 0 && (
              <div>
                <Head>Dropped by monsters ({droppers.length})</Head>
                <DataTable columns={dropperCols} rows={droppers} rowKey={(d, i) => d.kind_id + '-' + i} rowHref={d => `/monster/${d.kind_id}`} limit={30} initialSort="rate" initialDir="desc" />
              </div>
            )}
            {foundInBoxes.length > 0 && (
              <div>
                <Head>Obtained from boxes ({foundInBoxes.length})</Head>
                <DataTable columns={boxSrcCols} rows={foundInBoxes} rowKey={b => b.box_id} rowHref={b => `/item/${b.box_id}`} limit={20} initialSort="name" />
              </div>
            )}
            {questRewards.length > 0 && (
              <div>
                <Head>Also a reward from these quests ({questRewards.length})</Head>
                <DataTable columns={questCols} rows={questRewards} rowKey={q => q.quest_unique} rowHref={q => `/quest/${q.quest_unique}`} limit={20} initialSort="accept_level" />
              </div>
            )}
          </div>
        )}

        {active === 'used' && (
          <div>
            <Head>Used to craft ({usedIn.length})</Head>
            <DataTable columns={usedCols} rows={usedIn} rowKey={u => u.unique_id} rowHref={u => `/item/${u.unique_id}`} limit={30} initialSort="name" />
          </div>
        )}
      </div>
    </div>
  );
}
