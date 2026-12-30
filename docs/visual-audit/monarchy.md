# Visual Audit Plan 5 of 7: `monarchy` (The United and Divided Monarchy)

**Audience:** Implementing engineering agent.  
**Prerequisite:** `docs/visual-audit/OVERALL_PLAN.md` MUST be implemented and committed first.  
**Scope:** Map-specific fixes for `maps/monarchy.map.json` only.

---

## 0. Audit Findings Summary

### Resolved Automatically by `OVERALL_PLAN.md`
- Left-edge graticule ticks (`31°N`, `32°N`, `33°N`) clipping at `x0 = -0.7 px`.
- `print-bw` kingdom contrast & `united_monarchy` side-indication: `united_monarchy` now carries a subtle `0.08` fill tint (`#777777`) so readers immediately distinguish inside vs. outside even when north/south borders exit the frame; `regions.stroke` is darkened to `#555555` (`0.85 px`) and grayscale fills spread (`#d0–#f2`).
- `app-dark` kingdom differentiation boosted (`opacity: 0.45`, separated hues).
- Arabic title cartouche excess left padding (`+98 px` dead whitespace), RTL scale bar right-tick overhang, Arabic Western numerals, white cutout halos on `Great Sea`/`Sea of Chinnereth`/`Salt Sea`, and legend padding/symbol balance (`site` diamond vs `mountain` triangle).

### Remaining Map-Specific Defects Addressed Below
1. **Critical — `scythopolis` (`Beth-shan`) and `gilgal` (`Gilgal (?)`) both cross directly over the Jordan River** (all 4 themes, all 4 languages).
2. **Critical — `ziklag`, `gezer`, `ekron`, and `gath` all collide with the `united_monarchy` / Philistia–Judah dashed border**, and `gath` (`dy: 18`) floats ambiguously far below its dot (all 4 themes, all 4 languages).
3. **Critical — `shunem` sits squarely on top of the Kishon River** and crowds `megiddo` in Arabic (all 4 themes, all 4 languages).
4. **Critical — `mount_carmel` crosses both the Mediterranean coastline AND the `united_monarchy` dashed coastal border**, and the `united_monarchy` overlay draws noisy red/black dashes on top of the Mediterranean coastline from Carmel to Joppa.
5. **Critical — Scale bar bottom text (`30 ميل` / `30 mi`) comes within ~2 px of the bottom print frame** (`scaleBar.y: 1178`).
6. **Moderate — `united_monarchy` eastern dashed border passes behind the Legend box and protrudes below it** (`app-light` / `app-dark` stub below Legend); `dan` crosses upper Jordan in `he`/`ar`; `mahanaim` touches Jabbok River in `en`/`es`; `philistia` clips dashed border in `en`/`es`; `aroer` kisses Arnon River in `he`/`ar`; `river_yarmuk` sits tightly on river in `he`/`ar`; `jericho` (`dy: 12`) crowds `jerusalem`; Spanish legend `Monarquía Unida (David y Salomón)` has tight right margin (`width: 296`).

---

## 1. WP-1: Enable `inlandBorderOnly` & Update `labelOverrides` / `furniture` in `maps/monarchy.map.json`

### Files to Edit
- `maps/monarchy.map.json`

### Exact Edits
1. **Enable `inlandBorderOnly: true` on `united_monarchy` layer** (~line 70):
   ```json
   {
     "id": "united_monarchy",
     "type": "polygon",
     "role": "empire",
     "source": "eras/monarchy/united-monarchy.geojson",
     "clipToLand": true,
     "inlandBorderOnly": true,
     "defaultVisible": true
   },
   ```
   *(Eliminates the noisy dashed overlay drawn directly along the Mediterranean coastline from Mount Carmel to Joppa while keeping all inland United Monarchy borders crisp!)*

2. **Update `labelOverrides`** (keep all unlisted overrides untouched):

