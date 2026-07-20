// Monster / NPC spawn LOCATIONS from NPCGroup/NPCGroupInfo.dat.
// Cracked empirically (layout differs from the Goonzu cltInitInfoPerGroup struct):
//   File = 4-byte ASCII header ("6000") + 12000 records * 444 bytes. Record index 0 is the empty slot.
//   Per record (u32 little-endian columns):
//     col0  = nation/region index (1..36, coarse)
//     col1  = MAP index         (-> map_names)   <- the specific field/dungeon map
//     col2  = center X          col3 = center Y
//     col4  = spawn radius      col5 = respawn time (ms, sparse)
//     kinds: 5 slots at cols 21,30,39,48,57 (stride 9); each = [kind, count, level, ...reserved]
// A "kind" resolves to a monster (monsters.kind_id) or an NPC (npcs.kind_id).
// Run: node etl/build-spawns.mjs
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { GAME_DIR, DB } from './config.mjs';

const S = GAME_DIR;
const b = fs.readFileSync(S + 'NPCGroup/NPCGroupInfo.dat');
const HDR = 4, REC = 444, N = Math.floor((b.length - HDR) / REC);
const KIND_SLOTS = [21, 30, 39, 48, 57];
const u = (base, ci) => b.readUInt32LE(base + ci * 4);

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
const [mons] = await c.query('SELECT kind_id FROM monsters');
const [npcs] = await c.query('SELECT kind_id FROM npcs WHERE kind_id IS NOT NULL');
const [maps] = await c.query('SELECT map_index FROM map_names');
const monSet = new Set(mons.map(m => m.kind_id));
const npcSet = new Set(npcs.map(n => n.kind_id));
const mapSet = new Set(maps.map(m => m.map_index));

// (kind_id,is_npc,map_index) -> {x,y,radius,spots}
const acc = new Map();
let groups = 0, emitted = 0;
for (let r = 1; r < N; r++) {
  const base = HDR + r * REC;
  const map = u(base, 1), x = u(base, 2), y = u(base, 3), rad = u(base, 4);
  if (!mapSet.has(map)) continue;           // needs a real map to be a location
  let hadKind = false;
  for (const slot of KIND_SLOTS) {
    const kind = u(base, slot);
    if (!kind || kind === 0xffffffff) continue;
    const isNpc = npcSet.has(kind) ? 1 : (monSet.has(kind) ? 0 : -1);
    if (isNpc === -1) continue;              // not a known monster or NPC
    hadKind = true; emitted++;
    const key = kind + '|' + isNpc + '|' + map;
    const cur = acc.get(key);
    if (cur) { cur.spots++; if (rad > cur.radius) { cur.x = x; cur.y = y; cur.radius = rad; } }
    else acc.set(key, { kind, isNpc, map, x, y, radius: rad, spots: 1 });
  }
  if (hadKind) groups++;
}

const rows = [...acc.values()].map(s => [s.kind, s.isNpc, s.map, s.x, s.y, s.radius, s.spots]);
await c.query(`DROP TABLE IF EXISTS spawns;
  CREATE TABLE spawns (
    kind_id   INT NOT NULL,
    is_npc    TINYINT NOT NULL,
    map_index INT NOT NULL,
    x INT, y INT, radius INT, spots INT,
    KEY (kind_id), KEY (map_index)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
for (let i = 0; i < rows.length; i += 1000) await c.query('INSERT INTO spawns (kind_id,is_npc,map_index,x,y,radius,spots) VALUES ?', [rows.slice(i, i + 1000)]);

const [[md]] = await c.query('SELECT COUNT(DISTINCT kind_id) n FROM spawns WHERE is_npc=0');
const [[nd]] = await c.query('SELECT COUNT(DISTINCT kind_id) n FROM spawns WHERE is_npc=1');
console.log(`spawns: ${rows.length} (kind,map) rows from ${groups} groups (${emitted} kind-slots).`);
console.log(`  ${md.n} distinct monsters and ${nd.n} distinct NPCs now have locations.`);
await c.end();
