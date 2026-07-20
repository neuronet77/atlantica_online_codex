// NPC shop catalogs.
// The client stores buyable items + prices in ONE file (NPCTradeItem_ENG.ndt) with a
// `Param` flag that splits it into two shared catalogs (not per-individual-NPC):
//   Param 0 -> 'general'  : the standard town-merchant catalog (weapons, armor, potions,
//                           food, materials, books, scrolls, tools, ...).
//   Param 1 -> 'housing'  : the furniture / housing shop catalog (tables, beds, wallpaper,
//                           farms, mines, ...).
// English names + icons come from our `items` table (the file's Name column is Korean).
// Run: node etl/build-shop.mjs
import mysql from 'mysql2/promise';
import { decryptToText } from './decrypt-ndt.mjs';
import { GAME_DIR, DB, LANG } from './config.mjs';

const S = GAME_DIR;

const L = decryptToText(S + `LANG/${LANG}/NPCTRADEITEM/NPCTradeItem_${LANG}.ndt`).split(/\r?\n/);
const di = L.findIndex(l => l.trim() === '<Data>');
const rows = [];
const seen = new Set();
for (let i = di + 2; i < L.length; i++) {
  const f = L[i].split('\t');
  if (!/^\d+$/.test(f[0])) continue;
  const unique = +f[0];
  const catalog = f[1] === '1' ? 'housing' : 'general';
  const price = +f[3] || 0;
  const key = unique + '|' + catalog;
  if (seen.has(key)) continue;           // same item can't appear twice in a catalog
  seen.add(key);
  rows.push([unique, catalog, price]);
}

const c = await mysql.createConnection({ ...DB, multipleStatements: true });
await c.query(`DROP TABLE IF EXISTS shop_items;
  CREATE TABLE shop_items (
    item_unique INT NOT NULL,
    catalog     VARCHAR(16) NOT NULL,
    price       INT NOT NULL,
    PRIMARY KEY (item_unique, catalog),
    KEY (catalog)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`);
for (let i = 0; i < rows.length; i += 500) {
  await c.query('INSERT INTO shop_items (item_unique,catalog,price) VALUES ?', [rows.slice(i, i + 500)]);
}

// coverage report
const [[g]] = await c.query("SELECT COUNT(*) n FROM shop_items WHERE catalog='general'");
const [[hh]] = await c.query("SELECT COUNT(*) n FROM shop_items WHERE catalog='housing'");
const [[named]] = await c.query('SELECT COUNT(*) n FROM shop_items s JOIN items i ON i.unique_id=s.item_unique');
console.log(`shop_items: ${rows.length} rows  (general ${g.n}, housing ${hh.n});  ${named.n} resolve to a known item`);
await c.end();
