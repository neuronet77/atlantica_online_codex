// Central config for the whole ETL pipeline. Reads .env at the project root so every
// scraper/converter shares one game-client path and one set of DB credentials.
// (The Next.js app reads the same DB_* vars via lib/db.ts — Next loads .env automatically.)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// minimal .env loader (no dependency) — .env.local overrides .env; real process.env wins over both
for (const file of ['.env', '.env.local']) {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    if (/^\s*#/.test(line) || !line.includes('=')) continue;
    const i = line.indexOf('=');
    const key = line.slice(0, i).trim();
    const val = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

const slash = s => (s || '').replace(/\\/g, '/').replace(/\/?$/, '/'); // normalize + ensure trailing slash

// GAME_DIR = the extracted Atlantica client folder (the single source of all data).
export const GAME_DIR = slash(process.env.GAME_CLIENT_DIR);

// language code for the client's localized text tables: LANG/<LANG>/… and …_<LANG>.ntx/.ndt
export const LANG = (process.env.LANG_CODE || 'ENG').toUpperCase();

if (!process.env.GAME_CLIENT_DIR) console.warn('⚠  GAME_CLIENT_DIR is not set in .env — client extraction steps will fail.');

export const DB = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'root',
  database: process.env.DB_NAME || 'ao-quests',
  charset: 'utf8mb4',
};

// connect to the ao-quests database (optionally with extra options, e.g. { multipleStatements: true })
export async function db(extra = {}) {
  const mysql = (await import('mysql2/promise')).default;
  return mysql.createConnection({ ...DB, ...extra });
}

// ensure the database itself exists (used by codex.mjs before running the domains)
export async function ensureDatabase() {
  const mysql = (await import('mysql2/promise')).default;
  const { database, ...server } = DB;
  const c = await mysql.createConnection(server);
  await c.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4`);
  await c.end();
  return database;
}
