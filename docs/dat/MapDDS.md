# `NMap/<Scene>/<Scene>.dds` — obfuscated top-down map textures (✅ solved)

Each map scene folder holds a top-down map image as an **obfuscated DDS** (magic `NDS@` instead of `DDS `).
Decoded by `etl/build-map-images.mjs` → `public/maps/<Scene>.png`. Credit: the deobfuscation was
documented on the Atlantica fandom wiki ("Ndoors DDS image format dissection", status SOLVED).

## Deobfuscation
Ndoors obfuscates only the **first 32 bytes** (the 8 header DWORDs); everything from byte 32 on is a
standard DDS.
1. Bytes 0–3 are the hardcoded magic `NDS@` → overwrite with `DDS ` (`44 44 53 20`). (The game reads plain
   `DDS ` files interchangeably, so the magic is just a flag, not a transform.)
2. For each DWORD at byte offsets 4, 8, …, 28: read as a 32-bit **little-endian int** and **subtract
   `0xFF107744`** (mod 2³²). This restores header length (124), flags, height, width, pitch, mipmap count.
   - Verified: Yggdrasill4 → 255×512, flags `0xA1007` (CAPS+HEIGHT+WIDTH+PIXELFORMAT+MIPMAPCOUNT+LINEARSIZE).
   - (The fandom post's "add 0xFF107744 as int" is off-by-carry on some fields; **subtract** is exact.)

## Pixel data (byte 32+)
Standard DDS. Formats seen across 602 scene textures:
- **558× uncompressed 32-bit A8R8G8B8** (pfFlags `0x41`, masks R=`0xff0000` G=`0xff00` B=`0xff` A=`0xff000000`;
  stored byte order **B,G,R,A**). Data = `width*height*4` after the 128-byte header (mipmaps follow, ignored).
- **21× DXT1, 13× DXT3, 10× DXT5** (BC1/2/3 block compression). All decoded by `build-map-images.mjs`.
DDS rows are top-down already — **no vertical flip** (unlike the item-icon TGAs).

## Linking a map to its image
`map_index → scene` via `MapTypeCode` in `1MAPINFO.NDT` (== the NMap folder name). Many `map_index`es share
one scene. Stored on `map_meta.scene` / `image_w` / `image_h`. **212 of the spawn maps** get an image; the
misses are mostly open-field / region maps with `MapTypeCode = NULL`.

## Coordinate calibration (✅ solved)
The image covers the **full map**, origin at the top-left corner, no flip. World span comes from the `.map`
header: DWORDs [3]=sectorsX, [4]=sectorsY (and [5]=[6]=32 cells/sector). **Each sector = 64 world units**, so
`world_w = sectorsX*64`, `world_h = sectorsY*64`. A spawn at world `(x,y)` maps to the image at
`px = x/world_w*image_w`, `py = y/world_h*image_h`.

Calibrated visually and confirmed on both a dungeon and a town:
- Constantinople Palace Bailey — all 18 monster markers land inside the palace courtyards, none outside.
- Rome — all 114 NPC markers land on the plaza / streets / amphitheater, none in the forest or water.

`build-map-images.mjs` reads the sector dims from `<scene>.map` and stores `map_meta.world_w/world_h`; the
map page positions markers absolutely over the `<img>` at `left/top = x/world_w, y/world_h` (%).
