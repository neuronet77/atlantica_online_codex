// Mercenary grade-up cost table (the "Legion Mercenary" enhance / compose / transfer / seal system).
// Global per-grade costs from CorpsSolClientComposeInfo.ndt (4 sections keyed by grade).
// Run: node etl/build-merc-grades.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;
const L = decryptToText(S + `LANG/${LANG}/CharInfo/CorpsSolClientComposeInfo.ndt`).split(/\r?\n/).map(l => l.split('\t'));

// each section is [Header] then //comment then grade rows until the next [ or <End>
function section(tag) {
  const start = L.findIndex(r => (r[0] || '').trim() === tag);
  const out = new Map();
  if (start < 0) return out;
  for (let i = start + 1; i < L.length; i++) {
    const r = L[i]; const c0 = (r[0] || '').trim();
    if (c0.startsWith('[') || c0.startsWith('<')) break;
    if (!/^\d+$/.test(c0)) continue;                 // skip //comment lines
    out.set(+c0, r);
  }
  return out;
}
const enhance = section('[CorpsSolComposeUpgrade]');   // grade -> gold
const compose = section('[CorpsSolComposeCompose]');   // grade -> exp
const transfer = section('[CorpsSolComposeGradeMove]'); // grade -> item,num
const seal = section('[CorpsSolComposeSeal]');          // grade -> item,num

const grades = new Set([...enhance.keys(), ...compose.keys(), ...transfer.keys(), ...seal.keys()]);
const rows = [...grades].sort((a, b) => a - b).map(g => [
  g,
  +(enhance.get(g)?.[1]) || 0,
  +(compose.get(g)?.[1]) || 0,
  +(transfer.get(g)?.[1]) || null, +(transfer.get(g)?.[2]) || null,
  +(seal.get(g)?.[1]) || null, +(seal.get(g)?.[2]) || null,
]);

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
await c.query(`DROP TABLE IF EXISTS merc_grades;
  CREATE TABLE merc_grades (
    grade INT PRIMARY KEY,
    enhance_gold BIGINT, compose_exp BIGINT,
    transfer_item INT, transfer_num INT,
    seal_item INT, seal_num INT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
if (rows.length) await c.query('INSERT INTO merc_grades (grade,enhance_gold,compose_exp,transfer_item,transfer_num,seal_item,seal_num) VALUES ?', [rows]);
console.log(`merc grade-up costs: ${rows.length} grade rows`);
await c.end();
