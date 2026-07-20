// Equipment set bonuses (the "Diablo-like" set system) from LANG/ENG/Item/NewItemSetInfo.ndt.
//   [GROUP] section  -> each set's member items (unique1..5).
//   [SETGROUP_XXX]    -> that set's escalating bonuses by piece count (setnum 2/3/4/5).
// Set names are derived from the common word-prefix of the member item names (English, from items).
// Run: node etl/build-sets.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;
const L = decryptToText(S + `LANG/${LANG}/Item/NewItemSetInfo.ndt`).split(/\r?\n/).map(l => l.split('\t'));

// [GROUP]: SETGROUP_id, setname_kr, u1..u5, NameTextNum
const groupStart = L.findIndex(r => (r[0] || '').trim() === '[GROUP]');
const members = new Map();     // set_id -> [itemIds]
for (let i = groupStart + 1; i < L.length; i++) {
  const r = L[i]; const id = (r[0] || '').trim();
  if (id.startsWith('[') || id.startsWith('<')) break;
  if (!/^SETGROUP_/.test(id)) continue;
  const items = r.slice(2, 7).map(x => +x).filter(x => x > 0);
  if (items.length) members.set(id, items);
}

// effect columns (from the header comment): index within a [SETGROUP_XXX] row
// 0 grouptype, 1 setnum, 2 str, 3 dex, 4 mag, 5 vit, 6 mindmg, 7 maxdmg, 8 magicskill,
// 9 serieshit, 10 critical, 11 ac, 12 ev, 13 magicdef, 14 incActivePower, 15+ ability strings
const STATCOLS = [
  ['str', 2], ['dex', 3], ['mag', 4], ['vit', 5], ['min_dmg', 6], ['max_dmg', 7], ['magic_skill', 8],
  ['series_hit', 9], ['critical', 10], ['ac', 11], ['ev', 12], ['magic_def', 13], ['inc_ap', 14],
];
const bonuses = [];   // [set_id, setnum, ...stats, abilities]
for (const set_id of members.keys()) {
  const secStart = L.findIndex(r => (r[0] || '').trim() === `[${set_id}]`);
  if (secStart < 0) continue;
  for (let i = secStart + 1; i < L.length; i++) {
    const r = L[i]; const c0 = (r[0] || '').trim();
    if (c0.startsWith('[') || c0.startsWith('<')) break;
    if (c0 !== set_id) continue;                       // effect row
    const setnum = +r[1]; if (!setnum) continue;
    const stats = STATCOLS.map(([, ci]) => +r[ci] || 0);
    const abilities = r.slice(15).map(x => (x || '').trim())
      .filter(x => x && x !== '0' && x !== 'NULL' && !/^AT_/.test(x))    // AT_* = scope flag, skip
      .join(', ') || null;
    bonuses.push([set_id, setnum, ...stats, abilities]);
  }
}

const c = await mysql.createConnection({ ...DB, multipleStatements: true });

// English set name = common leading words of member item names
const allItems = [...new Set([...members.values()].flat())];
const [itemRows] = await c.query('SELECT unique_id, name, item_type, image_file, image_font FROM items WHERE unique_id IN (?)', [allItems]);
const itemName = new Map(itemRows.map(r => [r.unique_id, r.name]));
function setName(ids) {
  const names = ids.map(id => (itemName.get(id) || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!names.length) return null;
  const words = names.map(n => n.split(' ')); const common = [];
  for (let i = 0; i < words[0].length; i++) { const w = words[0][i]; if (words.every(ws => ws[i] === w)) common.push(w); else break; }
  let base = common.join(' ').replace(/['’]s$/, '').trim();
  if (base.length < 3) base = names[0].replace(/\s+\w+$/, '');   // fallback: first member minus last word
  return base + (/set$/i.test(base) ? '' : ' Set');
}

await c.query(`DROP TABLE IF EXISTS item_sets; DROP TABLE IF EXISTS set_members; DROP TABLE IF EXISTS set_bonuses;
  CREATE TABLE item_sets (set_id VARCHAR(40) PRIMARY KEY, name VARCHAR(120), piece_count INT) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  CREATE TABLE set_members (set_id VARCHAR(40), item_id INT, KEY (set_id), KEY (item_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  CREATE TABLE set_bonuses (set_id VARCHAR(40), setnum INT,
    str INT, dex INT, mag INT, vit INT, min_dmg INT, max_dmg INT, magic_skill INT,
    series_hit INT, critical INT, ac INT, ev INT, magic_def INT, inc_ap INT, abilities VARCHAR(255),
    KEY (set_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);

for (const [set_id, ids] of members) {
  await c.query('INSERT INTO item_sets (set_id,name,piece_count) VALUES (?,?,?)', [set_id, setName(ids), ids.length]);
  await c.query('INSERT INTO set_members (set_id,item_id) VALUES ?', [ids.map(id => [set_id, id])]);
}
if (bonuses.length) await c.query('INSERT INTO set_bonuses (set_id,setnum,str,dex,mag,vit,min_dmg,max_dmg,magic_skill,series_hit,critical,ac,ev,magic_def,inc_ap,abilities) VALUES ?', [bonuses]);

console.log(`sets: ${members.size} sets, ${[...members.values()].reduce((a, b) => a + b.length, 0)} member items, ${bonuses.length} bonus tiers`);
await c.end();
