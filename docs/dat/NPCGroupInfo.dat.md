# `NPCGroup/NPCGroupInfo.dat` — NPC/monster spawn groups & LOCATIONS (✅ solved)

Proprietary fixed-record binary. **Not encrypted.** Holds every spawn group: which kinds spawn, on which
map, at which x/y, in what radius. This is the source for **monster and NPC locations**.
Parsed by `etl/build-spawns.mjs` → `spawns` table.

## Layout
| Property | Value |
|----------|-------|
| Header | **4 bytes** — ASCII `"6000"` (`0x30303036`), a count/version |
| Record size | **444 bytes = 111 × u32** (little-endian) |
| Record count | **12000** (`4 + 12000×444 = 5,328,004` = file size) |
| Index | record `0` is the empty slot; real groups start at record 1 (offset 448) |

Only ~5,556 of the 12,000 records are non-empty (the rest are reserved/unused group slots).

## Record fields (`col(n)` = u32 at byte `n*4`)
| col | Field | Notes |
|-----|-------|-------|
| 0 | nation/region | 1..36 — coarse continent/nation grouping (Hanyang=1, Pusan=2, Hong Kong=6, Calcutta=10…) |
| **1** | **map index** | → `map_names` — the specific field/dungeon map (**this is the location**) |
| **2 / 3** | **center X / Y** | spawn centre on that map |
| **4** | **radius** | spawn radius (1 = fixed point, e.g. stationary NPCs) |
| 5 | respawn time | sparse; ms (86,399,000 ≈ 24 h) |
| 6, 7 | min/max count-ish | small enum 1..9 |
| 9 | float param | e.g. density/rate (`float32`) |
| **21, 30, 39, 48, 57** | **kind slots** (5) | stride **9** u32; each slot = `[kind, count, level, …6 reserved]` |
| 60–110 | reserved | mostly zero |

`kind` → a monster (`monsters.kind_id`) or an NPC (`npcs.kind_id`). 5 kind slots per group matches the
Goonzu `MAX_MONSTER_KIND_PER_GROUP = 5`, though Atlantica widened each slot from 3 to 9 u32.

## Verification
Fire Bear (kind 220) → Northeast Asia (880,501); White Fox (230) → Northeast Asia — matches their
Energy-of-Wind drop region. Sky Spirit (209) → Forest of Spirits ×4 regional maps. Duncan (NPC 1746) →
Bloody Dust Bar (46,5) radius 1 (stationary). Coverage: **1504 monsters + 936 NPCs** get locations.

## Relation to the Goonzu struct
Goonzu `MonsterGroupManager/MonsterGroupManager.h` defines `cltInitInfoPerGroup` =
`[ pclKindInfoPerGroup[5]{siKind,siValue,siLevel}, siMapIndex, siCenterX, siCenterY, siRadius, bMapBoss ]`.
Atlantica keeps the same *shape* (kinds[] + map + x + y + radius) but a larger, differently-ordered record,
so it was decoded empirically (map index range + kind-set matching) rather than by byte-for-byte struct copy.
