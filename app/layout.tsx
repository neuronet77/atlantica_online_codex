import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { CLIENT } from '@/lib/client';

export const metadata: Metadata = {
  title: 'Atlantica Quest Codex',
  description: 'Searchable database of Atlantica Online quests — narrative, goals, rewards, and quest chains.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[rgba(11,15,26,0.85)] backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="text-[var(--gold)] text-xl">⚔</span>
              <span>Atlantica <span className="text-[var(--gold)]">Codex</span></span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              <Link href="/quests" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Quests</Link>
              <Link href="/items" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Items</Link>
              <Link href="/sets" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Sets</Link>
              <Link href="/monsters" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Monsters</Link>
              <Link href="/npcs" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">NPCs</Link>
              <Link href="/classes" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Classes</Link>
              <Link href="/mercs" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Mercs</Link>
              <Link href="/maps" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Maps</Link>
              <Link href="/shops" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Shops</Link>
              <span className="mx-1 text-[var(--border)]">·</span>
              <Link href="/skills/magic" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Magic</Link>
              <Link href="/skills/craft" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Craft</Link>
              <Link href="/combos" className="rounded-md px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--panel-2)] hover:text-[var(--text)]">Combos</Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-5 py-6">{children}</main>
        <footer className="mx-auto max-w-6xl space-y-2 px-5 py-10 text-xs text-[var(--muted)]">
          <div>
            Data extracted from the <strong className="font-medium text-[var(--text)]">{CLIENT.service}</strong> client
            ({CLIENT.region} · {CLIENT.version}), operated by {CLIENT.operator}.
          </div>
          <div>© 2025–{new Date().getFullYear()} <a href="https://illerbyte.de" target="_blank" rel="noreferrer" className="text-[var(--muted)] underline decoration-dotted underline-offset-2 hover:text-[var(--text)]">illerbyte.de</a></div>
          <div className="max-w-3xl leading-relaxed">
            Atlantica Online and all related names, characters, images, and trademarks are the property of their respective owners.
            This is an unofficial, fan-made reference tool and is <strong>not affiliated with, endorsed by, or sponsored by</strong> NDOORS
            Corporation, Valofe, or the operators of Atlantica Online. All game data remains the property of its respective owners
            and is presented here for reference purposes only.
          </div>
        </footer>
      </body>
    </html>
  );
}
