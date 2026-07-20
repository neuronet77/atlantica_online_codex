# `DUI/Image/ITEMIMG<N>_40X40_00_000.tga` — item icon atlases

78 atlases, index `N = 0…88` == the item's **`ImageFile`** field. The item's **`ImageFont`** is the tile
index. Decoded by `etl/build-icons.mjs` → `public/icons/atlas<N>.png` (+ `atlas-meta.json`).
Non-standard header, so parse by the family table below (not a normal TGA).

## Grid
- Tiles are **40×40 px, 10 columns, row-major**, top-left of a 512-wide texture.
- Stored **bottom-up** (TGA origin bottom-left) → **flip vertically** so icons are top-aligned.
- Tile → sprite position: `idx = ImageFont − 1`, `col = idx % 10`, `row = floor(idx / 10)`.

## Format family — chosen by header bytes 1–2 + file size
| byte 1 | byte 2 | Format | Header | Pixels |
|--------|--------|--------|--------|--------|
| `0x01` | — | **8-bit palettized** | 18-byte + **256×3 RGB palette (768 B)** = 786 | 512×512 index bytes; palette is RGB |
| `0x00` | `0x00` | **truecolor (raw)** | 44-byte | 512×512, bpp = `(size−44)/(512×512)` |
| `0x00` | `0xd2` | **RLE-compressed 16-bit** | 18-byte + 26-byte TGA footer | RLE packets → 512×512 × `A1B5G5R5` |

### RLE-compressed 16-bit (`byte 2 == 0xd2`)
A TGA 2.0 file (footer `TRUEVISION-XFILE.`) with a run-length-encoded 16-bit body:
- Pixel data starts at **offset 18**, ends 26 bytes before EOF (the footer).
- **Packets:** header byte `h`; `cnt = (h & 0x7f) + 1`. If `h & 0x80` → **run** (one 16-bit pixel repeated `cnt`×);
  else → **literal** (`cnt` 16-bit pixels follow). Decode until 262 144 pixels.
- Each pixel is `A1 B5 G5 R5` (same as the raw 16-bit case): `R=v&31, G=v>>5&31, B=v>>10&31`, ×8.226.
- Still stored bottom-up → flip. This recovered the final **10 atlases** (idx 21,22,24,25,29,32,33,34,36,38).

### Truecolor channel order (matched to the palettized slot bg `RGB(21,32,49)`)
| bpp | size | Layout | RGB extraction |
|-----|------|--------|----------------|
| 2 | 524332 | `A1 B5 G5 R5` (16-bit LE) | R=`v&31`, G=`v>>5&31`, B=`v>>10&31`, ×8.226 |
| 3 | 786476 | bytes **`[B, R, G]`** | R=b1, G=b2, B=b0 |
| 4 | 1048620 | bytes **`[B, A, R, G]`** (b1 = 0xFF alpha) | R=b2, G=b3, B=b0 |

## Coverage
- **78 / 78 atlases decode → 100% of items** (22,009 with an icon assignment) have real icons.
- The former "unsolved" 10 (`0xd2`, irregular sizes) turned out to be **RLE-compressed 16-bit TGA**, not
  a raw format — see the RLE section above.

## Related
Skill icons exist at `NGImg/SkillIcon<N>_40X40_00_000.tga` (same format) but `Magic.ndt` has no icon
column, so the skill→icon mapping is not yet solved.
