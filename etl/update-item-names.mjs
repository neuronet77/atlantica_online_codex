// Resolve ITEM reward/condition names from the decompiled item map. Run: node etl/update-item-names.mjs
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { DB } from './config.mjs';

const map = JSON.parse(fs.readFileSync('etl/items.json', 'utf8'));

const pool = mysql.createPool({ ...DB, connectionLimit: 5 });

await pool.query('CREATE TABLE IF NOT EXISTS item_names (unique_id INT PRIMARY KEY, name VARCHAR(256)) ENGINE=InnoDB');
await pool.query('TRUNCATE TABLE item_names');

const rows = Object.entries(map).map(([id, name]) => [parseInt(id, 10), name]).filter(([id]) => id > 0);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
for (const c of chunk(rows, 1000)) await pool.query('INSERT IGNORE INTO item_names (unique_id, name) VALUES ?', [c]);
console.log(`item_names loaded: ${rows.length}`);

const [r1] = await pool.query(
  `UPDATE quest_rewards r JOIN item_names i ON r.para1 = i.unique_id
   SET r.item_name = i.name WHERE r.reward_type = 'ITEM'`);
console.log(`rewards updated: ${r1.affectedRows}`);

const [r2] = await pool.query(
  `UPDATE quest_conditions c JOIN item_names i ON c.target = i.unique_id
   SET c.target_name = i.name
   WHERE (c.target_name IS NULL OR c.target_name = '') AND c.target REGEXP '^[0-9]+$'`);
console.log(`conditions updated: ${r2.affectedRows}`);

await pool.end();
console.log('DONE');
