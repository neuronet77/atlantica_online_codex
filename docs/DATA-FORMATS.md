# Atlantica Global — Client Data Formats (reverse-engineered)

This documents the binary/encrypted formats used by the Atlantica Global client
(`D:\SteamLibrary\steamapps\common\Atlantica Global`) that the Codex ETL decodes.
All offsets are byte offsets; all multi-byte integers are **little-endian** unless noted.

---

## 1. `.ndt` / `.ntx` — NCR-encrypted text tables

Most game tables are tab-separated text, encrypted with an "NCR" scheme.
Decoder: `etl/decrypt-ndt.mjs` (`decryptToText(pathOrBuf)`), verified byte-identical to the client's `a.exe`.

**24-byte header:**

| Offset | Size | Field |
|--------|------|-------|
| 0 | 4 | magic `NCR\0` (`0x004E4352`) |
| 4 | 4 | version |
| 8 | 4 | fileSize |
| 12 | 1 | key (byte) |
| 13 | 3 | padding |
| 16 | 4 | u32 |
| 20 | 4 | u32 |

**Body decode depends on version:**
- **`0x00030001`** — dword-shuffle-reversal using the map
  `[1,3,2,3,1,5,4,2,1,4,2,8,4,2,6,8,2,6,4]`, then additive decode:
  `adjKey = (key − 0x57D3CEFF) >>> 0`, cumulative sum with carry.
- **`0x00010001`** — per-byte subtract/XOR.

Decrypted body is UTF-8 tab-separated rows. **Gotcha:** PowerShell `Export-Csv -Encoding utf8`
adds a BOM that breaks `JSON.parse` / first-column header lookups — strip `/^﻿/`.

Each table has a header row (found by scanning for a known first-column name, e.g. `Unique`, `Magic_Kind`).
Many tables pair with a `TextMgr_*_ENG.ntx` for English strings, keyed by a numeric text id.

---

## 2. `CharInfo/CharItemInfo.dat` — monster/char DROP TABLE

Proprietary fixed-record binary. **Not encrypted.**

- **Record size:** 616 bytes = **154 × u32 (DWORD)**
- **Record count:** file length / 616 (≈ 8500)
- **Index:** record index `r` == `CharKindCode`. A record is "real" when **DWORD col 0 == r**
  (skip records where `col0 != r`).

Two drop blocks inside each record (column = DWORD index):

**Block A** — direct drops, columns `3, 7, 11 … 59` (stride 4):
```
[ itemUnique, rate, qty1, qty2 ]      rate is /100 (i.e. value 4000 = 40.00%)
```

**Block B** — bonus drops, columns `83, 89, 95 … 119` (stride 6):
```
[ refId, count, itemUnique, rate, qty1, qty2 ]   itemUnique at col g+2; rate at g+3
```

Decoder: `etl/parse-drops.mjs`. `itemUnique` resolves to English via `etl/items.json`
(built from `Item/Data/*.ndt`). Kind → English name via
`CharKindInfo (KIND_<Char> → code)` × `CharAttackInfo (Char → NameTextNum)` × `TextMgr_CharInfo_ENG`.

**Dedup:** the game lists the same item in multiple slots at the same rate; the parser
collapses duplicates per monster by `itemUnique|rate|qty1|qty2` (otherwise a monster shows the
same drop 2–4×).

**Columns 60–82 and 120–153 are not decoded (appear to be non-drop fields).**

