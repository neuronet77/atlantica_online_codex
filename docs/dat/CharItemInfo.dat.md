# `CharInfo/CharItemInfo.dat` — monster/char primary DROP table

Proprietary fixed-record binary. **Not encrypted.** Parsed by `etl/parse-drops.mjs`.

## Layout
| Property | Value |
|----------|-------|
| Record size | **616 bytes = 154 × u32 (little-endian DWORD)** |
| Record count | filelen / 616 (≈ 8500) |
| Index | record index `r` **== `CharKindCode`** |
| Valid-row check | **DWORD col 0 == r** (skip records where col0 ≠ r) |

`col(n)` below = DWORD index = byte offset `n*4`.

## Drop blocks (per record)
### Block A — direct drops · columns `3, 7, 11 … 59` (stride 4)
```
[ itemUnique, rate, qty1, qty2 ]
```
### Block B — bonus drops · columns `83, 89, 95 … 119` (stride 6)
```
[ refId, count, itemUnique, rate, qty1, qty2 ]   (itemUnique = col g+2, rate = col g+3)
```
- **`rate` is /100** → value 4000 = 40.00%.
- itemUnique 0 or 0xFFFFFFFF = empty slot.
- Columns 60–82 and 120–153 are not decoded (non-drop fields).
- The Block B `refId` is **not** a group index (see `GroupItemInfo.dat.md`).

## Semantics (from the Goonzu source `cltKindItemProbabilitySet::GetRandDropItem`)
A kind's drop set is a **weighted roulette**: sum the weights, roll `rand() % max(sum, 10000)`,
pick the item whose cumulative weight passes the roll. Therefore:
- A pool summing to **< 100%** has a **"no drop"** remainder.
- A pool summing to **≥ 100%** always yields one item.
So per-monster drop rates need **not** sum to 100%.

## Resolving names
- `itemUnique` → English via `etl/items.json` (from `Item/Data/*.ndt`).
- kind → English: `CharKindInfo (KIND_<Char>→code)` × `CharAttackInfo (Char→NameTextNum)` × `TextMgr_CharInfo_ENG`.

## Gotcha
The game lists the same item in multiple slots at the same rate — dedupe per monster by
`itemUnique|rate|qty1|qty2` or a monster shows the drop 2–4×.
