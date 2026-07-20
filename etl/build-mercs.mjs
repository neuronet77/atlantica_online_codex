// Mercenaries ("Sol" = soldier) — the recruitable formation units. CLIENT-ONLY.
// Derived entirely from CharInfo/CharAttackInfo.ndt (the master char table): a char is a mercenary
// when it equips gear (EquipType) or has a class type (ClsType) or a weapon-class WpnType, and is
// NOT a monster (CharMonsterInfo) and NOT a main-character HERO avatar. Names via TextMgr_CharInfo,
// kind ids via CharKindInfo.
// Run: node etl/build-mercs.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR as S, DB, LANG } from './config.mjs';

const up = s => (s || '').trim().toUpperCase();
const nn = s => s && s !== 'NULL' && s !== '0' && s !== '';
// weapon type -> readable class
const CLASS = { SWD: 'Swordsman', SPR: 'Spearman', AXE: 'Axeman', BOW: 'Archer', GUN: 'Gunman', CAN: 'Cannoneer', STF: 'Staff', GTR: 'Bard', WHIP: 'Beast Trainer', SAW: 'Sawman', KNU: 'Monk' };

// char -> English name (NameTextNum -> TextMgr_CharInfo)
const charText = new Map();
for (const l of decryptToText(S + `LANG/${LANG}/TextMgr/TextMgr_CharInfo_${LANG}.ntx`).split(/\r?\n/)) {
  const f = l.split('\t'); if (/^\d+$/.test(f[0])) charText.set(f[0], f[1]);
}
// char -> kind id (CharKindInfo: KIND_<char> -> code)
const char2kind = new Map();
for (const l of decryptToText(S + 'CharInfo/CharKindInfo.ndt').split(/\r?\n/)) {
  const f = l.split('\t'); if (/^KIND_/.test(f[0]) && /^\d+$/.test(f[1])) char2kind.set(up(f[0].slice(5)), +f[1]);
}
// monsters to exclude
const monsters = new Set();
for (const l of decryptToText(S + 'CharInfo/CharMonsterInfo.ndt').split(/\r?\n/)) { const c = up(l.split('\t')[0]); if (c && !c.startsWith('//') && !c.startsWith('<')) monsters.add(c); }

const ca = decryptToText(S + 'CharInfo/CharAttackInfo.ndt').split(/\r?\n/);
const h = ca[6].split('\t');
const ci = n => h.indexOf(n);
const iC = ci('Char'), iNT = ci('NameTextNum'), iWpn = ci('WpnType'), iSyn = ci('Synastry'), iAtk = ci('AttackType'),
      iLv = ci('Level'), iGr = ci('Grade'), iAC = ci('AC'), iMd = ci('MagicDef'), iMin = ci('MinActivePower'), iMax = ci('MaxActivePower'),
      iCnt = ci('CounterRate'), iEF = ci('E_FIRE'), iEW = ci('E_WATER'), iEG = ci('E_GRASS'), iEq = ci('EquipType'), iCls = ci('ClsType');
const iMagic = [ci('Magic'), ci('Magic2'), ci('Magic3'), ci('Magic4'), ci('Magic5')];
const norm = s => (s || '').replace(/^SYN_/, '').replace(/^WPNTYPE_/, '').replace(/^ATTACKTYPE_/, '');

const rows = [];
const seen = new Set();
for (let i = 7; i < ca.length; i++) {
  const f = ca[i].split('\t');
  const ch = up(f[iC]); if (!ch) continue;
  if (monsters.has(ch) || /^HERO/.test(ch)) continue;                          // not a monster, not a main-character avatar
  const wpn = norm(f[iWpn]);
  const isMerc = nn(f[iEq]) || nn(f[iCls]) || CLASS[wpn];                       // equips gear / has a class / weapon class
  if (!isMerc || !CLASS[wpn]) continue;                                        // and resolves to a known weapon class
  const name = charText.get(f[iNT]);
  if (!name || /CharInfo:None/i.test(name) || name === 'Mannequin' || /^\d+-/.test(name)) continue;
  const kind = char2kind.get(ch); if (!kind || seen.has(kind)) continue; seen.add(kind);
  const skills = iMagic.map(x => f[x]).filter(s => s && s !== 'NULL' && /^MAGIC_/.test(s)).join(',') || null;
  rows.push([kind, name, f[iC], wpn, CLASS[wpn], norm(f[iSyn]) || null, norm(f[iAtk]) || null,
    +f[iLv] || null, +f[iGr] || 0, +f[iAC] || 0, +f[iMd] || 0, +f[iMin] || 0, +f[iMax] || 0,
    +f[iCnt] || 0, +f[iEF] || 0, +f[iEW] || 0, +f[iEG] || 0, skills]);
}

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
await c.query(`DROP TABLE IF EXISTS mercs;
  CREATE TABLE mercs (
    kind_id INT PRIMARY KEY,
    name VARCHAR(120), char_code VARCHAR(60),
    wpn VARCHAR(12), class VARCHAR(24), synastry VARCHAR(24), attack_type VARCHAR(40),
    level INT, grade INT,
    ac INT, magic_def INT, min_ap INT, max_ap INT, counter_rate INT,
    e_fire INT, e_water INT, e_grass INT,
    skills VARCHAR(255),
    KEY (class), KEY (grade), KEY (level)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
for (let i = 0; i < rows.length; i += 500) await c.query(
  'INSERT IGNORE INTO mercs (kind_id,name,char_code,wpn,class,synastry,attack_type,level,grade,ac,magic_def,min_ap,max_ap,counter_rate,e_fire,e_water,e_grass,skills) VALUES ?',
  [rows.slice(i, i + 500)]);

const [[tot]] = await c.query('SELECT COUNT(*) n FROM mercs');
const [cls] = await c.query('SELECT class, COUNT(*) n FROM mercs GROUP BY class ORDER BY n DESC');
console.log(`mercs: ${tot.n} — ${cls.map(r => `${r.class}:${r.n}`).join(', ')}`);
await c.end();
