// Decode the client's obfuscated map textures -> public/maps/<scene>.png (top-down floor plans).
// Ndoors "NDS@" DDS obfuscation (per the atlantica.fandom.com dissection, SOLVED):
//   - first 4 bytes are the hardcoded magic "NDS@" -> restore to "DDS "
//   - each header DWORD in bytes 4..31 was += 0xFF107744 -> subtract it (as a 32-bit LE int)
//   - bytes 32+ are a standard DDS (uncompressed A8R8G8B8, or DXT1/3/5)
// Scene (== NMap folder == MapTypeCode) links a map to its image; many maps share one scene.
// Run: node etl/build-map-images.mjs   (after build-map-meta.mjs)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import mysql from 'mysql2/promise';
import { GAME_DIR, DB } from './config.mjs';

const SRC = GAME_DIR + 'NMap';
const OUT = 'public/maps';

// ---- PNG encoder ----
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = x => { let c = 0xffffffff; for (let i = 0; i < x.length; i++) c = crcT[(c ^ x[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (ty, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const cd = Buffer.concat([Buffer.from(ty), d]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc32(cd)); return Buffer.concat([l, cd, cr]); };
function png(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([sig, chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---- DDS deobfuscation + decode -> {w,h,rgba} or null ----
function deobfuscate(b) {
  if (b.toString('ascii', 0, 4) === 'DDS ') return b;
  if (b.toString('ascii', 0, 4) !== 'NDS@') return null;
  const o = Buffer.from(b);
  o[0] = 0x44; o[1] = 0x44; o[2] = 0x53; o[3] = 0x20;                 // "DDS "
  for (let f = 4; f < 32; f += 4) o.writeUInt32LE((o.readUInt32LE(f) - 0xFF107744) >>> 0, f);
  return o;
}
const c565 = (v, out, o) => { out[o] = ((v >> 11 & 31) * 255 / 31) | 0; out[o + 1] = ((v >> 5 & 63) * 255 / 63) | 0; out[o + 2] = ((v & 31) * 255 / 31) | 0; };
function dxtColors(b, off) {                                          // returns 4 RGB triples for a BC block
  const c0 = b.readUInt16LE(off), c1 = b.readUInt16LE(off + 2);
  const col = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]; const t = new Uint8Array(3);
  c565(c0, t, 0); col[0] = [t[0], t[1], t[2]]; c565(c1, t, 0); col[1] = [t[0], t[1], t[2]];
  if (c0 > c1) { for (let k = 0; k < 3; k++) { col[2][k] = (2 * col[0][k] + col[1][k]) / 3 | 0; col[3][k] = (col[0][k] + 2 * col[1][k]) / 3 | 0; } }
  else { for (let k = 0; k < 3; k++) { col[2][k] = (col[0][k] + col[1][k]) / 2 | 0; col[3][k] = 0; } }
  return { col, punch: c0 <= c1 };
}
function decode(d) {
  const h = d.readUInt32LE(12), w = d.readUInt32LE(16), fourCC = d.toString('ascii', 84, 88), data = 128;
  const rgba = Buffer.alloc(w * h * 4);
  if (fourCC !== 'DXT1' && fourCC !== 'DXT3' && fourCC !== 'DXT5') {   // uncompressed 32-bit A8R8G8B8 (bytes B,G,R,A)
    const px = d.slice(data);
    for (let i = 0; i < w * h; i++) { const s = i * 4; rgba[i * 4] = px[s + 2]; rgba[i * 4 + 1] = px[s + 1]; rgba[i * 4 + 2] = px[s]; rgba[i * 4 + 3] = 255; }
    return { w, h, rgba };
  }
  const bpb = fourCC === 'DXT1' ? 8 : 16;                             // block-compressed (4x4 blocks)
  let p = data;
  for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4) {
    let alpha = null, cOff = p;
    if (fourCC === 'DXT3') { alpha = d.slice(p, p + 8); cOff = p + 8; }
    else if (fourCC === 'DXT5') { const a0 = d[p], a1 = d[p + 1]; const bits = d.slice(p + 2, p + 8); alpha = { a0, a1, bits }; cOff = p + 8; }
    const { col } = dxtColors(d, cOff); const idx = d.readUInt32LE(cOff + 4);
    for (let py = 0; py < 4; py++) for (let px = 0; px < 4; px++) {
      const x = bx + px, y = by + py; if (x >= w || y >= h) continue;
      const ci = (idx >> (2 * (py * 4 + px))) & 3; const o = (y * w + x) * 4;
      rgba[o] = col[ci][0]; rgba[o + 1] = col[ci][1]; rgba[o + 2] = col[ci][2];
      let a = 255;
      if (fourCC === 'DXT3') { const n = (alpha[Math.floor((py * 4 + px) / 2)] >> ((py * 4 + px) % 2 ? 4 : 0)) & 0xf; a = n * 17; }
      else if (fourCC === 'DXT5') { const ai = py * 4 + px; const bo = ai * 3; const byteI = bo >> 3, sh = bo & 7; const code = ((alpha.bits[byteI] | (alpha.bits[byteI + 1] << 8)) >> sh) & 7; const A0 = alpha.a0, A1 = alpha.a1; a = A0 > A1 ? [A0, A1, (6 * A0 + A1) / 7, (5 * A0 + 2 * A1) / 7, (4 * A0 + 3 * A1) / 7, (3 * A0 + 4 * A1) / 7, (2 * A0 + 5 * A1) / 7, (A0 + 6 * A1) / 7][code] : [A0, A1, (4 * A0 + A1) / 5, (3 * A0 + 2 * A1) / 5, (2 * A0 + 3 * A1) / 5, (A0 + 4 * A1) / 5, 0, 255][code]; a |= 0; }
      rgba[o + 3] = a;
    }
    p += bpb;
  }
  return { w, h, rgba };
}

// ---- link scenes to maps, decode each scene once ----
const c = await mysql.createConnection({ ...DB, multipleStatements: true });
const [scenes] = await c.query('SELECT DISTINCT scene FROM map_meta WHERE scene IS NOT NULL');
fs.mkdirSync(OUT, { recursive: true });

// world span: the .map header gives the sector grid ([3]=sectorsX,[4]=sectorsY); 64 world units/sector.
// (Calibrated visually: monster spawns land inside dungeon rooms / town plazas at exactly 64/sector.)
const WORLD_PER_SECTOR = 64;
function worldSize(scene) {
  const mp = path.join(SRC, scene, scene + '.map');
  if (!fs.existsSync(mp)) return null;
  const fd = fs.openSync(mp, 'r'); const hdr = Buffer.alloc(20); fs.readSync(fd, hdr, 0, 20, 0); fs.closeSync(fd);
  const sx = hdr.readUInt32LE(12), sy = hdr.readUInt32LE(16);
  if (!sx || !sy || sx > 100 || sy > 100) return null;
  return { w: sx * WORLD_PER_SECTOR, h: sy * WORLD_PER_SECTOR };
}

let done = 0, failed = 0; const dims = {};
for (const { scene } of scenes) {
  const dds = path.join(SRC, scene, scene + '.dds');
  if (!fs.existsSync(dds)) continue;
  try {
    const d = deobfuscate(fs.readFileSync(dds)); if (!d) { failed++; continue; }
    const img = decode(d);
    fs.writeFileSync(path.join(OUT, scene + '.png'), png(img.w, img.h, img.rgba));
    dims[scene] = { w: img.w, h: img.h, world: worldSize(scene) }; done++;
  } catch (e) { failed++; console.warn('  x', scene, e.message); }
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(dims));
for (const [scene, d] of Object.entries(dims)) await c.query(
  'UPDATE map_meta SET image_w=?, image_h=?, world_w=?, world_h=? WHERE scene=?',
  [d.w, d.h, d.world?.w ?? null, d.world?.h ?? null, scene]);

const [[mapped]] = await c.query('SELECT COUNT(*) n FROM map_meta WHERE image_w IS NOT NULL');
const [[spawnMapped]] = await c.query('SELECT COUNT(DISTINCT s.map_index) n FROM spawns s JOIN map_meta mm ON mm.map_index=s.map_index WHERE mm.image_w IS NOT NULL');
console.log(`map images: decoded ${done} scenes (${failed} failed) -> public/maps/. ${mapped.n} maps have an image; ${spawnMapped.n} of the spawn maps.`);
await c.end();
