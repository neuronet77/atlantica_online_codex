// Main character classes — modelled on the in-game Class book (Book > Class tab).
// The 13 selectable main-character classes with the game's own name / description / stats /
// basic-attack / formation, plus each class's specialization skill tree.
// Sources:
//   - descriptions: TextMgr_TextmgrNPC_ENG (the class-book text indices below)
//   - stats / basic attack / formation: the client's Class window (transcribed authoritatively)
//   - specialization tree: Magic/HeroSpecialization.ndt (per weapon), names via TextMgr_Magic_ENG
// Run: node etl/build-classes.mjs   (after skills/magic-stats)
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;

// weapon -> HeroSpecialization key (for the spec tree); advanced classes share their base weapon's tree
const CLASSES = [
  { id: 'knight',                name: 'Knight',                weapon: 'Sword',       spec: 'SWD', txt: 400,  awk: 0, lvl: 0,   str: 400, dex: 220, def: 1000, intel: 260, vit: 300, mdef: 125, atk: 'Melee Single',              apMin: 70, apMax: 95,  vac: 16, form: '4' },
  { id: 'dragoon',               name: 'Dragoon',               weapon: 'Spear',       spec: 'SPR', txt: 401,  awk: 0, lvl: 0,   str: 410, dex: 245, def: 380,  intel: 250, vit: 280, mdef: 100, atk: 'Melee Two in Column',       apMin: 75, apMax: 90,  vac: 16, form: '4,7' },
  { id: 'reaver',                name: 'Reaver',                weapon: 'Axe',         spec: 'AXE', txt: 402,  awk: 0, lvl: 0,   str: 370, dex: 210, def: 400,  intel: 235, vit: 315, mdef: 100, atk: 'Melee Target and Neighbors', apMin: 70, apMax: 75, vac: 16, form: '1,4,7' },
  { id: 'marksman',              name: 'Marksman',              weapon: 'Bow',         spec: 'BOW', txt: 403,  awk: 0, lvl: 0,   str: 210, dex: 360, def: 200,  intel: 270, vit: 250, mdef: 275, atk: 'Ranged Single',             apMin: 60, apMax: 110, vac: 10, form: '4' },
  { id: 'rifleman',              name: 'Rifleman',              weapon: 'Gun',         spec: 'GUN', txt: 404,  awk: 0, lvl: 0,   str: 240, dex: 355, def: 250,  intel: 260, vit: 255, mdef: 250, atk: 'Ranged Column',             apMin: 65, apMax: 95,  vac: 10, form: '1,4,7' },
  { id: 'bombardier',            name: 'Bombardier',            weapon: 'Cannon',      spec: 'CAN', txt: 405,  awk: 0, lvl: 0,   str: 230, dex: 230, def: 300,  intel: 310, vit: 260, mdef: 275, atk: 'Ranged Cross',              apMin: 65, apMax: 90,  vac: 10, form: '1,3,4,5,7' },
  { id: 'mage',                  name: 'Mage',                  weapon: 'Staff',       spec: 'STF', txt: 406,  awk: 0, lvl: 0,   str: 180, dex: 230, def: 150,  intel: 340, vit: 230, mdef: 500, atk: 'Magic Single',              apMin: 50, apMax: 70,  vac: 20, form: '4' },
  { id: 'maestro',               name: 'Maestro',               weapon: 'Instrument',  spec: 'GTR', txt: 1138, awk: 0, lvl: 0,   str: 230, dex: 330, def: 250,  intel: 280, vit: 240, mdef: 275, atk: 'Ranged Two in Column',      apMin: 70, apMax: 85,  vac: 10, form: '4,7' },
  { id: 'berserker',             name: 'Berserker',             weapon: 'Chainsaw',    spec: 'SAW', txt: 1137, awk: 1, lvl: 100, str: 420, dex: 130, def: 550,  intel: 320, vit: 290, mdef: 250, atk: 'Melee Target and Neighbors', apMin: 70, apMax: 80, vac: 16, form: '1,4,7' },
  { id: 'atlantian-blademaster', name: 'Atlantian Blademaster', weapon: 'Dual Sword',  spec: 'SWD', txt: 2343, awk: 1, lvl: 100, str: 385, dex: 215, def: 300,  intel: 260, vit: 255, mdef: 200, atk: 'Melee Cross',               apMin: 70, apMax: 85,  vac: 16, form: '1,3,4,5,7' },
  { id: 'atlantian-battlemage',  name: 'Atlantian Battlemage',  weapon: 'Staff',       spec: 'STF', txt: 2344, awk: 1, lvl: 100, str: 160, dex: 195, def: 115,  intel: 300, vit: 215, mdef: 550, atk: 'Magic Cross',               apMin: 55, apMax: 75,  vac: 20, form: '1,3,4,5,7' },
  { id: 'stormcaller',           name: 'Stormcaller',           weapon: 'Whip',        spec: 'WHIP',txt: 2527, awk: 1, lvl: 100, str: 220, dex: 300, def: 200,  intel: 260, vit: 240, mdef: 300, atk: 'Ranged Row',                apMin: 70, apMax: 85,  vac: 20, form: '3,4,5' },
  { id: 'celestial-hunter',      name: 'Celestial Hunter',      weapon: 'Bow',         spec: 'BOW', txt: 2599, awk: 1, lvl: 100, str: 200, dex: 320, def: 125,  intel: 250, vit: 240, mdef: 275, atk: 'Ranged Reflect',            apMin: 60, apMax: 110, vac: 10, form: '3,4,5' },
];

