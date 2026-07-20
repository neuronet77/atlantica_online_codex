// Parse Atlantica quest data directly from the client into quests.json — native decrypt, no a.exe.
// Run with:  node etl/parse-quests.mjs
import fs from 'node:fs';
import path from 'node:path';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, LANG } from './config.mjs';

const CLIENT  = GAME_DIR.slice(0, -1);
const QUESTDIR = path.join(CLIENT, 'NewQuest');
const TEXTNTX = path.join(CLIENT, `LANG/${LANG}/TextMgr/TextMgr_Quest_${LANG}.ntx`);
const OUT     = path.join(process.cwd(), 'etl', 'quests.json');

// --- clean narrative text ---
function clean(t) {
  if (!t) return '';
  return t
    .replace(/<C\d+>/gi, '').replace(/<\/C>/gi, '')
    .replace(/\\r\\n|\\n|\\r/g, '\n').replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n').trim();
}

// --- monster Char -> English (for KILLMON targets) --- CLIENT-ONLY (CharAttackInfo -> TextMgr_CharInfo)
const monMap = new Map();
{
  const charText = new Map();
  for (const l of decryptToText(path.join(CLIENT, `LANG/${LANG}/TextMgr/TextMgr_CharInfo_${LANG}.ntx`)).split(/\r?\n/)) {
    const f = l.split('\t'); if (/^\d+$/.test(f[0])) charText.set(f[0], f[1]);
  }
  const ca = decryptToText(path.join(CLIENT, 'CharInfo/CharAttackInfo.ndt')).split(/\r?\n/);
  const h = ca[6].split('\t'); const iChar = h.indexOf('Char'), iNT = h.indexOf('NameTextNum');
  for (let i = 7; i < ca.length; i++) { const f = ca[i].split('\t'); if (f[iChar]) monMap.set(f[iChar], charText.get(f[iNT]) || ''); }
}

// --- quest text: conversation index ---
const convIndex = new Map();
const catByKey  = new Map();
{
  const lines = decryptToText(TEXTNTX).split(/\r?\n/);
  for (const line of lines) {
    const f = line.split('\t');
    if (f.length < 2) continue;
    const key = f[0].trim();
    if (!key || !key.includes('.')) continue;
    catByKey.set(key, (f[2] ?? '').trim());
    const stripped = key.replace(/\.\d+$/, '');
    const num = parseInt(key.match(/\.(\d+)$/)?.[1] ?? '0', 10);
    if (!convIndex.has(stripped)) convIndex.set(stripped, []);
    convIndex.get(stripped).push({ num, text: f[1] ?? '', key });
  }
}
function resolveConv(baseKey) {
  if (!baseKey) return '';
  const arr = convIndex.get(baseKey.trim());
  if (!arr) return '';
  return clean(arr.slice().sort((a, b) => a.num - b.num).map(x => x.text).join('\n'));
}
function resolveCategory(titleKey) {
  if (!titleKey) return '';
  return catByKey.get(titleKey.trim())
      ?? (convIndex.get(titleKey.trim())?.[0] && catByKey.get(convIndex.get(titleKey.trim())[0].key))
      ?? '';
}

// --- section splitter + field extractors ---
function parseSections(body) {
  const sections = {};
  let cur = null;
  for (const ln of body.split(/\r?\n/)) {
    const m = ln.match(/^<(.+)>\s*$/);
    if (m) { cur = m[1].trim(); sections[cur] = []; }
    else if (cur !== null) sections[cur].push(ln);
  }
  return sections;
}
const firstNonEmpty = (a) => (a || []).map(s => s.trim()).find(s => s.length > 0) || '';
const cols = (line) => line.split('\t').map(s => s.trim());

