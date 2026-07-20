// Crafting domain: parse recipes (Material/MakeSkillLevel/Work) from item tables. Run: node etl/build-crafting.mjs
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB } from './config.mjs';

const S = GAME_DIR;
const items = JSON.parse(fs.readFileSync('etl/items.json', 'utf8'));
const nm = id => items[String(id)] || null;

function walk(dir) { const o = []; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) o.push(...walk(p)); else if (/^ItemType.*\.ndt$/i.test(e.name)) o.push(p); } return o; }

const recipes = [];        // {productId, skillLevel, work, qty, work_type}
const materials = [];      // {productId, itemId, qty}
const seen = new Set();    // dedupe: same Unique can appear in multiple item tables
for (const fp of walk(S + 'Item/Data')) {
  let lines; try { lines = decryptToText(fp).split(/\r?\n/); } catch { continue; }
  const hi = lines.findIndex(l => l.split('\t')[0].trim() === 'Unique'); if (hi < 0) continue;
  const h = lines[hi].split('\t'); const ci = n => h.indexOf(n);
  const iU = ci('Unique'), iMat = ci('Material'), iMSL = ci('MakeSkillLevel'), iWork = ci('Work'), iProd = ci('productUnit'), iWork2 = ci('Work');
  if (iMat < 0) continue;
  for (let i = hi + 1; i < lines.length; i++) {
    const f = lines[i].split('\t');
    const pid = parseInt(f[iU], 10); const mat = f[iMat];
    if (!pid || seen.has(pid) || !mat || mat === '0' || mat === 'NULL') continue;
    const mm = [...mat.matchAll(/(\d+)\((\d+)\)/g)];
    if (!mm.length) continue;
    seen.add(pid);
    recipes.push([pid, iMSL >= 0 ? +f[iMSL] || 0 : 0, iWork2 >= 0 ? +f[iWork2] || 0 : 0, iProd >= 0 ? +f[iProd] || 1 : 1]);
    for (const [, iid, qty] of mm) materials.push([pid, +iid, +qty]);
  }
}

const pool = mysql.createPool({ ...DB, connectionLimit: 5 });
await pool.query('DROP TABLE IF EXISTS crafting_materials');
await pool.query('DROP TABLE IF EXISTS crafting');
await pool.query(`CREATE TABLE crafting (product_id INT PRIMARY KEY, make_skill_level INT, work BIGINT, product_qty INT, INDEX idx_skill (make_skill_level)) ENGINE=InnoDB`);
await pool.query(`CREATE TABLE crafting_materials (id INT AUTO_INCREMENT PRIMARY KEY, product_id INT, item_id INT, item_name VARCHAR(256), qty INT, INDEX idx_prod (product_id), INDEX idx_item (item_id)) ENGINE=InnoDB`);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));
for (const c of chunk(recipes, 500)) await pool.query('INSERT INTO crafting (product_id,make_skill_level,work,product_qty) VALUES ?', [c]);
for (const c of chunk(materials.map(m => [m[0], m[1], nm(m[1]), m[2]]), 800)) await pool.query('INSERT INTO crafting_materials (product_id,item_id,item_name,qty) VALUES ?', [c]);

console.log(`recipes: ${recipes.length} · material lines: ${materials.length}`);
console.log('most-used crafting materials:', (await pool.query('SELECT item_name, COUNT(*) c FROM crafting_materials GROUP BY item_name ORDER BY c DESC LIMIT 5'))[0]);
await pool.end();
