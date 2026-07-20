// Fix monster combat stats using the REAL CharAttackInfo columns.
// The old monsters_full.csv used template columns (MtLifeBase=1000, MtAC=500 — constant for every
// monster). The real, per-monster stats are: AC (phys def), MagicDef, and base stats Str/Vit/Int/Dex.
// There is no stored absolute HP (it's derived from Vit + level at runtime), so `hp` is cleared.
// Run: node etl/build-monster-stats.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB } from './config.mjs';

const S = GAME_DIR;
const num = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };

// kind_id -> Char
const kind2char = new Map();
for (const l of decryptToText(S + 'CharInfo/CharKindInfo.ndt').split(/\r?\n/)) {
  const f = l.split('\t'); if (/^KIND_/.test(f[0]) && /^\d+$/.test(f[1])) kind2char.set(+f[1], f[0].slice(5).toUpperCase());
}
// Char -> stat row
const ca = decryptToText(S + 'CharInfo/CharAttackInfo.ndt').split(/\r?\n/);
const h = ca[6].split('\t'); const ix = n => h.indexOf(n);
const C = { char: ix('Char'), ac: ix('AC'), mdef: ix('MagicDef'), str: ix('Str'), vit: ix('Vit'), intl: ix('Intl'), dex: ix('Dex') };
const byChar = new Map();
for (let i = 7; i < ca.length; i++) { const f = ca[i].split('\t'); if (f[C.char]) byChar.set(f[C.char].toUpperCase(), f); }

const pool = mysql.createPool({ ...DB, connectionLimit: 5 });
// add base-stat columns if missing
for (const col of ['str', 'vit', 'intl', 'dex']) {
  try { await pool.query(`ALTER TABLE monsters ADD COLUMN ${col} INT`); } catch { /* exists */ }
}

const kinds = (await pool.query('SELECT kind_id FROM monsters'))[0];
let fixed = 0, noRow = 0;
const chunk = [];
for (const { kind_id } of kinds) {
  const ch = kind2char.get(kind_id); const f = ch ? byChar.get(ch) : null;
  if (!f) { noRow++; continue; }
  const ac = num(f[C.ac]), mdef = num(f[C.mdef]), str = num(f[C.str]), vit = num(f[C.vit]), intl = num(f[C.intl]), dex = num(f[C.dex]);
  chunk.push([kind_id, ac, mdef, str, vit, intl, dex]);
  fixed++;
}
// batch update via CASE would be complex; do per-row prepared updates in chunks
const conn = await pool.getConnection();
for (const [kind_id, ac, mdef, str, vit, intl, dex] of chunk) {
  await conn.query('UPDATE monsters SET phys_def=?, magic_def=?, str=?, vit=?, intl=?, dex=?, hp=NULL WHERE kind_id=?',
    [ac, mdef, str, vit, intl, dex, kind_id]);
}
conn.release();

console.log(`monster stats fixed: ${fixed} (from CharAttackInfo AC/MagicDef/Str/Vit/Int/Dex) · ${noRow} kinds had no CharAttackInfo row`);
console.log('sample:', (await pool.query('SELECT name, level, phys_def, magic_def, str, vit, intl, dex FROM monsters WHERE kind_id IN (212,246,216,1334)'))[0]);
await pool.end();
