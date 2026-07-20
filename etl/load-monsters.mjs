// Create + load the monsters and monster_drops tables. CLIENT-ONLY.
// Monster roster + difficulty/party from CharInfo/CharMonsterInfo.ndt; level/type/elements/skills from
// CharInfo/CharAttackInfo.ndt; names from etl/kind-names.json + drops from etl/drops.json (both produced
// by parse-drops.mjs from the client). Absolute stats (AC/MagicDef/Str/Vit/Int/Dex) are then set by
// build-monster-stats.mjs. Run: node etl/load-monsters.mjs
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR as S, DB } from './config.mjs';

const drops = JSON.parse(fs.readFileSync('etl/drops.json', 'utf8'));
const kindNames = JSON.parse(fs.readFileSync('etl/kind-names.json', 'utf8'));
const up = s => (s || '').trim().toUpperCase();

// char <-> kind id (CharKindInfo: KIND_<char> -> code)
const char2kind = new Map();
for (const l of decryptToText(S + 'CharInfo/CharKindInfo.ndt').split(/\r?\n/)) {
  const f = l.split('\t'); if (/^KIND_/.test(f[0]) && /^\d+$/.test(f[1])) char2kind.set(up(f[0].slice(5)), +f[1]);
}
// CharMonsterInfo: char -> { difficulty (Type field), party }
const cm = decryptToText(S + 'CharInfo/CharMonsterInfo.ndt').split(/\r?\n/);
const cmh = cm[5].split('\t'); const iParty = cmh.indexOf('PartyNum'), iDiff = cmh.indexOf('Type');
const monsterChar = new Map();
for (let i = 6; i < cm.length; i++) { const f = cm[i].split('\t'); const c = up(f[0]); if (c && !c.startsWith('//') && !c.startsWith('<')) monsterChar.set(c, { party: +f[iParty] || 0, diff: f[iDiff] || null }); }

// CharAttackInfo: char -> { level, type(synastry), elements, skills }
const ca = decryptToText(S + 'CharInfo/CharAttackInfo.ndt').split(/\r?\n/);
const cah = ca[6].split('\t'); const ai = n => cah.indexOf(n);
const iAChar = ai('Char'), iLv = ai('Level'), iSyn = ai('Synastry'), iEF = ai('E_FIRE'), iEW = ai('E_WATER'), iEG = ai('E_GRASS');
const iMagic = [ai('Magic'), ai('Magic2'), ai('Magic3'), ai('Magic4'), ai('Magic5')];
const attack = new Map();
for (let i = 7; i < ca.length; i++) {
  const f = ca[i].split('\t'); const c = up(f[iAChar]); if (!c) continue;
  attack.set(c, {
    level: +f[iLv] || 0, type: f[iSyn] || null,
    ef: +f[iEF] || 0, ew: +f[iEW] || 0, eg: +f[iEG] || 0,
    skills: iMagic.map(x => f[x]).filter(s => s && s !== 'NULL' && /^MAGIC_/.test(s)).join(', '),
  });
}

// stats per kind = monster chars joined to their attack row
const stats = new Map();
for (const [ch, mi] of monsterChar) {
  const kid = char2kind.get(ch); if (!kid) continue;
  const at = attack.get(ch) || {};
  stats.set(kid, { level: at.level ?? 0, type: at.type ?? null, difficulty: mi.diff, party: mi.party, ef: at.ef ?? 0, ew: at.ew ?? 0, eg: at.eg ?? 0, skills: at.skills || '' });
}

// all kinds = monster-stat kinds ∪ drop kinds
const kinds = new Set([...stats.keys(), ...drops.map(d => d.kindId)]);

const pool = mysql.createPool({ ...DB, connectionLimit: 5 });
await pool.query('DROP TABLE IF EXISTS monster_drops');
await pool.query('DROP TABLE IF EXISTS monsters');
await pool.query(`CREATE TABLE monsters (
  kind_id INT PRIMARY KEY, name VARCHAR(160), level INT, type VARCHAR(32), difficulty VARCHAR(16),
  party_num INT, hp BIGINT, phys_def BIGINT, magic_def BIGINT, e_fire INT, e_water INT, e_grass INT,
  skills VARCHAR(255), has_stats TINYINT DEFAULT 0, drop_count INT DEFAULT 0,
  INDEX idx_name (name), INDEX idx_level (level), INDEX idx_type (type), INDEX idx_diff (difficulty)
) ENGINE=InnoDB`);
await pool.query(`CREATE TABLE monster_drops (
  id INT AUTO_INCREMENT PRIMARY KEY, kind_id INT, block CHAR(1), item_id INT, item_name VARCHAR(256),
  rate DECIMAL(6,2), qty1 INT, qty2 INT,
  INDEX idx_kind (kind_id), INDEX idx_item (item_id), INDEX idx_itemname (item_name), INDEX idx_rate (rate)
) ENGINE=InnoDB`);

const dropCountByKind = {};
for (const d of drops) dropCountByKind[d.kindId] = (dropCountByKind[d.kindId] || 0) + 1;

const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));
const mrows = [...kinds].map(k => {
  const s = stats.get(k);
  return [k, kindNames[k] || `Kind ${k}`, s?.level ?? null, s?.type ?? null, s?.difficulty ?? null,
    s?.party ?? null, null, null, null, s?.ef ?? null, s?.ew ?? null, s?.eg ?? null,
    s?.skills || null, s ? 1 : 0, dropCountByKind[k] || 0];
});
for (const c of chunk(mrows, 500)) await pool.query('INSERT INTO monsters (kind_id,name,level,type,difficulty,party_num,hp,phys_def,magic_def,e_fire,e_water,e_grass,skills,has_stats,drop_count) VALUES ?', [c]);

const drows = drops.map(d => [d.kindId, d.block, d.itemId, d.itemName, d.rate, d.qty1, d.qty2]);
for (const c of chunk(drows, 1000)) await pool.query('INSERT INTO monster_drops (kind_id,block,item_id,item_name,rate,qty1,qty2) VALUES ?', [c]);

console.log(`monsters: ${mrows.length} (${[...stats.keys()].length} with stats) · drops: ${drows.length}`);
await pool.end();