| Key | Old Value | New Exact Value | Reason |
| --- | --- | --- | --- |
| `"river_yarmuk"` | `{ "anchor": "center", "dx": 44, "dy": -14, "rotation": -3 }` | `{ "anchor": "center", "dx": 44, "dy": -17, "rotation": -3 }` | Gives `he`/`ar` clean clearance above Yarmuk River |
| `"philistia"` | `{ "anchor": "center", "dx": 28, "dy": -2, "rotation": -62 }` | `{ "anchor": "center", "dx": 8, "dy": 26, "rotation": -62 }` | Clears dashed Philistia–Judah border & opens room for `ekron` |
| `"jerusalem"` | `{ "anchor": "left", "dx": 11, "dy": 4 }` | `{ "anchor": "left", "dx": 11, "dy": 9 }` | Opens comfortable gap below `jericho` |
| `"mount_carmel"` | `{ "anchor": "right", "dx": -9, "dy": 4, "twoLine": true }` | `{ "anchor": "right", "dx": -15, "dy": -2, "twoLine": true, "leader": true }` | Moves cleanly offshore with crisp leader line |
| `"dan"` | `{ "anchor": "left", "dx": 8, "dy": 8 }` | `{ "anchor": "left", "dx": 10, "dy": 3 }` | Clears upper Jordan River in `he`/`ar` |
| `"shunem"` | `{ "anchor": "right", "dx": -8, "dy": -4 }` | `{ "anchor": "left", "dx": 7, "dy": 2 }` | Moves east completely off Kishon River & `megiddo` |
| `"jezreel"` | `{ "anchor": "right", "dx": -8, "dy": 12 }` | `{ "anchor": "right", "dx": -8, "dy": 10 }` | Pulls closer to dot, clear of `megiddo`, `mount_gilboa`, and `Beth-shan` |
| `"mount_gilboa"` | `{ "anchor": "right", "dx": -9, "dy": 10, "twoLine": true }` | `{ "anchor": "right", "dx": -9, "dy": 14, "twoLine": true }` | Clean separation below `jezreel` |
| `"scythopolis"` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | `{ "anchor": "center", "dx": -4, "dy": -10 }` | Lifts west of Jordan River completely off channel |
| `"mahanaim"` | `{ "anchor": "left", "dx": 8, "dy": 12 }` | `{ "anchor": "left", "dx": 8, "dy": 16 }` | Drops cleanly below Jabbok River in `en`/`es` |
| `"jericho"` | `{ "anchor": "right", "dx": -8, "dy": 12 }` | `{ "anchor": "right", "dx": -8, "dy": 10 }` | Balances gap between `mizpah_benjamin` and `jerusalem` |
| `"gilgal"` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | `{ "anchor": "center", "dx": -2, "dy": -11 }` | Keeps `Gilgal (?)` on west bank off Jordan River |
| `"gezer"` | `{ "anchor": "right", "dx": -8, "dy": 4 }` | `{ "anchor": "center", "dx": 0, "dy": -10 }` | Lifts cleanly above Philistia–Israel/Judah dashed corner |
| `"ekron"` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | `{ "anchor": "right", "dx": -8, "dy": 4 }` | Moves west into Philistia off vertical dashed border |
| `"gath"` | `{ "anchor": "left", "dx": 8, "dy": 18 }` | `{ "anchor": "left", "dx": 8, "dy": 7 }` | Pulls tight to its marker (no longer detached `18 px`) |
| `"bethlehem"` | `{ "anchor": "right", "dx": -8, "dy": 2 }` | `{ "anchor": "left", "dx": 8, "dy": 5 }` | Moves east into open Judah, freeing `gath` |
| `"ziklag"` | `{ "anchor": "right", "dx": -8, "dy": 4 }` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | Moves east into open Judah completely off dashed border |
| `"aroer"` | `{ "anchor": "left", "dx": 8, "dy": -2 }` | `{ "anchor": "left", "dx": 8, "dy": -6 }` | Clears Arnon River in `he`/`ar` |

3. **Update `furniture`:**
   Change:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 936, "y": 86 },
     "scaleBar": { "x": 42, "y": 1178, "kmChoices": [10, 20, 25, 50, 100] },
     "legend": { "x": 668, "y": 1002, "width": 296, "height": 214 }
   }
   ```
   to:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 936, "y": 86 },
     "scaleBar": { "x": 42, "y": 1166, "kmChoices": [10, 20, 25, 50, 100] },
     "legend": { "x": 658, "y": 1006, "width": 306, "height": 220 }
   }
   ```
   *(Lifts scale bar 12 px clear of the bottom frame, gives Spanish `Monarquía Unida (David y Salomón)` comfortable right padding, and anchors Legend bottom at `y = 1226` — flush with the `y = 1228` print frame so the `united_monarchy` eastern border terminates cleanly at the frame instead of poking out as a stray stub beneath the Legend!)*

### WP-1 Done Check
```sh
npm run build:bundles -- monarchy
npm run render:svg
npm run validate
npm run check:layout -- --map monarchy
```
Must exit `0` with **0 collisions**, **0 regionOutside**, and **0 Chromium DOM errors** across all 16 default variants + `all-toggles-strict`. *(Note: verify `philistia` stays inside its polygon for `regionOutside`—if `build:bundles` warns on `philistia`, adjust `dx` from `8` toward `14`, keeping `dy: 22` and re-verifying with `check:layout`.)*

---

## 2. WP-2: Re-Export Print Assets & Mandatory Visual Verification Gate

Run:
```sh
npm run export:print -- --map monarchy
```
Open and visually inspect at high resolution:
- `dist/png/monarchy/print-color.en.png`
- `dist/png/monarchy/print-color.es.png`
- `dist/png/monarchy/print-bw.en.png`
- `dist/png/monarchy/print-bw.ar.png`
- `dist/png/monarchy/app-dark.en.png`

Verify every item:
- [ ] Mediterranean coastline from Mount Carmel to Joppa is completely free of `united_monarchy` coastal dashes (`inlandBorderOnly: true`).
- [ ] `Beth-shan` (`Scythopolis`) and `Gilgal (?)` sit completely west of the Jordan River; `Shunem` sits completely east of the Kishon River; `Ziklag (?)`, `Gezer`, `Ekron`, and `Gath` sit cleanly off the dashed border.
- [ ] `Mount Carmel` sits cleanly offshore with a crisp leader line; `Dan` clears the upper Jordan in `he`/`ar`; `Mahanaim` clears the Jabbok River.
- [ ] In `print-bw`, `united_monarchy` shows a subtle readable fill tint distinguishing inside vs. outside, and kingdom boundaries separate clearly.
- [ ] Scale bar sits comfortably above the bottom print frame, and no awkward dashed stub protrudes beneath the Legend box in print themes.

Commit changes cleanly before starting Plan 6 (`ancient-near-east.md`).
