// Artifact engraving (socket) options from Item/Data/Artifact/ArtifactSocketOption.ndt.
// 21 option types you can engrave onto an artifact socket, each with a value per rank (1-10).
// Type codes are self-descriptive (NameTextKey does not resolve); mapped to readable names below.
// `_RATE` options are percentage bonuses stored in basis points (value ÷ 100 = %); the rest are flat.
// Run: node etl/build-artifacts.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB } from './config.mjs';

const NAME = {
  LIFE: 'Health', MANA: 'Mana', STR: 'Strength', MAG: 'Magic', DEX: 'Dexterity', VIT: 'Vitality',
  HIT_EXP: 'Hit Rate', MAGIC_HIT_EXP: 'Magic Hit Rate',
  E_DAMAGE: 'Damage to Enemy', E_DAMAGE_RATE: 'Damage to Enemy',
  E_MAGIC_DAMAGE: 'Magic Damage to Enemy', E_MAGIC_DAMAGE_RATE: 'Magic Damage to Enemy',
  E_DEFENCE_DAMAGE: 'Damage Reduction', E_DEFENCE_DAMAGE_RATE: 'Damage Reduction',
  BOSS_DAMAGE_RATE: 'Boss Damage', E_FIRE: 'Fire Attack', E_GRASS: 'Grass Attack', E_WATER: 'Water Attack',
  E_FIRE_RATE: 'Fire Attack', E_GRASS_RATE: 'Grass Attack', E_WATER_RATE: 'Water Attack',
};

const S = GAME_DIR;
const L = decryptToText(S + 'Item/Data/Artifact/ArtifactSocketOption.ndt').split(/\r?\n/);

const rows = [];
const seen = new Set();
for (const line of L) {
  const f = line.split('\t');
  const type = (f[0] || '').trim();
  if (!/^[A-Z][A-Z0-9_]+$/.test(type) || !/^\d+$/.test(f[1] || '')) continue;   // Type code + numeric NameTextKey
  if (seen.has(type)) continue; seen.add(type);
  const isRate = /_RATE$/.test(type) ? 1 : 0;
  const ranks = [];
  for (let r = 4; r <= 13; r++) ranks.push(+f[r] || 0);   // BonusRank1..10
  rows.push([type, NAME[type] || type, isRate, +f[3] || 0, ...ranks]);
}

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
await c.query(`DROP TABLE IF EXISTS artifact_options;
  CREATE TABLE artifact_options (
    type VARCHAR(32) PRIMARY KEY, name VARCHAR(48), is_rate TINYINT, value_limit INT,
    r1 INT, r2 INT, r3 INT, r4 INT, r5 INT, r6 INT, r7 INT, r8 INT, r9 INT, r10 INT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
if (rows.length) await c.query('INSERT INTO artifact_options (type,name,is_rate,value_limit,r1,r2,r3,r4,r5,r6,r7,r8,r9,r10) VALUES ?', [rows]);
console.log(`artifact options: ${rows.length}`);
await c.end();
