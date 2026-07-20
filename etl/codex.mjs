#!/usr/bin/env node
// Atlantica Codex build CLI — the single entry point for all scrapers + image converters.
// Reads .env (GAME_CLIENT_DIR, DB_*) via ./config.mjs. Everything derives from the game client.
// Usage:
//   node etl/codex.mjs build      # create DB (if needed) + fill the ENTIRE DB from the client
//   node etl/codex.mjs init       # just create the database, then exit
//   node etl/codex.mjs items      # rebuild a single domain (items | quests | maps | …)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { GAME_DIR, DB, ensureDatabase } from './config.mjs';

// each domain = ordered list of ETL steps. Order across domains matters (items first: names feed the rest).
const DOMAINS = {
  items:    ['build-items.mjs'],
  crafting: ['build-crafting.mjs'],
  sets:     ['build-sets.mjs'],
  artifacts:['build-artifacts.mjs'],
  quests:   ['parse-quests.mjs', 'load-quests.mjs', 'update-item-names.mjs', 'update-map-names.mjs', 'derive-facets.mjs'],
  monsters: ['parse-drops.mjs', 'load-monsters.mjs', 'build-monster-stats.mjs'],
  npcs:     ['build-npcs.mjs'],
  mercs:    ['build-mercs.mjs', 'build-recruit.mjs', 'build-merc-grades.mjs'],
  classes:  ['build-classes.mjs'],
  shops:    ['build-shop.mjs'],
  spawns:   ['build-spawns.mjs'],
  maps:     ['build-map-meta.mjs', 'build-map-images.mjs', 'build-gates.mjs'],
  skills:   ['build-skills.mjs', 'build-magic-stats.mjs', 'build-combos.mjs'],
  icons:    ['build-icons.mjs'],
  boxes:    ['build-boxes.mjs'],
};
const ORDER = ['items', 'crafting', 'quests', 'monsters', 'skills', 'icons', 'boxes', 'npcs', 'mercs', 'classes', 'shops', 'spawns', 'maps', 'sets', 'artifacts'];

function run(script) {
  console.log(`\n\x1b[36m▶ ${script}\x1b[0m`);
  const t = Date.now();
  execFileSync('node', ['etl/' + script], { stdio: 'inherit' });
  console.log(`\x1b[90m  (${((Date.now() - t) / 1000).toFixed(1)}s)\x1b[0m`);
}

function requireClient() {
  if (!GAME_DIR || GAME_DIR === '/' || !fs.existsSync(GAME_DIR)) {
    console.error(`\x1b[31m✗ Game client not found at "${GAME_DIR || '(unset)'}".\x1b[0m`);
    console.error('  Set GAME_CLIENT_DIR in .env (copy .env.example to .env). See README.md.');
    process.exit(1);
  }
}

const cmd = process.argv[2] || 'build';
try {
  if (cmd === 'init') {
    await ensureDatabase();
    console.log(`\x1b[32m✔ Database '${DB.database}' ready at ${DB.host}:${DB.port}.\x1b[0m`);
  } else if (cmd === 'build') {
    requireClient();
    console.log(`Client:   ${GAME_DIR}`);
    console.log(`Database: ${DB.user}@${DB.host}:${DB.port}/${DB.database}`);
    await ensureDatabase();
    console.log('\nBuilding the Atlantica Codex from the client…');
    for (const d of ORDER) { console.log(`\n\x1b[33m== ${d} ==\x1b[0m`); DOMAINS[d].forEach(run); }
    console.log('\n\x1b[32m✔ Codex build complete. Start the site with:  npm run dev\x1b[0m');
  } else if (DOMAINS[cmd]) {
    requireClient();
    await ensureDatabase();
    DOMAINS[cmd].forEach(run);
  } else {
    console.log('Atlantica Codex builder — reads paths/credentials from .env');
    console.log('Usage: node etl/codex.mjs [build|init|<domain>]');
    console.log('  build     create the DB and fill it from the client (' + ORDER.join(' → ') + ')');
    console.log('  init      create the database only');
    Object.entries(DOMAINS).forEach(([d, s]) => console.log(`  ${d.padEnd(9)} ${s.join(', ')}`));
  }
} catch (e) {
  console.error('\n\x1b[31m✗ build failed at a step above.\x1b[0m', e?.message || '');
  process.exit(1);
}
