# Atlantica Codex

A fan-made reference site for **Atlantica Online**, built entirely from data extracted out of the game
client. Quests, items (with icons), equipment sets, artifacts, monsters (stats/drops/locations), maps
(real textures + spawn/portal pins), NPCs, main-character classes, mercenaries, shops, skills and combos —
all cross-linked, with a global search.

Stack: Next.js 14 (App Router, TypeScript) · Tailwind · MariaDB/MySQL · a Node ETL pipeline. Everything is
reproducible from the client via one command.

## Prerequisites

- **Node.js 20+**
- **MariaDB or MySQL** running locally
- An installed/extracted **Atlantica Global** client folder — the single source of all data

Everything is derived from the client's own files (no external data dumps required).

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure** — copy the example env and fill in your client path + DB credentials:
   ```bash
   cp .env.example .env
   ```
   ```ini
   GAME_CLIENT_DIR=C:/Path/To/Atlantica Global   # the game install folder (the only data source)
   LANG_CODE=ENG                                 # client language: LANG/<CODE>/… (ENG, GER, RUS, …)
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=your_password
   DB_NAME=ao-quests
   ```
   The website and the ETL both read this one file.

3. **Build the database from the client** — single entry point; creates the DB, then runs every scraper +
   image converter in order:
   ```bash
   npm run codex          # == node etl/codex.mjs build
   ```
   This decrypts the client's `.ndt`/`.ntx` tables, cracks the binary `.dat` files, decodes the item-icon
   atlases and the obfuscated map textures, and fills every table. A few minutes on first run.

4. **Run the site**
   ```bash
   npm run dev            # http://localhost:4000
   ```

## The `codex` CLI

`node etl/codex.mjs <command>`:

| command | what it does |
|---------|--------------|
| `build` | create the DB (if needed) and fill it from the client — the full pipeline |
| `init`  | create the database only, then exit |
| `<domain>` | rebuild a single domain: `items`, `quests`, `monsters`, `skills`, `icons`, `maps`, `mercs`, `classes`, `sets`, `artifacts`, `npcs`, `shops`, `spawns`, `boxes`, `crafting` |

Domains run in a dependency-aware order (items first — their names feed everything else).

## Layout

- `etl/config.mjs` — loads `.env`; exports `GAME_DIR`, `LANG`, `DB`, `db()`, `ensureDatabase()`.
  **Every ETL script imports its client path / language / credentials from here — nothing is hardcoded.**
- `etl/codex.mjs` — the build CLI (above).
- `etl/build-*.mjs`, `parse-*`, `load-*` — the individual scrapers / converters (one concern each).
- `etl/decrypt-ndt.mjs` — a standalone port of the client's `.ndt`/`.ntx` decryption (no `a.exe` needed).
- `lib/db.ts` — the app's DB pool (reads the same `DB_*` env vars; Next.js auto-loads `.env`).
- `app/`, `components/` — the Next.js site.
- `docs/dat/` — reverse-engineering notes on the client's binary formats (icon atlas, map DDS, spawn `.dat`, …).

## Notes

Data is extracted from the **Atlantica Global** (English) client, operated by Valofe. This is an unofficial,
fan-made reference and is not affiliated with, endorsed by, or sponsored by NDOORS/Valofe. All game data
remains the property of its respective owners.
