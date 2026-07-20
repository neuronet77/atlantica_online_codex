// Derive NPC (authoritative in-game name) + quest_type facets. Run: node etl/derive-facets.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;

// --- 1. NPCKind -> in-game display name (CharAttackInfo.Char -> NameTextNum -> TextMgr_CharInfo_ENG) ---
const charText = new Map();
for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_CharInfo_${LANG}.ntx`).split(/\r?\n/)) {
  const f = l.split('\t'); if (f.length >= 2 && /^\d+$/.test(f[0])) charText.set(f[0], f[1]);
}
const nameByKind = new Map();
{
  const ca = decryptToText(S + 'CharInfo/CharAttackInfo.ndt').split(/\r?\n/);
  const h = ca[6].split('\t'); const iChar = h.indexOf('Char'), iNT = h.indexOf('NameTextNum');
  for (let i = 7; i < ca.length; i++) {
    const f = ca[i].split('\t'); const c = (f[iChar] || '').trim();
    if (c && charText.has(f[iNT])) nameByKind.set(c.toUpperCase(), charText.get(f[iNT]));
  }
}

// --- 2. quest file_code -> giver NPCKind (SystemNPCInfo) ---
const fileToKind = new Map(); // lower(file) -> NPCKind
{
  const l = decryptToText(S + 'CharInfo/SystemNPCInfo.ndt').split(/\r?\n/);
  let i = 8, cur = null;
  while (i < l.length) {
    const c0 = (l[i].split('\t')[0] || '').trim();
    if (!c0) { i++; continue; }
    if (/^QUEST$/i.test(c0)) { // link row for current NPC
      const file = (l[i].split('\t')[1] || '').trim();
      if (file && cur && !fileToKind.has(file.toLowerCase())) fileToKind.set(file.toLowerCase(), cur);
      i++; continue;
    }
    if (/^\d+$/.test(c0)) { i++; continue; } // LinkNum row
    cur = c0; i++;                            // NPCKind row
  }
}

// --- helpers ---
function npcName(fileCode, category) {
  const kind = fileToKind.get((fileCode || '').toLowerCase());
  const authoritative = kind && nameByKind.get(kind.toUpperCase());
  if (authoritative) return authoritative;                 // real in-game name (e.g. "Little Eris")
  const m = (category || '').match(/NPC\s+([^()\-:–—]+?)(?:\s*[()\-:–—]|\s+Lv\.?|$)/i);  // fallback: parse category
  const n = m && m[1].replace(/\s+/g, ' ').trim();
  return n && n.length <= 120 ? n : null;
}
const TYPE = { At: 'Atlantis (Main)', AtlT: 'Atlantis', Sub: 'Sub Quest', Scn: 'Scenario', Corps: 'Mercenary Corps', Hero: 'Hero', TBS: 'Battle System', Tuto: 'Tutorial', TutoAT: 'Tutorial', TutoDS: 'Tutorial', Basic: 'Basic', Troy: 'Troy', Awk: 'Awakening', Tit: 'Title', Eremos: 'Eremos', EremosSUB: 'Eremos', MH: 'Monster Hunt', MS: 'Mercenary', RC: 'Red Cliff', Gz: 'Guangzhou', Ari: 'Arisan', Luck: 'Fortune', KDG: 'Kingdom', Jobt: 'Job', Jsub: 'Job', LOAEvt: 'Event', Test: 'Test' };
function questType(code) {
  if (!code) return 'Other';
  if (/evt/i.test(code) || /^(SPRING|Thx_|VALEVT|STPTEVT|YearEvt|HalEvt|HWEvt)/i.test(code)) return 'Event';
  const base = (code.match(/^[A-Za-z]+/) || ['Other'])[0];
  return TYPE[base] || base;
}

// --- 3. update DB ---
const pool = mysql.createPool({ ...DB, connectionLimit: 5 });
for (const [col, ddl] of [['npc', 'ADD COLUMN npc VARCHAR(160) NULL, ADD INDEX idx_npc (npc)'], ['quest_type', 'ADD COLUMN quest_type VARCHAR(48) NULL, ADD INDEX idx_type (quest_type)']]) {
  const [c] = await pool.query(`SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema='ao-quests' AND table_name='quests' AND column_name=?`, [col]);
  if (!c[0].n) await pool.query(`ALTER TABLE quests ${ddl}`);
}
const rows = (await pool.query('SELECT quest_unique, category, file_code FROM quests'))[0];
await pool.query('CREATE TEMPORARY TABLE _facets (quest_unique INT PRIMARY KEY, npc VARCHAR(160), quest_type VARCHAR(48))');
const vals = rows.map(q => [q.quest_unique, npcName(q.file_code, q.category), questType(q.file_code)]);
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));
for (const c of chunk(vals, 1000)) await pool.query('INSERT INTO _facets (quest_unique,npc,quest_type) VALUES ?', [c]);
const [u] = await pool.query('UPDATE quests q JOIN _facets f ON q.quest_unique=f.quest_unique SET q.npc=f.npc, q.quest_type=f.quest_type');

const [nc] = await pool.query('SELECT COUNT(DISTINCT npc) n FROM quests WHERE npc IS NOT NULL');
const [auth] = await pool.query('SELECT COUNT(*) n FROM quests WHERE npc IS NOT NULL');
console.log(`updated ${u.affectedRows} quests · NPCKind display names: ${nameByKind.size} · file→NPC links: ${fileToKind.size}`);
console.log(`distinct NPCs: ${nc[0].n} · quests with NPC: ${auth[0].n}`);
console.log('Little Eris quests:', (await pool.query("SELECT quest_unique,title,file_code FROM quests WHERE npc='Little Eris'"))[0]);
await pool.end();
