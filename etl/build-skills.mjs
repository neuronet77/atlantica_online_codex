// Skills domain — three systems in one table (skill_class):
//   MAGIC  : combat magic. Name/description/source from client TextMgr_Magic_ENG.
//   CRAFT  : the 39 MAKESKILL_* crafting professions from CharInfo/MakeSkillInfo.ndt.
//   LIFE   : the life-skill subset of MAKESKILL (Cooking, Fishing, Medicine).
// Run: node etl/build-skills.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;

const cleanText = s => (s || '').replace(/<\/?C[^>]*>/gi, '').replace(/\\r|\r|\n/g, ' ').replace(/\s+/g, ' ').trim();
const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const strip = (s, re) => (s || '').replace(re, '').replace(/_/g, ' ').trim() || null;
const numOf = s => parseInt((s || '').replace(/[^\d-]/g, ''), 10) || 0;

// a TextMgr_Magic row is a NAME (not a description sentence) when it is a short noun phrase
const SENTENCE = /\b(the|a|an|to|by|with|and|your|you|enemy|enemies|of|for|from|that|this|allies|ally|deals?|increases?|restores?|reduces?|damage|attack|when|will|can|casts?)\b/i;
function isName(s) {
  s = (s || '').trim();
  if (!s || /^[[<%]/.test(s) || /[%#]/.test(s)) return false;
  if (s.length > 42 || /[.]$/.test(s)) return false;
  const w = s.split(/\s+/);
  if (w.length > 6) return false;
  if (w.length > 3 && SENTENCE.test(s)) return false;
  return true;
}

// NOTE: combat stats (element/target/shape/AP/damage) are intentionally NOT attached to magic skills.
// The only stat source keyed to English names (skills_reference.csv) mis-matches on name collisions
// (e.g. "Healing" got Boomerang's damage) and there is no clean MAGIC_kind <-> English-name bridge in
// the client data. So magic skills carry only reliable fields: name + description + source category.

// ---- MAGIC skills from TextMgr_Magic_ENG (name row + following description row) ----
const rows = [];              // final table rows
const seenMagic = new Set();
{
  const L = decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_Magic_${LANG}.ntx`).split(/\r?\n/);
  const byId = new Map();
  for (const l of L) { const f = l.split('\t'); if (/^\d+$/.test(f[0])) byId.set(+f[0], f); }
  const ids = [...byId.keys()].sort((a, b) => a - b);
  for (const id of ids) {
    const f = byId.get(id); const name = cleanText(f[1]);
    if (!isName(name)) continue;
    const key = norm(name); if (!key || seenMagic.has(key)) continue;
    seenMagic.add(key);
    const nx = byId.get(id + 1); const desc = nx && !isName(cleanText(nx[1])) ? cleanText(nx[1]).slice(0, 500) : null;
    const category = cleanText(f[2]) && cleanText(f[2]).length <= 60 ? cleanText(f[2]) : null;
    rows.push(['MAGIC', id, name.slice(0, 250), desc, category, null, null,
      null, null, null, 0, 0, 0, 0, 0, 0, null]);
  }
}

// ---- CRAFT / LIFE skills from MakeSkillInfo.ndt ----
const CRAFT_NAME = {
  SWORD: 'Sword Crafting', SPEAR: 'Spear Crafting', AXE: 'Axe Crafting', BOW: 'Bow Crafting', GUN: 'Gun Crafting',
  CANNON: 'Cannon Crafting', STAFF: 'Staff Crafting', SAW: 'Saw Crafting', WHIP: 'Whip Crafting', GUITAR: 'Instrument Crafting', KNU: 'Knuckle Crafting',
  HELMET: 'Helmet Crafting', ARMOR: 'Armor Crafting', PANTS: 'Pants Crafting', GLOVE: 'Glove Crafting', BOOTS: 'Boots Crafting', SHIELD: 'Shield Crafting',
  ORB: 'Orb Crafting', ARROW: 'Arrow Crafting', BULLET: 'Bullet Crafting', BALL: 'Cannonball Crafting',
  ACCES: 'Accessory Crafting', MECH: 'Machine Crafting', BUILDING: 'Building Crafting', CRYSTAL: 'Crystal Crafting',
  EMOTION: 'Emotion Crafting', SCROLL: 'Scroll Crafting', ACTIVESCROLL: 'Active Scroll Crafting', STONE: 'Stone Crafting',
  CHARM: 'Charm Crafting', METAL: 'Metalworking', BOOK: 'Book Crafting', CLOTH: 'Cloth Crafting', MUSIC: 'Music Crafting',
  TOOL: 'Tool Crafting', FOOD: 'Cooking', HEAL: 'Medicine', FISH: 'Fishing', QUEST: 'Quest Skill',
};
const WEAPON = new Set(['SWORD', 'SPEAR', 'AXE', 'BOW', 'GUN', 'CANNON', 'STAFF', 'SAW', 'WHIP', 'GUITAR', 'KNU']);
const ARMORS = new Set(['HELMET', 'ARMOR', 'PANTS', 'GLOVE', 'BOOTS', 'SHIELD']);
const LIFE = new Set(['FOOD', 'FISH', 'HEAL']);   // cooking/fishing/medicine — grouped under Craft, not a separate class
{
  const L = decryptToText(S + 'CharInfo/MakeSkillInfo.ndt').split(/\r?\n/);
  for (const l of L) {
    const f = l.split('\t'); const code = f[0].trim();
    if (!/^MAKESKILL_/.test(code)) continue;
    const short = code.replace('MAKESKILL_', '');
    const mk = numOf(f[1]); if (!mk) continue;
    const cls = 'CRAFT';   // cooking/fishing/medicine are craft skills too — no separate Life class
    const cat = WEAPON.has(short) ? 'Weapon Crafting' : ARMORS.has(short) ? 'Armor Crafting' : LIFE.has(short) ? 'Life Skill' : 'Crafting';
    rows.push([cls, 900000 + mk, CRAFT_NAME[short] || (short[0] + short.slice(1).toLowerCase() + ' Crafting'), null, cat, null, mk,
      null, null, null, 0, 0, 0, 0, 0, 0, null]);
  }
}

// ---- load ----
const pool = mysql.createPool({ ...DB, connectionLimit: 5 });
await pool.query('DROP TABLE IF EXISTS skills');
await pool.query(`CREATE TABLE skills (
  id INT PRIMARY KEY, skill_class ENUM('MAGIC','CRAFT','LIFE') NOT NULL,
  name VARCHAR(256), description VARCHAR(512), category VARCHAR(80),
  magic_kind VARCHAR(64), make_code INT,
  element VARCHAR(24), target VARCHAR(32), shape VARCHAR(32), reach INT,
  ap_cost INT, cooltime INT, mp_cost INT, d_hp BIGINT, atk_dmg_rate INT, type VARCHAR(16),
  INDEX idx_name (name), INDEX idx_class (skill_class), INDEX idx_element (element),
  INDEX idx_target (target), INDEX idx_kind (magic_kind)
) ENGINE=InnoDB`);
const cols = 'skill_class,id,name,description,category,magic_kind,make_code,element,target,shape,reach,ap_cost,cooltime,mp_cost,d_hp,atk_dmg_rate,type';
const order = cols.split(',');
const idIdx = order.indexOf('id');
// reorder each row to put id first for the PK-friendly INSERT (table col order differs), build value tuples matching `cols`
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, k) => a.slice(k * n, k * n + n));
for (const ch of chunk(rows, 500)) await pool.query(`INSERT INTO skills (${cols}) VALUES ?`, [ch]);

const magic = rows.filter(r => r[0] === 'MAGIC').length;
const withStats = rows.filter(r => r[0] === 'MAGIC' && r[7]).length;
console.log(`skills: ${rows.length}  (magic ${magic}, craft ${rows.filter(r => r[0] === 'CRAFT').length}, life ${rows.filter(r => r[0] === 'LIFE').length})`);
console.log(`magic with combat stats merged: ${withStats}/${magic}`);
const chk = (await pool.query("SELECT name, category, element FROM skills WHERE name IN ('Electron Field','Impulse','Thunder Soul','Silence')"))[0];
console.log('spot check:', chk.map(r => `${r.name} [${r.category || '—'}${r.element ? ' / ' + r.element : ''}]`).join('  ·  '));
await pool.end();
