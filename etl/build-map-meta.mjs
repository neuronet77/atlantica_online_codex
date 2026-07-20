// Map metadata + category from NMap/1MAPINFO.NDT.
// Categories derived from the type signals:
//   Region  = bMainMap=1        (continent-scale hunting maps: Northeast Asia, Central Asia…)
//   Town    = VillageUnique>0 or MapTypeCode LIKE 'Village%'  (Hanyang, Pusan, Rome…)
//   Housing = MapTypeCode LIKE 'PersonalHouse%'
//   Arena   = BattleMap=1 or MapTypeCode LIKE '%Arena%'
//   Dungeon = IndunType set (instanced dungeons)
//   Field   = everything else
// Run: node etl/build-map-meta.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB } from './config.mjs';

const S = GAME_DIR;
const L = decryptToText(S + 'NMap/1MAPINFO.NDT').split(/\r?\n/);
const di = L.findIndex(l => l.trim() === '<Data>');
const h = L[di + 1].split('\t');
const col = name => h.indexOf(name);
const iIdx = col('MapIndex'), iType = col('MapTypeCode'), iVil = col('VillageUnique'),
      iRec = col('RecommendLevel'), iParent = col('ParentMap'), iMain = col('bMainMap'),
      iBattle = col('BattleMap'), iIndun = col('IndunType');

const clean = v => (v == null || v === 'NULL' || v === '') ? null : v;
function categorize(type, vil, main, battle, indun) {
  if (main === '1') return 'Region';
  if ((vil && +vil > 0) || /^Village/i.test(type || '')) return 'Town';
  if (/^PersonalHouse/i.test(type || '')) return 'Housing';
  if (battle === '1' || /Arena/i.test(type || '')) return 'Arena';
  if (clean(indun)) return 'Dungeon';
  return 'Field';
}

const rows = [];
for (let i = di + 2; i < L.length; i++) {
  const f = L[i].split('\t');
  if (!/^\d+$/.test(f[iIdx])) continue;
  const cat = categorize(f[iType], f[iVil], f[iMain], f[iBattle], f[iIndun]);
  const scene = clean(f[iType]);        // MapTypeCode == the NMap scene/folder name (holds the .dds image)
  rows.push([+f[iIdx], cat, clean(f[iRec]) ? +f[iRec] : null, clean(f[iParent]) ? +f[iParent] : null, clean(f[iVil]) ? +f[iVil] : null, scene]);
}

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
await c.query(`DROP TABLE IF EXISTS map_meta;
  CREATE TABLE map_meta (
    map_index INT PRIMARY KEY,
    category VARCHAR(16) NOT NULL,
    recommend_level INT,
    parent_map INT,
    village_unique INT,
    scene VARCHAR(48),
    image_w INT,          -- filled by build-map-images.mjs when the scene's .dds decodes
    image_h INT,
    world_w INT,          -- world-coordinate span (sectors*64); spawn x maps to image via x/world_w
    world_h INT,
    KEY (category), KEY (scene)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
for (let i = 0; i < rows.length; i += 500) await c.query('INSERT INTO map_meta (map_index,category,recommend_level,parent_map,village_unique,scene) VALUES ?', [rows.slice(i, i + 500)]);

const [cats] = await c.query('SELECT category, COUNT(*) n FROM map_meta GROUP BY category ORDER BY n DESC');
console.log('map_meta:', rows.length, 'maps categorized —', cats.map(r => `${r.category}:${r.n}`).join(', '));
const [[towns]] = await c.query("SELECT COUNT(DISTINCT s.map_index) n FROM spawns s JOIN map_meta mm ON mm.map_index=s.map_index WHERE mm.category='Town'");
console.log(`towns with spawns: ${towns.n}`);
await c.end();
