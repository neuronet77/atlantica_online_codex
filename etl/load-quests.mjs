// Load etl/quests.json into the ao-quests MariaDB. Run: node etl/load-quests.mjs
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { DB } from './config.mjs';

const data = JSON.parse(fs.readFileSync('etl/quests.json', 'utf8'));

const pool = mysql.createPool({
  ...DB, connectionLimit: 5,
});

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

// schema (created here so a clean build works; facet steps fill npc/quest_type/map_name)
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS quests (
    quest_unique INT NOT NULL, file_code VARCHAR(64) NOT NULL,
    title VARCHAR(512), category VARCHAR(512),
    accept_level INT DEFAULT 0, accept_skill INT DEFAULT 0, accept_skill_level INT DEFAULT 0,
    prev_quest INT DEFAULT 0, time_attack INT DEFAULT 0,
    greeting MEDIUMTEXT, middle MEDIUMTEXT, complete MEDIUMTEXT, prev_none MEDIUMTEXT,
    img_greeting INT DEFAULT -1, img_middle INT DEFAULT -1, img_clear INT DEFAULT -1,
    npc VARCHAR(160), quest_type VARCHAR(48),
    PRIMARY KEY (quest_unique), KEY idx_file (file_code), KEY idx_level (accept_level),
    KEY idx_prev (prev_quest), KEY idx_title (title), KEY idx_npc (npc), KEY idx_type (quest_type)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS quest_conditions (
    id INT NOT NULL AUTO_INCREMENT, quest_unique INT NOT NULL, seq INT DEFAULT 0,
    cond_type VARCHAR(128), target VARCHAR(128), target_name VARCHAR(256),
    cnt INT DEFAULT 0, map_index INT DEFAULT -1, map_name VARCHAR(256),
    pos_x INT DEFAULT 0, pos_y INT DEFAULT 0, radius INT DEFAULT 0, cond_txt VARCHAR(256),
    PRIMARY KEY (id), KEY idx_quest (quest_unique), KEY idx_type (cond_type)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS quest_rewards (
    id INT NOT NULL AUTO_INCREMENT, quest_unique INT NOT NULL, seq INT DEFAULT 0, phase VARCHAR(16),
    reward_type VARCHAR(64), para1 BIGINT DEFAULT 0, para2 BIGINT DEFAULT 0, item_name VARCHAR(256),
    PRIMARY KEY (id), KEY idx_quest (quest_unique)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];
for (const ddl of SCHEMA) await pool.query(ddl);

await pool.query('SET FOREIGN_KEY_CHECKS=0');
for (const t of ['quest_rewards', 'quest_conditions', 'quests']) await pool.query(`TRUNCATE TABLE ${t}`);

// quests
let n = 0;
for (const c of chunk(data, 300)) {
  const vals = c.map(q => [
    q.questUnique, q.fileCode, q.title || null, q.category || null,
    q.acceptLevel, q.acceptSkill, q.acceptSkillLevel, q.prevQuest, q.timeAttack,
    q.greeting || null, q.middle || null, q.complete || null, q.prevNone || null,
    q.imgGreeting, q.imgMiddle, q.imgClear,
  ]);
  await pool.query(
    `INSERT INTO quests (quest_unique,file_code,title,category,accept_level,accept_skill,accept_skill_level,prev_quest,time_attack,greeting,middle,complete,prev_none,img_greeting,img_middle,img_clear) VALUES ?`,
    [vals]
  );
  n += c.length;
}
console.log(`inserted quests: ${n}`);

// conditions
const conds = data.flatMap(q => q.conditions.map(cd => [q.questUnique, cd.seq, cd.condType, cd.target || null, cd.targetName || null, cd.cnt, cd.mapIndex, cd.posX, cd.posY, cd.radius, cd.condTxt || null]));
for (const c of chunk(conds, 500)) {
  await pool.query(`INSERT INTO quest_conditions (quest_unique,seq,cond_type,target,target_name,cnt,map_index,pos_x,pos_y,radius,cond_txt) VALUES ?`, [c]);
}
console.log(`inserted conditions: ${conds.length}`);

// rewards
const rews = data.flatMap(q => q.rewards.map(r => [q.questUnique, r.seq, r.phase, r.rewardType, r.para1, r.para2, r.item_name || null]));
for (const c of chunk(rews, 500)) {
  await pool.query(`INSERT INTO quest_rewards (quest_unique,seq,phase,reward_type,para1,para2,item_name) VALUES ?`, [c]);
}
console.log(`inserted rewards: ${rews.length}`);

await pool.query('SET FOREIGN_KEY_CHECKS=1');
await pool.end();
console.log('DONE');
