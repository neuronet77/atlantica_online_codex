// Native NDT/NTX decryptor (no a.exe needed). Ported from the client decrypt algorithm.
// Usage as module: import { decryptNdt, decryptToText } from './decrypt-ndt.mjs'
// Usage as CLI:   node etl/decrypt-ndt.mjs <in.ndt> [out.bin]
import fs from 'node:fs';

const SHUFFLE = [1, 3, 2, 3, 1, 5, 4, 2, 1, 4, 2, 8, 4, 2, 6, 8, 2, 6, 4];

// Returns the decrypted payload (UTF-16LE text with BOM), header stripped.
export function decryptNdt(buf) {
  const version = buf.readUInt32LE(4);
  const key = buf[12];
  const outLen = buf.length - 24;
  const out = Buffer.alloc(outLen);
  buf.copy(out, 0, 24);

  if (version === 0x00010001) {
    for (let i = 0; i < outLen; i++) {
      let c = (buf[i + 24] - key) & 0xff;
      if (i + 1 !== outLen) c ^= buf[i + 1 + 24];
      out[i] = c & 0xff;
    }
  } else if (version === 0x00030001) {
    const nd = Math.floor(outLen / 4);
    // reverse the dword shuffle
    for (let i = nd - 1; i >= 0; i--) {
      const j = (i + SHUFFLE[i % SHUFFLE.length]) % nd;
      const a = out.readUInt32LE(i * 4), b = out.readUInt32LE(j * 4);
      out.writeUInt32LE(b, i * 4); out.writeUInt32LE(a, j * 4);
    }
    // cumulative additive decode
    const adjustedKey = (key - 0x57d3ceff) >>> 0;
    let sum = 0, carry = 0;
    for (let i = 0; i < nd; i++) {
      const iD = out.readUInt32LE(i * 4);
      out.writeUInt32LE((adjustedKey + iD + sum + carry) >>> 0, i * 4);
      sum = (sum + key) >>> 0;
      carry = iD;
    }
  } else {
    throw new Error('unknown NDT version 0x' + version.toString(16));
  }
  return out;
}

// Decrypt straight to a JS string (strips BOM), ready to split into lines.
export function decryptToText(pathOrBuf) {
  const buf = Buffer.isBuffer(pathOrBuf) ? pathOrBuf : fs.readFileSync(pathOrBuf);
  let s = decryptNdt(buf).toString('utf16le');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  return s;
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`) {
  const [, , inPath, outPath] = process.argv;
  if (!inPath) { console.error('usage: node decrypt-ndt.mjs <in.ndt> [out]'); process.exit(1); }
  const dec = decryptNdt(fs.readFileSync(inPath));
  fs.writeFileSync(outPath || inPath.replace(/\.[^.]+$/, '.dec.bin'), dec);
  console.log('decrypted', dec.length, 'bytes');
}