// class descriptions (client text)
const npcText = new Map();
for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_TextmgrNPC_${LANG}.ntx`).split(/\r?\n/)) {
  const f = l.split('\t'); if (/^\d+$/.test(f[0])) npcText.set(+f[0], f[1]);
}
const desc = idx => (npcText.get(idx) || '').replace(/<[^>]+>/g, '').replace(/\\r/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

// ---- specialization tree (unchanged): HeroSpecialization -> class_spec ----
const magicText = new Map();
for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_Magic_${LANG}.ntx`).split(/\r?\n/)) {
  const t = l.split('\t'); if (/^\d+$/.test(t[0])) magicText.set(t[0], t[1]);
}
const clean = s => (s || '').replace(/<[^>]+>/g, '').replace(/\\r/g, ' ').replace(/\s+/g, ' ').trim();
const L = decryptToText(S + 'Magic/HeroSpecialization.ndt').split(/\r?\n/);
const di = L.findIndex(l => l.trim() === '<Data>'); const sh = L[di + 1].split('\t');
const sc = n => sh.indexOf(n);
const iKind = sc('SkillKind'), iSLv = sc('Lv'), iSCls = sc('Class'), iMaxLv = sc('SkillMaxLevel'),
      iNameT = sc('SkillNameText'), iMainT = sc('MainText'), iSubT = sc('SubText');
const vCols = [sc('ValueNormal1'), sc('ValueNormal2'), sc('ValueNormal3'), sc('ValueNormal4')];
const SPECS = new Set(CLASSES.map(c => c.spec));
const specs = [];
for (let i = di + 2; i < L.length; i++) {
  const f = L[i].split('\t');
  const cls = (f[iSCls] || '').replace('WPNTYPE_', '');
  if (!SPECS.has(cls)) continue;
  let effect = clean(magicText.get(f[iSubT]));
  vCols.forEach((ci, k) => { effect = effect.replace(new RegExp(`#Value${k + 1}#`, 'g'), (f[ci] ?? '0')); });
  specs.push([cls, f[iKind], +f[iSLv] || 0, +f[iMaxLv] || 0, clean(magicText.get(f[iNameT])) || f[iKind], clean(magicText.get(f[iMainT])) || null, effect || null]);
}

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
await c.query(`DROP TABLE IF EXISTS classes; DROP TABLE IF EXISTS hero_variants; DROP TABLE IF EXISTS class_spec;
  CREATE TABLE classes (
    id VARCHAR(32) PRIMARY KEY, seq INT, name VARCHAR(48), weapon VARCHAR(24), spec VARCHAR(8),
    awakening TINYINT, level_req INT, description TEXT,
    str INT, dex INT, def INT, intel INT, vit INT, mdef INT,
    attack_type VARCHAR(48), ap_min INT, ap_max INT, vacancy INT, formation VARCHAR(24)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  CREATE TABLE class_spec (
    wpn VARCHAR(8), skill_kind VARCHAR(40), unlock_lv INT, max_lv INT,
    name VARCHAR(120), description VARCHAR(400), effect VARCHAR(400), KEY (wpn)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);

const rows = CLASSES.map((c, i) => [c.id, i, c.name, c.weapon, c.spec, c.awk, c.lvl, desc(c.txt), c.str, c.dex, c.def, c.intel, c.vit, c.mdef, c.atk, c.apMin, c.apMax, c.vac, c.form]);
await c.query('INSERT INTO classes (id,seq,name,weapon,spec,awakening,level_req,description,str,dex,def,intel,vit,mdef,attack_type,ap_min,ap_max,vacancy,formation) VALUES ?', [rows]);
if (specs.length) await c.query('INSERT INTO class_spec (wpn,skill_kind,unlock_lv,max_lv,name,description,effect) VALUES ?', [specs]);

console.log(`classes: ${rows.length} main-character classes (${CLASSES.filter(c => c.awk).length} advanced), ${specs.length} specialization skills`);
await c.end();
