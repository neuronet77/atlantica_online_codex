# `Item/GroupItemInfo.dat` — per-kind BONUS drop table

Proprietary fixed-record binary. **Not encrypted.** Parsed by `etl/parse-drops.mjs` (block `'G'`).
Cracked using the Goonzu source struct `cltKindItemProbability`.

This is a **parallel per-monster-kind drop table, indexed by kind_id** — record N holds the *extra*
drops for monster kind N (energy shards, crafting materials, etc. that aren't in `CharItemInfo.dat`).
This is what the in-game item-info **[Monster]** panel reads (e.g. "who drops Energy of Wind").

## Layout
| Property | Value |
|----------|-------|
| Record size | **496 bytes = 31 slots × 16 bytes** |
| Record count | filelen / 496 (≈ 2000 → kinds 0–1999 only) |
| Index | record index **== kind_id** (NOT the `CharItemInfo` Block B refId) |

## Slot (16 bytes = 4 × u32, little-endian)
```
[ itemNum(max), itemMinNum, itemUnique, probability ]
```
- **`probability` is /100** → 2400 = 24.00%.
- `itemUnique == 0` → empty slot.
- qty range is `itemMinNum … itemNum`.

## Verification
kind 220 = Fire Bear → Energy of Wind @24%; kind 230 = White Fox → Energy of Atmosphere @50% /
Energy of Wind @35% / Energy of Hail @15% (sums to 100% → the game always drops one from this pool).

## Struct origin (Goonzu `KindInfo/kindinfo.h`)
```cpp
class cltKindItemProbability {
    SI32 siItemUnique;   // item
    SI32 siProbability;  // /10000 in comment, /100 in the shipped roll code
    SI32 siItemNum;      // max qty
    SI32 siItemMinNum;   // min qty
};
```
At load, these merge into each kind's `clItemPbtSet`; `GetItemMonsterExplain(itemunique,…)` scans all
kinds' sets to build the "dropped by" list.
