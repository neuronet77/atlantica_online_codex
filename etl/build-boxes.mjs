// Box contents: what items a box/pack yields (select-one / take-all / roulette).
// Two sources:
//   1. PackageSET.ndt  (structured: SourceItem box -> DestItem id + ItemNum qty; roulette boards)
//   2. Item descriptions of PACK/PACKCASH/ArtifactPack items ("※ Contents ※ - Item xN" lists)
// Run: node etl/build-boxes.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;
const pool = mysql.createPool({ ...DB, connectionLimit: 5 });

// name -> unique_id (normalized) for matching description text to real items
const byName = new Map();
for (const r of (await pool.query('SELECT unique_id, name FROM items'))[0]) {
  const k = norm(r.name); if (k && !byName.has(k)) byName.set(k, r.unique_id);
}
function norm(s) { return (s || '').toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z0-9+\[\] ]/g, '').trim(); }
function matchItem(name) {
  const n = norm(name); if (byName.has(n)) return byName.get(n);
  const n2 = n.replace(/\s*\[[^\]]*\]\s*$/, '').trim();           // drop trailing [III] etc
  return byName.get(n2) ?? byName.get(n2.replace(/\s*\(.*\)$/, '').trim()) ?? null;
}

const rows = []; // [box_id, item_id, item_name, qty, mode]
const seen = new Set();
const add = (box, id, name, qty, mode) => { const k = box + '|' + (id || name); if (seen.has(k)) return; seen.add(k); rows.push([box, id, name.slice(0, 250), qty || 1, mode]); };

// --- 1. PackageSET.ndt ---
{
  const L = decryptToText(S + `LANG/${LANG}/PackageSET.ndt`).split(/\r?\n/);
  const hi = L.findIndex(x => x.split('\t')[0].trim() === 'Mode'); const h = L[hi].split('\t');
  const iSrc = h.indexOf('SourceItem'), iDest = h.indexOf('DestItem'), iNum = h.indexOf('ItemNum');
  const id2name = new Map((await pool.query('SELECT unique_id, name FROM items'))[0].map(r => [r.unique_id, r.name]));
  for (let i = hi + 1; i < L.length; i++) {
    const f = L[i].split('\t'); const box = parseInt(f[iSrc], 10), dest = parseInt(f[iDest], 10);
    if (!box || !dest) continue;
    add(box, dest, id2name.get(dest) || `#${dest}`, parseInt(f[iNum], 10) || 1, 'ROULETTE');
  }
}

// --- 2. description content-lists ---
{
  const boxes = (await pool.query(
    `SELECT unique_id, name, description FROM items
     WHERE item_type IN ('PACK','PACKCASH','ArtifactPack')
       AND description REGEXP '( - [A-Za-z0-9]|Contents|Acquirable|Obtainable|Composition|Included|will receive)'`))[0];
  const MARKER = /(?:※\s*)?(?:Contents|Acquirable Items|Main Obtainable Items|Obtainable Items|Composition[^:：-]*|will receive|(?:the )?following items?|Included items?)\s*[:：]?\s*※?/i;
  for (const b of boxes) {
    const d = b.description || '';
    const mode = /choose|select|one of/i.test(d) ? 'SELECT'
      : /receive|obtain all|all of the following|all included|composition|contains/i.test(d) ? 'ALL' : 'RANDOM';
    const mk = d.search(MARKER);
    let region = mk >= 0 ? d.slice(mk) : d;                       // after marker, else whole desc
    const bulletStart = region.search(/-\s*[A-Za-z0-9]/);
    if (bulletStart < 0) continue;
    const after = region.slice(bulletStart);                     // from the first "- Item" bullet
    for (let part of after.split(/\s+-\s+|^-\s*/m)) {
      part = part.trim(); if (!part || /^※/.test(part)) continue;
      let qty = 1; const qm = part.match(/\s*[x×*]\s*([\d,]+)\s*$/i);
      if (qm) { qty = parseInt(qm[1].replace(/,/g, ''), 10) || 1; part = part.slice(0, qm.index).trim(); }
      part = part.replace(/^-\s*/, '').trim();
      if (part.length < 2 || part.length > 120) continue;
      add(b.unique_id, matchItem(part), part, qty, mode);
    }
  }
}

await pool.query('DROP TABLE IF EXISTS box_contents');
await pool.query(`CREATE TABLE box_contents (
  box_id INT NOT NULL, item_id INT NULL, item_name VARCHAR(256), qty INT DEFAULT 1, mode VARCHAR(16),
  INDEX idx_box (box_id), INDEX idx_item (item_id)
) ENGINE=InnoDB`);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));
for (const c of chunk(rows, 500)) await pool.query('INSERT INTO box_contents (box_id,item_id,item_name,qty,mode) VALUES ?', [c]);

const boxCount = new Set(rows.map(r => r[0])).size;
const matched = rows.filter(r => r[1]).length;
console.log(`box_contents: ${rows.length} rows across ${boxCount} boxes · ${matched} linked to items (${(matched / rows.length * 100).toFixed(0)}%)`);
console.log('modes:', (await pool.query('SELECT mode, COUNT(DISTINCT box_id) boxes FROM box_contents GROUP BY mode'))[0].map(r => `${r.mode}:${r.boxes}`).join(' '));
await pool.end();
