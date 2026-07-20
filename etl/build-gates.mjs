// Gates / portals / entrances from NMap/GateInfo.ndt.
// Each gate sits on a source map at (siSrcMapX,siSrcMapY) and leads to a destination map.
// These are the town entrances (on region maps), dungeon/field entrances, and general portals.
// Coordinates share the spawn world system, so the same world->pixel transform places them.
// Run: node etl/build-gates.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;

// gate name text (TxtNum -> English); names the instanced dungeon/boss entrances that have no dst map
const gateText = new Map();
for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_Gate_${LANG}.ntx`).split(/\r?\n/)) {
  const f = l.split('\t'); if (/^\d+$/.test(f[0])) gateText.set(+f[0], f[1]);
}

const L = decryptToText(S + 'NMap/GateInfo.ndt').split(/\r?\n/);
const di = L.findIndex(l => l.trim() === '<Data>');
const h = L[di + 1].split('\t');
const col = n => h.indexOf(n);
const iU = col('GateUnique'), iTxt = col('TxtNum'), iSrc = col('siSrcMapIndex'),
      iSx = col('siSrcMapX'), iSy = col('siSrcMapY'), iDst = col('siDstMapIndex'),
      iType = col('GateType');

const rows = [];
const seen = new Set();
for (let i = di + 2; i < L.length; i++) {
  const f = L[i].split('\t');
  if (!/^\d+$/.test(f[iU])) continue;
  const src = +f[iSrc], sx = +f[iSx], sy = +f[iSy], dst = +f[iDst];
  if (sx <= 0 && sy <= 0) continue;               // placeholder / invalid rows
  if (src === dst) continue;                       // no self-gates
  const key = src + '|' + sx + '|' + sy + '|' + dst;
  if (seen.has(key)) continue; seen.add(key);
  rows.push([+f[iU], src, sx, sy, dst, +f[iType] || 0, +f[iTxt] || 0, gateText.get(+f[iTxt]) || null]);
}

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
await c.query(`DROP TABLE IF EXISTS gates;
  CREATE TABLE gates (
    gate_unique INT,
    src_map INT NOT NULL,
    src_x INT, src_y INT,
    dst_map INT NOT NULL,
    gate_type INT,
    txt_num INT,
    name VARCHAR(120),
    KEY (src_map), KEY (dst_map)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
for (let i = 0; i < rows.length; i += 500) await c.query('INSERT INTO gates (gate_unique,src_map,src_x,src_y,dst_map,gate_type,txt_num,name) VALUES ?', [rows.slice(i, i + 500)]);

const [[n]] = await c.query('SELECT COUNT(*) n FROM gates');
const [[srcMaps]] = await c.query('SELECT COUNT(DISTINCT src_map) n FROM gates');
const [top] = await c.query(`SELECT g.src_map, mn.name, COUNT(*) n FROM gates g LEFT JOIN map_names mn ON mn.map_index=g.src_map GROUP BY g.src_map ORDER BY n DESC LIMIT 5`);
console.log(`gates: ${n.n} across ${srcMaps.n} source maps.`);
console.log('top source maps:', top.map(r => `${r.name || '#' + r.src_map}(${r.n})`).join(', '));
await c.end();
