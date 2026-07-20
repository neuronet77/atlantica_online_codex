// magic_stats: MAGIC_kind -> combat stats, straight from Magic.ndt (reliable, keyed by kind — unlike
// the English-name merge). Used to render a monster's innate skills with correct element/target/AP/etc.
// The English name isn't reliably linkable to a kind, so we show a humanized kind label.
// Run: node etl/build-magic-stats.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB } from './config.mjs';

const S = GAME_DIR;
const strip = (s, re) => (s || '').replace(re, '').replace(/_/g, ' ').trim().toLowerCase() || null;
const num = s => parseInt((s || '').replace(/[^\d-]/g, ''), 10) || 0;
const humanize = k => (k || '').replace(/^MAGIC_/, '').toLowerCase().replace(/(\d+)/g, ' $1').replace(/\s+/g, ' ').trim()
  .replace(/\b\w/g, c => c.toUpperCase());

const mag = decryptToText(S + 'Magic/Magic.ndt').split(/\r?\n/);
const hi = mag.findIndex(l => l.split('\t')[0].trim() === 'Magic_Kind');
const h = mag[hi].split('\t'); const ci = n => h.indexOf(n);
const C = { kind: ci('Magic_Kind'), grade: ci('Grade'), type: ci('MagicType'), el: ci('Category'), tgt: ci('EndowedObj'), reach: ci('Reach'), grid: ci('Grid'), ap: ci('ActivePower'), cool: ci('CoolTime'), mp: ci('ConsMP'), hp: ci('EndowedAmount_HP'), atk: ci('EndowedAmount_AttackPowerDamageRate') };

const best = new Map(); // kind -> {grade, fields}
for (let i = hi + 1; i < mag.length; i++) {
  const f = mag[i].split('\t'); const k = f[C.kind]; if (!/^MAGIC_/.test(k)) continue;
  const g = num(f[C.grade]);
  if (!best.has(k) || g > best.get(k).g) best.set(k, { g, f });
}

const rows = [];
for (const [kind, { f }] of best) {
  rows.push([
    kind, humanize(kind),
    strip(f[C.type], /^$/), strip(f[C.el], /^CTGRY_/), strip(f[C.tgt], /^$/), strip(f[C.grid], /^(BF_)?AT_GRID_/),
    num(f[C.reach]), num(f[C.ap]), num(f[C.cool]), num(f[C.mp]), num(f[C.hp]), num(f[C.atk]),
  ]);
}

const pool = mysql.createPool({ ...DB, connectionLimit: 5 });
await pool.query('DROP TABLE IF EXISTS magic_stats');
await pool.query(`CREATE TABLE magic_stats (
  magic_kind VARCHAR(64) PRIMARY KEY, label VARCHAR(96),
  type VARCHAR(16), element VARCHAR(24), target VARCHAR(32), shape VARCHAR(32),
  reach INT, ap_cost INT, cooltime INT, mp_cost INT, d_hp BIGINT, atk_dmg_rate INT
) ENGINE=InnoDB`);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));
for (const c of chunk(rows, 500)) await pool.query('INSERT INTO magic_stats (magic_kind,label,type,element,target,shape,reach,ap_cost,cooltime,mp_cost,d_hp,atk_dmg_rate) VALUES ?', [c]);

console.log(`magic_stats: ${rows.length} kinds (from Magic.ndt, max grade). Reliable per-kind stats.`);
console.log('sample:', (await pool.query("SELECT label,element,target,shape,ap_cost,d_hp FROM magic_stats WHERE magic_kind IN ('MAGIC_LIGHTNING1','MAGIC_FLAMESWORD','MAGIC_REVIVALAUTH')"))[0]);
await pool.end();
