// Combo magic from Magic/ComboMagicCheck.ndt.
// A combo: casting `add_magic` on a target already affected by `org_magic` transforms the
// result into the stronger `result_magic`. Codes resolve via magic_stats.
// Run: node etl/build-combos.mjs   (after skills/magic-stats)
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB } from './config.mjs';

const S = GAME_DIR;
const L = decryptToText(S + 'Magic/ComboMagicCheck.ndt').split(/\r?\n/);
const di = L.findIndex(l => l.trim() === '<Data>');

const rows = [];
let id = 1;
for (let i = di + 2; i < L.length; i++) {
  const f = L[i].split('\t').map(s => (s || '').trim());
  if (!/^MAGIC_/.test(f[0]) || !/^MAGIC_/.test(f[1]) || !/^MAGIC_/.test(f[2])) continue;
  rows.push([id++, f[0], f[1], f[2]]);   // add_magic, org_magic (on target), result_magic
}

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
await c.query(`DROP TABLE IF EXISTS combos;
  CREATE TABLE combos (
    id INT PRIMARY KEY,
    add_magic VARCHAR(48), org_magic VARCHAR(48), result_magic VARCHAR(48)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
if (rows.length) await c.query('INSERT INTO combos (id,add_magic,org_magic,result_magic) VALUES ?', [rows]);
console.log(`combos: ${rows.length}`);
await c.end();