function parseBlock(fileCode, qid, body) {
  const s = parseSections(body);
  let acceptLevel = 0, acceptSkill = 0, acceptSkillLevel = 0, prevQuest = 0;
  {
    const rows = (s['Accept Condition'] || []).filter(r => r.trim());
    if (rows.length >= 2) { const d = cols(rows[1]); acceptLevel = +d[0] || 0; acceptSkill = +d[1] || 0; acceptSkillLevel = +d[2] || 0; prevQuest = +d[3] || 0; }
  }
  const conditions = [];
  {
    const rows = (s['Clear Condition'] || []).filter(r => r.trim());
    for (let i = 1; i < rows.length; i++) {
      const d = cols(rows[i]);
      if (!d[0] || d[0] === '0') continue;
      // QUIZ conditions store the answer as a quest-text key (e.g. scn9_1.4503.cond.quiz) in `target`, not a monster.
      const targetName = /QUIZ/i.test(d[0]) ? resolveConv(d[1]) : (monMap.get(d[1]) || '');
      conditions.push({ seq: conditions.length, condType: d[0], target: d[1] || '', targetName, cnt: +d[2] || 0, mapIndex: +d[3] || -1, posX: +d[4] || 0, posY: +d[5] || 0, radius: +d[6] || 0, condTxt: d[8] || '' });
    }
  }
  const rewards = [];
  {
    const mr = (s['Middle Reward'] || []).filter(r => r.trim());
    if (mr.length >= 2) { const d = cols(mr[1]); if ((+d[0] || 0) > 0) rewards.push({ seq: rewards.length, phase: 'middle', rewardType: 'MONEY', para1: +d[0] || 0, para2: 0 }); if ((+d[1] || 0) > 0) rewards.push({ seq: rewards.length, phase: 'middle', rewardType: 'ITEM', para1: +d[1] || 0, para2: +d[2] || 0 }); }
    const cr = (s['Complete Reward'] || []).filter(r => r.trim());
    for (let i = 1; i < cr.length; i++) { const d = cols(cr[i]); if (!d[1] || d[1] === '0') continue; rewards.push({ seq: rewards.length, phase: 'complete', rewardType: d[1], para1: +d[2] || 0, para2: +d[3] || 0 }); }
  }
  const img = cols((s['Image'] || []).filter(r => r.trim())[1] || '');
  const titleKey = firstNonEmpty(s['Title']);
  return {
    questUnique: qid, fileCode,
    title: resolveConv(titleKey) || titleKey || '', category: resolveCategory(titleKey),
    acceptLevel, acceptSkill, acceptSkillLevel, prevQuest, timeAttack: +firstNonEmpty(s['TimeAttack']) || 0,
    greeting: resolveConv(firstNonEmpty(s['Greeting Conversation'])),
    middle: resolveConv(firstNonEmpty(s['Middle Conversation'])),
    complete: resolveConv(firstNonEmpty(s['Complete Conversation'])),
    prevNone: resolveConv(firstNonEmpty(s['PrevQuest NoneConversation'])),
    imgGreeting: +img[0] || -1, imgMiddle: +img[1] || -1, imgClear: +img[2] || -1,
    conditions, rewards,
  };
}

// --- walk client NewQuest for Quest_*.ndt and decrypt natively ---
function walkQuests(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkQuests(p));
    else if (/^Quest_.*\.ndt$/i.test(e.name)) out.push(p);
  }
  return out;
}

const files = walkQuests(QUESTDIR);
const quests = [];
const seen = new Set();
let dupCount = 0, failCount = 0;
for (const fp of files) {
  const fileCode = path.basename(fp).replace(/^Quest_/i, '').replace(/\.ndt$/i, '');
  let content;
  try { content = decryptToText(fp); } catch { failCount++; continue; }
  const parts = content.split(/\[QuestUnique:(\d+)\]/);
  for (let i = 1; i < parts.length; i += 2) {
    const qid = parseInt(parts[i], 10);
    if (!qid) continue;
    if (seen.has(qid)) { dupCount++; continue; }
    seen.add(qid);
    quests.push(parseBlock(fileCode, qid, parts[i + 1] || ''));
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(quests, null, 0));
console.log(`quest files: ${files.length} (decrypt fails: ${failCount})`);
console.log(`quests parsed: ${quests.length} (dupes skipped: ${dupCount})`);
console.log(`with title: ${quests.filter(q => q.title).length} | chained: ${quests.filter(q => q.prevQuest).length}`);
console.log(`conditions: ${quests.reduce((n, q) => n + q.conditions.length, 0)} | rewards: ${quests.reduce((n, q) => n + q.rewards.length, 0)}`);
console.log(`-> ${OUT}`);
