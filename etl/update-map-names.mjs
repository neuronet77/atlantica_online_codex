// Resolve quest map indices to names from the client (MapInfo.ndt + TextMgr_Map_ENG.ntx).
// Native decrypt, no a.exe. Run: node etl/update-map-names.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;

// TextMgr_Map_ENG: MapNameNum -> English name
const nameByNum = new Map();
for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_Map_${LANG}.ntx`).split(/\r?\n/)) {
  const f = l.split('\t');
  if (f.length >= 2 && /^\d+$/.test(f[0]) && f[1]) nameByNum.set(f[0], f[1].replace(/_/g, ' ').trim());
}

// MapInfo.ndt: MapIndex -> MapNameNum (header row starts with "MapIndex")
const mi = decryptToText(S + 'NMap/MapInfo.ndt').split(/\r?\n/);
let hi = mi.findIndex(l => l.split('\t')[0].trim() === 'MapIndex');
if (hi < 0) hi = 5;
const idxToName = new Map();
for (let i = hi + 1; i < mi.length; i++) {
  const f = mi[i].split('\t');
  if (f.length < 2) continue;
  const idx = f[0].trim(), num = f[1].trim();
  if (/^\d+$/.test(idx) && nameByNum.has(num)) idxToName.set(idx, nameByNum.get(num));
}
console.log(`map names resolved: ${idxToName.size}  (3000 = ${idxToName.get('3000')})`);

const pool = mysql.createPool({ ...DB, connectionLimit: 5 });
await pool.query('CREATE TABLE IF NOT EXISTS map_names (map_index INT PRIMARY KEY, name VARCHAR(256)) ENGINE=InnoDB');
await pool.query('TRUNCATE TABLE map_names');
const rows = [...idxToName.entries()].map(([i, n]) => [parseInt(i, 10), n]).filter(([i]) => i >= 0);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));
for (const c of chunk(rows, 1000)) await pool.query('INSERT IGNORE INTO map_names (map_index, name) VALUES ?', [c]);

const [r] = await pool.query(
  `UPDATE quest_conditions c JOIN map_names m ON c.map_index = m.map_index
   SET c.map_name = m.name WHERE c.map_index >= 0`);
console.log(`conditions with map name: ${r.affectedRows}`);
await pool.end();
console.log('DONE');
