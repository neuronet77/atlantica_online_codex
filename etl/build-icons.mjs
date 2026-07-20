// Icons domain: decode the client's item-icon atlases -> public/icons/atlas<N>.png sprite sheets.
// Item icon = atlas ITEMIMG<ImageFile>, tile (ImageFont) in a 10-col x 40px grid, row-major, from (0,0).
// All atlases are 512x512, stored BOTTOM-UP (flip vertically). Two header families:
//   byte1==0x01 : 8-bit PALETTIZED. 18-byte header + 256*3 RGB palette (->786) + 512*512 indices.
//   byte1==0x00 : TRUECOLOR, 44-byte header + 512*512 pixels; bpp = (size-44)/(512*512):
//        16-bit (bpp2): B5 G5 R5 in low 15 bits (A1B5G5R5)   -> b1555
//        24-bit (bpp3): bytes [B, R, G]
//        32-bit (bpp4): bytes [B, A, R, G]  (byte1 of each pixel is a 0xFF alpha)
// Run: node etl/build-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { GAME_DIR } from './config.mjs';

const SRC = GAME_DIR + 'DUI/Image';
const OUT = 'public/icons';
const W = 512, H = 512, PLANE = W * H;

// minimal PNG (RGBA) encoder
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = x => { let c = 0xffffffff; for (let i = 0; i < x.length; i++) c = crcT[(c ^ x[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const cd = Buffer.concat([Buffer.from(type), data]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc32(cd)); return Buffer.concat([l, cd, cr]); };
function png(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([sig, chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// return an RGBA buffer (already flipped) for a supported atlas, or null if the format isn't handled
function decodeAtlas(b) {
  const rgba = Buffer.alloc(PLANE * 4);
  const put = (y, x, r, g, bl) => { const o = (y * W + x) * 4; rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = bl; rgba[o + 3] = 255; };
  if (b[2] === 0xd2) {                                             // RLE-compressed 16-bit TGA (A1 B5 G5 R5)
    const px = new Uint16Array(PLANE);                            // 18-byte header, RLE packets, 26-byte TGA footer
    let i = 18, p = 0; const end = b.length - 26;
    while (p < PLANE && i < end) {
      const h = b[i++], cnt = (h & 0x7f) + 1;
      if (h & 0x80) { const v = b.readUInt16LE(i); i += 2; for (let k = 0; k < cnt; k++) px[p++] = v; }   // run
      else { for (let k = 0; k < cnt && i + 1 < end; k++) { px[p++] = b.readUInt16LE(i); i += 2; } }       // literal
    }
    for (let y = 0; y < H; y++) { const src = (H - 1 - y) * W; for (let x = 0; x < W; x++) { const v = px[src + x]; put(y, x, Math.round((v & 31) * 8.226), Math.round((v >> 5 & 31) * 8.226), Math.round((v >> 10 & 31) * 8.226)); } }
    return { rgba, kind: 'rle16' };
  }
  if (b[1] === 0x01 && b.length === 262930) {                     // 8-bit palettized
    const PAL = 18, DATA = 786;
    const pal = new Array(256);
    for (let i = 0; i < 256; i++) pal[i] = [b[PAL + i * 3], b[PAL + i * 3 + 1], b[PAL + i * 3 + 2]];
    for (let y = 0; y < H; y++) { const src = DATA + (H - 1 - y) * W; for (let x = 0; x < W; x++) { const c = pal[b[src + x]]; put(y, x, c[0], c[1], c[2]); } }
    return { rgba, kind: 'pal8' };
  }
  if (b[1] === 0x00) {                                            // truecolor, 44-byte header
    const OFF = 44, bpp = (b.length - OFF) / PLANE;
    if (bpp === 3) {                                              // [B, R, G]
      for (let y = 0; y < H; y++) { const row = OFF + (H - 1 - y) * W * 3; for (let x = 0; x < W; x++) { const s = row + x * 3; put(y, x, b[s + 1], b[s + 2], b[s]); } }
      return { rgba, kind: 'true24' };
    }
    if (bpp === 4) {                                              // [B, A, R, G]
      for (let y = 0; y < H; y++) { const row = OFF + (H - 1 - y) * W * 4; for (let x = 0; x < W; x++) { const s = row + x * 4; put(y, x, b[s + 2], b[s + 3], b[s]); } }
      return { rgba, kind: 'true32' };
    }
    if (bpp === 2) {                                              // A1 B5 G5 R5
      for (let y = 0; y < H; y++) { const row = OFF + (H - 1 - y) * W * 2; for (let x = 0; x < W; x++) { const v = b.readUInt16LE(row + x * 2); const r = Math.round((v & 31) * 8.226), g = Math.round((v >> 5 & 31) * 8.226), bl = Math.round((v >> 10 & 31) * 8.226); put(y, x, r, g, bl); } }
      return { rgba, kind: 'true16' };
    }
  }
  return null;
}

fs.mkdirSync(OUT, { recursive: true });
const files = fs.readdirSync(SRC).filter(f => /^ITEMIMG(\d+)_40X40_00_000\.tga$/i.test(f));
const dims = {}; const kinds = {}; let done = 0; const skipped = [];
for (const f of files) {
  const n = +f.match(/^ITEMIMG(\d+)_/i)[1];
  const dec = decodeAtlas(fs.readFileSync(path.join(SRC, f)));
  if (!dec) { skipped.push(n); continue; }
  fs.writeFileSync(path.join(OUT, `atlas${n}.png`), png(W, H, dec.rgba));
  dims[n] = { w: W, h: H, cols: 10, tile: 40 }; kinds[dec.kind] = (kinds[dec.kind] || 0) + 1; done++;
}
fs.writeFileSync(path.join(OUT, 'atlas-meta.json'), JSON.stringify({ tile: 40, cols: 10, width: W, atlases: dims }));
console.log(`icons: wrote ${done} atlas PNGs (${Object.entries(kinds).map(([k, v]) => `${k}:${v}`).join(', ')}). skipped ${skipped.length}: ${skipped.join(',')}`);
