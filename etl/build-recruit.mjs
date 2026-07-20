// Mercenary recruitment cost/requirements from CharInfo OneLevelSolInfo (per-Sol employ table).
// To recruit a merc you pay Price gold + CrystalNum x Crystal item + AtlasNum x Atlas item,
// and need character level >= NeedLevel. Joined to mercs by char_code.
// Run: node etl/build-recruit.mjs   (after build-mercs.mjs)
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;
const L = decryptToText(S + `LANG/${LANG}/CharInfo/OneLevelSolInfo_${LANG}.ndt`).split(/\r?\n/);
const di = L.findIndex(l => l.trim() === '<Data>');
const h = L[di + 1].split('\t');
const ci = n => h.indexOf(n);
const iChar = 0, iPrice = ci('Price'), iLv = ci('NeedLevel'), iCU = ci('CrystalUnique'),
      iCN = ci('CrystalNum'), iAU = ci('AtlasUnique'), iAN = ci('AtlasNum');

const recruit = new Map();                        // CHAR -> costs
for (let i = di + 2; i < L.length; i++) {
  const f = L[i].split('\t');
  const ch = (f[iChar] || '').trim();
  if (!ch || ch.startsWith('<') || ch.startsWith('/') || ch.startsWith('[')) continue;
  recruit.set(ch.toUpperCase(), {
    price: +f[iPrice] || 0, lv: +f[iLv] || 0,
    cu: +f[iCU] || 0, cn: +f[iCN] || 0, au: +f[iAU] || 0, an: +f[iAN] || 0,
  });
}

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
const [mercs] = await c.query('SELECT kind_id, char_code FROM mercs WHERE char_code IS NOT NULL');
const rows = [];
for (const m of mercs) {
  const r = recruit.get((m.char_code || '').toUpperCase());
  if (!r) continue;
  rows.push([m.kind_id, r.price, r.lv, r.cu || null, r.cn || null, r.au || null, r.an || null]);
}

await c.query(`DROP TABLE IF EXISTS merc_recruit;
  CREATE TABLE merc_recruit (
    kind_id INT PRIMARY KEY,
    price INT, need_level INT,
    crystal_id INT, crystal_num INT,
    atlas_id INT, atlas_num INT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
for (let i = 0; i < rows.length; i += 500) await c.query('INSERT INTO merc_recruit (kind_id,price,need_level,crystal_id,crystal_num,atlas_id,atlas_num) VALUES ?', [rows.slice(i, i + 500)]);

console.log(`merc recruitment: ${rows.length} mercs have recruit costs (of ${mercs.length} with a char code)`);
await c.end();
