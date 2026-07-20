// Items domain: decrypt all Item/Data/*.ndt from the client -> items table + item_names + items.json
// Run: node etl/build-items.mjs
import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;
const DATADIR = S + 'Item/Data';

// strip in-game color/format tags (<C06>…</C>, <C25>) and literal \r so text renders cleanly
const clean = s => (s || '').replace(/<\/?[A-Za-z][^>]*>/g, '').replace(/\\r|\r|\n/g, ' ').replace(/\s+/g, ' ').trim();

// name + description text
const name = new Map(), desc = new Map();
for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_Item_${LANG}.ntx`).split(/\r?\n/)) {
  const f = l.split('\t'); if (f.length >= 2 && /^\d+$/.test(f[0])) name.set(f[0], clean(f[1]));
}
try {
  for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_ItemHelper_${LANG}.ntx`).split(/\r?\n/)) {
    const f = l.split('\t'); if (f.length >= 2 && /^\d+$/.test(f[0]) && f[1]) desc.set(f[0], clean(f[1]));
  }
} catch { }

// walk item tables recursively
function walk(dir) { const o = []; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) o.push(...walk(p)); else if (/^ItemType.*\.ndt$/i.test(e.name)) o.push(p); } return o; }

const items = new Map(); // unique -> row
for (const fp of walk(DATADIR)) {
  const type = path.basename(fp).replace(/^ItemType/i, '').replace(/\.ndt$/i, '');
  let lines; try { lines = decryptToText(fp).split(/\r?\n/); } catch { continue; }
  const hi = lines.findIndex(l => l.split('\t')[0].trim() === 'Unique'); if (hi < 0) continue;
  const h = lines[hi].split('\t'); const idx = n => h.indexOf(n);
  const iU = idx('Unique'), iNT = idx('NameTextNum'), iCode = idx('Code'), iGrade = idx('GradeCode'), iIF = idx('ImageFile'), iFo = idx('ImageFont'), iEx = idx('Explain');
  for (let i = hi + 1; i < lines.length; i++) {
    const f = lines[i].split('\t'); const u = parseInt(f[iU], 10);
    if (!u || items.has(u)) continue;
    const nt = f[iNT];
    const ex = iEx >= 0 ? f[iEx] : '';
    items.set(u, {
      unique: u, name: name.get(nt) || null, code: f[iCode] || null, type,
      grade: (iGrade >= 0 ? f[iGrade] : '')?.replace(/^GRADE_?/i, '') || null,
      imageFile: iIF >= 0 ? +f[iIF] || 0 : 0, imageFont: iFo >= 0 ? +f[iFo] || 0 : 0,
      desc: (ex && ex !== '0' ? desc.get(ex) : null) || null,   // Explain column keys ItemHelper text
    });
  }
}
const rows = [...items.values()].filter(r => r.name);

// write items.json for the drops/rewards resolvers
fs.writeFileSync('etl/items.json', JSON.stringify(Object.fromEntries(rows.map(r => [r.unique, r.name]))));

// load DB
const pool = mysql.createPool({ ...DB, connectionLimit: 5 });
await pool.query('DROP TABLE IF EXISTS items');
await pool.query(`CREATE TABLE items (
  unique_id INT PRIMARY KEY, name VARCHAR(256), code VARCHAR(64), item_type VARCHAR(48),
  grade VARCHAR(48), image_file INT, image_font INT, description TEXT,
  INDEX idx_name (name), INDEX idx_type (item_type), INDEX idx_grade (grade)
) ENGINE=InnoDB`);
// also (re)build item_names for reward/drop resolution
await pool.query('CREATE TABLE IF NOT EXISTS item_names (unique_id INT PRIMARY KEY, name VARCHAR(256))');
await pool.query('TRUNCATE item_names');
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));
for (const c of chunk(rows, 800)) {
  await pool.query('INSERT INTO items (unique_id,name,code,item_type,grade,image_file,image_font,description) VALUES ?',
    [c.map(r => [r.unique, r.name, r.code, r.type, r.grade, r.imageFile, r.imageFont, r.desc])]);
  await pool.query('INSERT IGNORE INTO item_names (unique_id,name) VALUES ?', [c.map(r => [r.unique, r.name])]);
}
console.log(`items: ${rows.length} · types: ${new Set(rows.map(r => r.type)).size} · with desc: ${rows.filter(r => r.desc).length}`);
console.log((await pool.query('SELECT item_type, COUNT(*) c FROM items GROUP BY item_type ORDER BY c DESC LIMIT 8'))[0]);
await pool.end();