### `Item/GroupItemInfo.dat` — per-kind BONUS drops (the "group" drop table)
CRACKED via the Goonzu source (`cltKindItemProbability = {siItemUnique, siProbability, siItemNum, siItemMinNum}`).
This is a **parallel per-monster-kind drop table, indexed by kind_id** (group N = kind N's extra drops).
- **Record size: 496 bytes = 31 slots × 16 bytes.** Record count = filelen/496 (≈2000, so only kinds 0-1999).
- **Slot = 4× u32: `[itemNum(max), itemMinNum, itemUnique, probability]`** — probability `/100` = percent
  (2400 → 24%). itemUnique==0 = empty slot.
- These are REAL monster drops (energy/materials that aren't in CharItemInfo.dat). e.g. kind 220 Fire Bear
  → Energy of Wind @24%; kind 230 White Fox → Energy of Wind @35%. This is the in-game item-info [Monster]
  list. `parse-drops.mjs` adds them as **block 'G'** (shown as "bonus"). The refId in CharItemInfo Block B
  is NOT a group index — the link is simply group_index == kind_id.

---

## 3. Item icons — `DUI\Image\ITEMIMG<ImageFile>_40X40_00_000.tga`

78 atlases, index `0–88` = the item's `ImageFile` field. `ImageFont` = tile index (1-based),
laid out **10 columns × 40px tiles, row-major** in the top-left of a 512-wide texture.
Images are stored **bottom-up** (TGA origin bottom-left) — **flip vertically** so icons are top-aligned.
Non-standard header (`idlen 0`, `colormaptype`/`imagetype` bytes vary); parse by the family below.
Decoder: `etl/build-icons.mjs` → `public/icons/atlas<N>.png` + `atlas-meta.json`.
Tile → sprite position: `idx = ImageFont−1`, `col = idx % 10`, `row = floor(idx / 10)`.

**Format family is chosen by header byte 1 + file size:**

| byte 1 | Format | Header | Pixels |
|--------|--------|--------|--------|
| `0x01` | 8-bit **palettized** | 18-byte + **256×3 RGB palette (768 B)** = 786 | 512×512 index bytes, palette is RGB |
| `0x00` | **truecolor** | 44-byte | 512×512, bpp = `(size−44)/(512×512)` |

Truecolor channel order (found by matching the dark-slot background to the palettized atlas's
`RGB(21,32,49)`):

| bpp | size | Layout | RGB extraction |
|-----|------|--------|----------------|
| 2 | 524332 | `A1 B5 G5 R5` (16-bit LE) | R=`v&31`, G=`v>>5&31`, B=`v>>10&31`, ×8.226 |
| 3 | 786476 | bytes **`[B, R, G]`** | R=b1, G=b2, B=b0 |
| 4 | 1048620 | bytes **`[B, A, R, G]`** (byte1 = 0xFF alpha) | R=b2, G=b3, B=b0 |

Coverage: **68/78 atlases → 82.3% of items** have real icons.
**Unsolved:** 10 atlases with header **byte 2 == `0xd2`** (idx 21,22,24,25,29,32,33,34,36,38),
irregular sizes (315873…765816), uncompressed (long `0xff` runs) but dimensions don't factor
cleanly and header bytes 3–15 are a constant signature (no dimension field) — need per-file RE.
Uncovered items fall back to the empty dark inventory-slot placeholder.

---

## 4. `NPCGroup\NPCGroupInfo.dat` — spawn locations (UNSOLVED)

Opaque fixed-record binary (~888-byte records). Positions (MapIndex / X / Y) appear around
offset 448+, but NPC identity is a numeric id whose join to a kind is undocumented.
Monster **spawn locations** remain blocked on this file.

---

## 5. Key text/data tables & join keys used by the ETL

| Domain | Data source(s) | English via |
|--------|----------------|-------------|
| Items | `Item/Data/ItemType*.ndt` (`Unique`, `NameTextNum`, `Code`, `GradeCode`, `ImageFile`, `ImageFont`, `Explain`) | name: `NameTextNum→TextMgr_Item`; **description: `Explain→TextMgr_ItemHelper`** (NOT NameTextNum) |
| Crafting | item-table `Material` (`itemId(qty)+…`), `MakeSkillLevel`, `Work` (BIGINT!) | — |
| Quests | `NewQuest/<code>/Quest_<code>.ndt` blocks | `TextMgr_Quest_ENG` (keys like `at1.39974.2.first.1`) |
| Quest NPCs | quest `file_code` → `CharInfo/SystemNPCInfo.ndt` NPCKind → `CharAttackInfo` → `TextMgr_CharInfo_ENG` | authoritative NPC names |
| Maps | `NMap/MapInfo.ndt` (MapIndex→MapNameNum) | `TextMgr_Map_ENG` |
| Magic skills (names) | **`TextMgr_Magic_ENG.ntx`** (name row + description row, grouped by category col2 = source merc) | that table IS the name source (`build-skills.mjs`) |
| Magic stats (per kind) | **`Magic/Magic.ndt`** keyed by `MAGIC_*` kind → `magic_stats` (`build-magic-stats.mjs`) | element/target/shape/AP/cooldown/effect; joined on the `MAGIC_*` codes carried by monsters/mercs/classes |
| Craft/Life skills | `CharInfo/MakeSkillInfo.ndt` (39 `MAKESKILL_*` codes) | humanized |
| Boxes | `LANG/<LANG>/PackageSET.ndt` + parsed item descriptions ("※ Contents ※ - Item xN") | — |

### The `Magic.ndt` ↔ `TextMgr_Magic` gap (magic **display** skills carry name/description only)
`Magic.ndt` holds combat stats (element/target/shape/AP/damage) keyed by `MAGIC_*` kinds but only has
**Korean** names; `TextMgr_Magic_ENG` holds the English names but no `MAGIC_*` key, so there is no clean
English-name → `MAGIC_*` bridge. Therefore the browsable **Magic Skills** list (`skills` table) carries only
the reliable fields — English name + description — while the per-kind stats live in a separate `magic_stats`
table (from `Magic.ndt`) and are joined wherever a unit actually references a `MAGIC_*` code (monster, merc
and class skill panels, combos). Skill **icons** are not in the data at all — that mapping is in the client's
compiled UI, not the `.ndt` files.

---

## 6. Notable UNUSED client data (wiki expansion opportunities)

| Domain | Files |
|--------|-------|
| **Mercenaries** | `CharInfo/CharAttackInfo`, `CharKindInfo`, `EquipType`, `WpnType`, `ClassTypeIndex`, `Synastry` |
| **NPC vendors** | `CharInfo/NPCSellIndex`, `SystemNPCInfo` |
| **Skill combos** | `Magic/ComboMagicCheck` |
| **Status effects** | `Magic/PICSTATUSINFO`, `PicIndex` |
| **Maps/dungeons** | `NMap/MapInfo`, `ContinentInfo`, `GateInfo`, `RAIDGROUPINDUNINFO`, `PERSONINDUNINFO` |
| **Item sets** | `Item/Data/ItemSetInfo` |
| **Rides/mounts** | `CharInfo/RideKindInfo`, `RIDECOLLECTION`, `NBATTLEFIELD/ItemTypeRide` |
| **PvP/Battlefield** | `Magic/BF_MagicPvP`, `CharInfo/BF_SYNASTRY_PHYSICAL` |
