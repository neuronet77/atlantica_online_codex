// Non-monster NPCs (quest-givers, vendors/exchange, skill NPCs, town NPCs). CLIENT-ONLY.
// NPC = a named char that is NOT a monster (CharMonsterInfo) and NOT a mercenary (CharAttackInfo
// EquipType/ClsType/weapon-class, see build-mercs.mjs).
// Function tags: quest (SystemNPCInfo), shop (NPCSellIndex Use=1).
// Run: node etl/build-npcs.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;
const up = s => (s || '').trim().toUpperCase();

// char -> English name  (CharAttackInfo.Char -> NameTextNum -> TextMgr_CharInfo)
const charText = new Map();
for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_CharInfo_${LANG}.ntx`).split(/\r?\n/)) {
  const f = l.split('\t'); if (f.length >= 2 && /^\d+$/.test(f[0])) charText.set(f[0], f[1]);
}
const ca = decryptToText(S + 'CharInfo/CharAttackInfo.ndt').split(/\r?\n/);
const h = ca[6].split('\t'); const iChar = h.indexOf('Char'), iNT = h.indexOf('NameTextNum');
const charName = new Map();       // CHAR -> name
for (let i = 7; i < ca.length; i++) { const f = ca[i].split('\t'); if (f[iChar]) charName.set(up(f[iChar]), charText.get(f[iNT]) || null); }

// char -> kind_id (CharKindInfo)
const char2kind = new Map();
for (const l of decryptToText(S + 'CharInfo/CharKindInfo.ndt').split(/\r?\n/)) {
  const f = l.split('\t'); if (/^KIND_/.test(f[0]) && /^\d+$/.test(f[1])) char2kind.set(up(f[0].slice(5)), +f[1]);
}

// exclusions: monsters + mercenaries
const monsters = new Set();
for (const l of decryptToText(S + 'CharInfo/CharMonsterInfo.ndt').split(/\r?\n/)) { const c = up(l.split('\t')[0]); if (c && !c.startsWith('//') && !c.startsWith('<')) monsters.add(c); }
// mercenaries: chars that equip gear / have a class type / a weapon class (see build-mercs.mjs) — client-only
const iEq = h.indexOf('EquipType'), iCls = h.indexOf('ClsType'), iWpn = h.indexOf('WpnType');
const WPNCLASS = new Set(['SWD', 'SPR', 'AXE', 'BOW', 'GUN', 'CAN', 'STF', 'GTR', 'SAW', 'WHIP', 'KNU']);
const nn = s => s && s !== 'NULL' && s !== '0' && s !== '';
const mercs = new Set();
for (let i = 7; i < ca.length; i++) {
  const f = ca[i].split('\t'); const ch = up(f[iChar]); if (!ch || monsters.has(ch) || /^HERO/.test(ch)) continue;
  if (nn(f[iEq]) || nn(f[iCls]) || WPNCLASS.has((f[iWpn] || '').replace('WPNTYPE_', ''))) mercs.add(ch);
}

// function tags
const questNpc = new Set();       // NPCKinds from SystemNPCInfo
{
  const L = decryptToText(S + 'CharInfo/SystemNPCInfo.ndt').split(/\r?\n/);
  const di = L.findIndex(l => l.trim() === '<Data>'); let i = di + 3;
  while (i < L.length) {
    const kind = up(L[i]?.split('\t')[0]); const ln = parseInt(L[i + 1], 10);
    if (!kind || !Number.isFinite(ln)) { i++; continue; }
    questNpc.add(kind); i += 2 + ln + 1;
  }
}
const shopNpc = new Set();        // NPCKind from NPCSellIndex with Use=1
for (const l of decryptToText(S + 'CharInfo/NPCSellIndex.ndt').split(/\r?\n/)) {
  const f = l.split('\t'); if (f.length >= 3 && f[0] && !f[0].startsWith('[') && !f[0].startsWith('//') && f[2] === '1') shopNpc.add(up(f[1]));
}

// build rows: named chars that aren't monsters or mercs, and aren't event/TBS combat units
const EVENT = /^\s*\((event|general|rare|epic|special|no trade|legend|1~|\d)/i;   // "(Event) …", "(General) …" combat units
const seen = new Set(); const rows = [];
for (const [ch, name] of charName) {
  if (!name || monsters.has(ch) || mercs.has(ch)) continue;
  const isFn = questNpc.has(ch) || shopNpc.has(ch);
  if (!isFn && EVENT.test(name)) continue;               // drop event/combat noise unless it's a known quest/shop NPC
  if (seen.has(name)) continue; seen.add(name);          // collapse duplicate display names
  rows.push([char2kind.get(ch) ?? null, ch, name.slice(0, 200), questNpc.has(ch) ? 1 : 0, shopNpc.has(ch) ? 1 : 0]);
}

const pool = mysql.createPool({ ...DB, connectionLimit: 5 });
await pool.query('DROP TABLE IF EXISTS npcs');
await pool.query(`CREATE TABLE npcs (
  npc_char VARCHAR(64) PRIMARY KEY, kind_id INT, name VARCHAR(200), is_quest TINYINT, is_shop TINYINT,
  INDEX idx_name (name), INDEX idx_quest (is_quest), INDEX idx_shop (is_shop)
) ENGINE=InnoDB`);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));
for (const c of chunk(rows.map(r => [r[1], r[0], r[2], r[3], r[4]]), 500)) await pool.query('INSERT IGNORE INTO npcs (npc_char,kind_id,name,is_quest,is_shop) VALUES ?', [c]);

console.log(`npcs: ${rows.length} (quest-givers: ${rows.filter(r => r[3]).length}, shops: ${rows.filter(r => r[4]).length})`);
console.log('sample:', (await pool.query("SELECT name,is_quest,is_shop FROM npcs WHERE is_shop=1 LIMIT 6"))[0].map(r => r.name).join(', '));
await pool.end();
