// Decode CharItemInfo.dat (monster/char drop table) -> drops.json. Run: node etl/parse-drops.mjs
import fs from 'node:fs';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, LANG } from './config.mjs';

const S = GAME_DIR;
const DAT = S + 'CharInfo/CharItemInfo.dat';
const OUT = 'etl/drops.json';

// item unique -> English name
const items = JSON.parse(fs.readFileSync('etl/items.json', 'utf8'));
const itemName = id => items[String(id)] || null;

// CharKindCode -> English display name  (KIND_<Char> code  ×  Char->NameTextNum  ×  text)
const charText = new Map();
for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_CharInfo_${LANG}.ntx`).split(/\r?\n/)) {
  const f = l.split('\t'); if (f.length >= 2 && /^\d+$/.test(f[0])) charText.set(f[0], f[1]);
}
const charToNameNum = new Map();
{
  const ca = decryptToText(S + 'CharInfo/CharAttackInfo.ndt').split(/\r?\n/);
  const h = ca[6].split('\t'); const iChar = h.indexOf('Char'), iNT = h.indexOf('NameTextNum');
  for (let i = 7; i < ca.length; i++) { const f = ca[i].split('\t'); if (f[iChar]) charToNameNum.set(f[iChar].toUpperCase(), f[iNT]); }
}
const kindName = new Map();  // numeric code -> English
{
  const ck = decryptToText(S + 'CharInfo/CharKindInfo.ndt').split(/\r?\n/);
  for (let i = 5; i < ck.length; i++) {
    const f = ck[i].split('\t');
    if (f.length >= 2 && /^KIND_/.test(f[0]) && /^\d+$/.test(f[1])) {
      const charCode = f[0].slice(5).toUpperCase();
      const nt = charToNameNum.get(charCode);
      if (nt && charText.has(nt)) kindName.set(parseInt(f[1], 10), charText.get(nt));
    }
  }
}

// decode the .dat
const b = fs.readFileSync(DAT);
const REC = 616, N = b.length / REC;
const u = (base, col) => b.readUInt32LE(base + col * 4);
const drops = [];
for (let r = 0; r < N; r++) {
  const base = r * REC;
  if (u(base, 0) !== r) continue;                 // col0 must equal the record index (a real entry)
  const seen = new Set();                          // collapse identical drop slots (item+rate+qty) per monster
  const add = (block, id, rate, q1, q2) => {
    const name = itemName(id); if (!name) return;   // only keep resolvable items
    const key = id + '|' + rate + '|' + q1 + '|' + q2;
    if (seen.has(key)) return; seen.add(key);
    drops.push({ kindId: r, block, itemId: id, itemName: name, rate, qty1: q1, qty2: q2 });
  };
  // Block A: cols 3.. step 4 -> [itemId, rate, q1, q2]
  for (let g = 3; g <= 59; g += 4) {
    const id = u(base, g); if (!id || id === 0xffffffff) continue;
    add('A', id, u(base, g + 1) / 100, u(base, g + 2), u(base, g + 3));
  }
  // Block B: cols 83.. step 6 -> [refId, count, itemId, rate, q1, q2]
  for (let g = 83; g <= 119; g += 6) {
    const id = u(base, g + 2); if (!id || id === 0xffffffff) continue;
    add('B', id, u(base, g + 3) / 100, u(base, g + 4), u(base, g + 5));
  }
}

// GroupItemInfo.dat — parallel per-kind BONUS drop table, indexed by kind_id (group N = kind N's extra
// drops, e.g. energy/materials). 496-byte records = 31 slots of [num, minnum, itemUnique, rate/100].
{
  const g = fs.readFileSync(S + 'Item/GroupItemInfo.dat');
  const GS = 496, GN = Math.floor(g.length / GS);
  const gU = o => g.readUInt32LE(o);
  for (let r = 0; r < GN; r++) {
    const base = r * GS; const seen = new Set();
    for (let o = base; o + 16 <= base + GS; o += 16) {
      const num = gU(o), minnum = gU(o + 4), id = gU(o + 8), rate = gU(o + 12);
      if (!id || id === 0xffffffff || rate <= 0 || rate > 10000) continue;
      const name = itemName(id); if (!name) continue;
      const key = id + '|' + rate; if (seen.has(key)) continue; seen.add(key);
      drops.push({ kindId: r, block: 'G', itemId: id, itemName: name, rate: rate / 100, qty1: minnum || 1, qty2: num || 1 });
    }
  }
}

fs.writeFileSync(OUT, JSON.stringify(drops));
const kinds = new Set(drops.map(d => d.kindId));
const named = [...kinds].filter(k => kindName.has(k)).length;
console.log(`drop entries: ${drops.length} · droppable kinds: ${kinds.size} (named: ${named})`);
console.log(`item names on drops: ${drops.filter(d => d.itemName).length}/${drops.length}`);
// stash kind names for the loader
fs.writeFileSync('etl/kind-names.json', JSON.stringify(Object.fromEntries(kindName)));
console.log('kind names:', kindName.size);
// sample
for (const k of [201, 209, 4340]) {
  console.log(`  kind ${k} (${kindName.get(k) || '?'}):`, drops.filter(d => d.kindId === k).map(d => `${d.itemName}@${d.rate}%`).slice(0, 4).join(', '));
}
