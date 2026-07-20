import Link from 'next/link';
import { q } from '@/lib/db';
import { CLIENT } from '@/lib/client';
import { GlobalSearch } from '@/components/GlobalSearch';

export const dynamic = 'force-dynamic';

async function count(sql: string): Promise<number> {
  try { return (await q<{ n: number }>(sql))[0]?.n ?? 0; } catch { return 0; }
}

export default async function HomePage() {
  const [quests, items, sets, monsters, npcs, mercs, shops, spawnsMaps, magic, craft, combos] = await Promise.all([
    count('SELECT COUNT(*) n FROM quests'),
    count('SELECT COUNT(*) n FROM items'),
    count('SELECT COUNT(*) n FROM item_sets'),
    count('SELECT COUNT(*) n FROM monsters'),
    count('SELECT COUNT(*) n FROM npcs'),
    count('SELECT COUNT(*) n FROM mercs'),
    count('SELECT COUNT(*) n FROM shop_items'),
    count('SELECT COUNT(DISTINCT map_index) n FROM spawns'),
    count("SELECT COUNT(*) n FROM skills WHERE skill_class = 'MAGIC'"),
    count("SELECT COUNT(*) n FROM skills WHERE skill_class = 'CRAFT'"),
    count('SELECT COUNT(*) n FROM combos'),
  ]);
  const drops = await count('SELECT COUNT(*) n FROM monster_drops');
  const artifacts = await count('SELECT COUNT(*) n FROM artifact_options');
  const classes = await count('SELECT COUNT(*) n FROM classes');

  const cards: { href: string; emoji: string; title: string; count: number; sub: string; color: string }[] = [
    { href: '/quests', emoji: '📜', title: 'Quests', count: quests, sub: 'chains, rewards, NPCs', color: 'var(--accent)' },
    { href: '/items', emoji: '🎒', title: 'Items', count: items, sub: 'icons, crafting, drops, prices', color: 'var(--gold)' },
    { href: '/sets', emoji: '💠', title: 'Equipment Sets', count: sets, sub: 'set bonuses by piece count', color: '#c77dff' },
    { href: '/monsters', emoji: '👹', title: 'Monsters', count: monsters, sub: `stats, skills & ${drops.toLocaleString('en-US')} drops`, color: '#ef476f' },
    { href: '/maps', emoji: '🗺️', title: 'Maps', count: spawnsMaps, sub: 'real textures, spawn pins, portals', color: '#2a9d8f' },
    { href: '/npcs', emoji: '🧑', title: 'NPCs', count: npcs, sub: 'quests, shops, locations', color: 'var(--accent)' },
    { href: '/classes', emoji: '⚔️', title: 'Classes', count: classes, sub: 'your character + specializations', color: 'var(--gold)' },
    { href: '/mercs', emoji: '🛡️', title: 'Mercenaries', count: mercs, sub: 'formation units & recruit costs', color: 'var(--accent)' },
    { href: '/shops', emoji: '🏪', title: 'Shops', count: shops, sub: 'NPC merchant catalogs', color: 'var(--gold)' },
    { href: '/skills/magic', emoji: '✨', title: 'Magic Skills', count: magic, sub: 'element, target, effect', color: '#5b8cff' },
    { href: '/skills/craft', emoji: '🔨', title: 'Craft Skills', count: craft, sub: 'weapon, armor & life crafting', color: '#2a9d8f' },
    { href: '/combos', emoji: '🔗', title: 'Combo Magic', count: combos, sub: 'skill-chain transformations', color: '#c77dff' },
    { href: '/artifacts', emoji: '🔮', title: 'Artifacts', count: artifacts, sub: 'socket engraving options', color: 'var(--gold)' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="card p-8 text-center">
        <div className="text-3xl font-bold tracking-tight">Atlantica <span className="text-[var(--gold)]">Codex</span></div>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-[var(--muted)]">
          A fan-made reference for Atlantica Online — quests, items, monsters, maps, mercenaries and more,
          extracted straight from the game client and fully cross-linked.
        </p>
        <GlobalSearch />
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <span className="chip">{CLIENT.service}</span>
          <span className="chip">{CLIENT.region}</span>
          <span className="chip" style={{ color: 'var(--gold)' }}>{CLIENT.version}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(c => (
          <Link key={c.href} href={c.href} className="card flex items-center gap-4 p-4 transition hover:border-[var(--accent)]">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>{c.emoji}</div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <h2 className="text-base font-semibold">{c.title}</h2>
                <span className="text-sm font-medium tabular-nums" style={{ color: c.color }}>{c.count.toLocaleString('en-US')}</span>
              </div>
              <p className="truncate text-xs text-[var(--muted)]">{c.sub}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
