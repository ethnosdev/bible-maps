# Visual Audit Plan 4 of 7: `twelve-tribes` (The Twelve Tribes of Israel)

**Audience:** Implementing engineering agent.  
**Prerequisite:** `docs/visual-audit/OVERALL_PLAN.md` MUST be implemented and committed first.  
**Scope:** Map-specific fixes for `maps/twelve-tribes.map.json` and `data/eras/twelve-tribes/regions.geojson`.

---

## 0. Audit Findings Summary

### Resolved Automatically by `OVERALL_PLAN.md`
- Left-edge graticule ticks (`31°N`, `32°N`, `33°N`) clipping at `x0 = -0.7 px`.
- `shechem` oversized City of Refuge bullseye (`outerR = 7.1` vs `6.1` on the other 5) — now uniform `ty.marker["2"]` matching the legend 1:1.
- `+5 px` RTL hollow-marker shift pushing `gilgal` (`גלגל (?)` / `الجلجال (؟)`) across the Jordan River into Transjordan.
- `app-dark` fusion of `tribe_dan_north` (`fills[7]`) and `tribe_naphtali` (`fills[1]`) — fixed by updated `app-dark.json` palette (`fills[7]: "#4b7b84"`, `opacity: 0.45`).
- `print-bw` faint dotted borders (`0.7 px` → `0.85 px` `#555555`) and near-white `#fcfcfc` fills (`#f2f2f2`).
- White cutout halos on `Great Sea`, `Sea of Chinnereth`, and `Salt Sea`; title cartouche bloat in `ar` (`+90 px`); bottom-heavy legend dead space (`24 px`) and vertical crowding of `refuge` + `mountain` symbols.

### Remaining Map-Specific Defects Addressed Below
1. **Critical — `tribe_issachar` overflows its western boundary onto the Kishon River** (`en`/`es`, all 4 themes).
2. **Critical — `succoth_gilead` (`dy: 13`) sits squarely on top of the Jabbok River** (all 4 themes, all 4 languages).
3. **Critical — `gilgal` crosses straight across the Jordan River** (all 4 themes, all 4 languages).
4. **Critical — `mount_nebo` (`dx: 9`) touches its own triangle corner** AND `mount_nebo` & `bethlehem` render at anachronistic Tier-1 bold importance (`imp: 1` from `exodus`/`nt-palestine`).
5. **Critical — `gath` and `bethlehem` head-on near-collision (~3 px) in English**, reading like `"Gath Bethlehem"`.
6. **Critical — `river_yarmuk` Arabic descenders (`نهر اليرموك`) sit on the Yarmuk River line**; **`dan` (`دان (لايش)`) clips across the upper Jordan River in Arabic**.
7. **Moderate — `tribe_benjamin` overlaps `jericho` marker by `1.6 px` in `app-*.ar`** (DOM audit confirmed); `tribe_dan_north` overhangs NW border; `tribe_zebulun` touches Naphtali border in `es`; `mount_tabor` crowds its triangle & `ISSACHAR`; `mount_carmel` straddles Cape Carmel coast; `jezreel` crowds `Beth-shan`; `ai` crowds `Jericho` in `ar`; `tribe_benjamin` (`fill_index: 2`) vs `tribe_judah` (`fill_index: 6`) share very close grays in `print-bw`.

---

## 1. WP-1: Optimize Tribal Fill Adjacency (`data/eras/twelve-tribes/regions.geojson`)

### Files to Edit
- `data/eras/twelve-tribes/regions.geojson`

### Exact Edits
Update two `fill_index` properties so adjacent tribes contrast crisply in BOTH color (`print-color`, `app-light`, `app-dark`) and grayscale (`print-bw`, where even indices are darker `#d0–#e0` and odd indices are lighter `#e6–#f2`):
- **`tribe_benjamin`**: change `"fill_index": 2` to `"fill_index": 1` (contrasts sharply against `tribe_judah` `6` below, `tribe_ephraim` `5` above, `tribe_dan` `7` west, and `tribe_reuben` `8` across Jordan).
- **`tribe_dan_north`**: change `"fill_index": 7` to `"fill_index": 5` (contrasts sharply against `tribe_naphtali` `1` and `tribe_manasseh_east` `4` in all 4 themes including `print-bw`!).

### WP-1 Done Check
```sh
npm run validate
```
Must exit `0`.

---

## 2. WP-2: Update `importanceOverrides`, `labelOverrides` & `furniture` in `maps/twelve-tribes.map.json`

### Files to Edit
- `maps/twelve-tribes.map.json`

### Exact Edits
1. **Add `"importanceOverrides"`** at the root of `maps/twelve-tribes.map.json` (right after `"defaultVariants"`):
   ```json
   "importanceOverrides": {
     "bethlehem": 2,
     "mount_nebo": 2
   },
   ```
   *(Steps both down from Tier 1 to Tier 2 for the Joshua/Settlement era, matching Hebron, Jericho, Gaza, Beersheba, and Mount Tabor.)*

2. **Update `labelOverrides`** (keep all unlisted overrides untouched):

| Key | Old Value | New Exact Value | Reason |
| --- | --- | --- | --- |
| `"river_yarmuk"` | `{ "anchor": "center", "dx": 42, "dy": -14, "rotation": -3 }` | `{ "anchor": "center", "dx": 42, "dy": -19, "rotation": -3 }` | Clears Arabic descenders (`نهر اليرموك`) off river |
| `"tribe_dan_north"` | `{ "anchor": "center", "dx": 0, "dy": -6 }` | `{ "anchor": "center", "dx": 4, "dy": -4 }` | Keeps `D` cleanly inside northern Dan polygon |
| `"tribe_zebulun"` | `{ "anchor": "center", "dx": 6, "dy": -12 }` | `{ "anchor": "center", "dx": 0, "dy": -12 }` | Centers Spanish `ZABULÓN` clear of Naphtali border |
| `"tribe_issachar"` | `{ "anchor": "center", "dx": -12, "dy": 0 }` | `{ "anchor": "center", "dx": 6, "dy": 2 }` | Pulls `ISSACHAR` cleanly inside polygon off Kishon River |
| `"tribe_benjamin"` | `{ "anchor": "center", "dx": 18, "dy": 14 }` | `{ "anchor": "center", "dx": 14, "dy": 18 }` | Eliminates `1.6 px` Arabic overlap with `jericho` dot & eases `N` off Jordan |
| `"mount_carmel"` | `{ "anchor": "right", "dx": -9, "dy": 4, "twoLine": true }` | `{ "anchor": "right", "dx": -15, "dy": -2, "twoLine": true, "leader": true }` | Moves cleanly offshore with crisp leader line |
| `"dan"` | `{ "anchor": "left", "dx": 8, "dy": 12 }` | `{ "anchor": "left", "dx": 10, "dy": 5 }` | Clears upper Jordan River in `ar` (`دان (لايش)`) & `he` |
| `"mount_tabor"` | `{ "anchor": "left", "dx": 9, "dy": 6, "twoLine": true }` | `{ "anchor": "left", "dx": 11, "dy": 2, "twoLine": true }` | Clears triangle corner & opens gap above `ISSACHAR` |
| `"jezreel"` | `{ "anchor": "center", "dx": 4, "dy": 15 }` | `{ "anchor": "left", "dx": 7, "dy": 12 }` | Opens space clear of `ISSACHAR`, `taanach`, and `Beth-shan` |
| `"scythopolis"` | `{ "anchor": "right", "dx": -8, "dy": 6 }` | `{ "anchor": "right", "dx": -8, "dy": 12 }` | Keeps clean separation below `jezreel` |
| `"succoth_gilead"` | `{ "anchor": "left", "dx": 8, "dy": 13 }` | `{ "anchor": "left", "dx": 8, "dy": -5 }` | Lifts completely off the Jabbok River in all 4 languages |
| `"shechem"` | `{ "anchor": "left", "dx": 10, "dy": 4 }` | `{ "anchor": "left", "dx": 12, "dy": 4 }` | Clean clearance from bullseye ring |
| `"ai"` | `{ "anchor": "left", "dx": 8, "dy": 2 }` | `{ "anchor": "left", "dx": 8, "dy": -2 }` | Opens breathing room above `jericho` in `ar`/`he` |
| `"jericho"` | `{ "anchor": "right", "dx": -8, "dy": -6 }` | `{ "anchor": "right", "dx": -8, "dy": 4 }` | Clean separation below `gilgal` & clear of `BENJAMIN` |
| `"gilgal"` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | `{ "anchor": "center", "dx": -2, "dy": -11 }` | Keeps `Gilgal (?)` on the west bank clear of Jordan River |
| `"bethlehem"` | `{ "anchor": "right", "dx": -9, "dy": 12 }` | `{ "anchor": "left", "dx": 9, "dy": 5 }` | Eliminates `Gath Bethlehem` head-on collision in `en` |
| `"heshbon"` | `{ "anchor": "left", "dx": 8, "dy": -2 }` | `{ "anchor": "left", "dx": 8, "dy": -5 }` | Opens space above `mount_nebo` |
| `"mount_nebo"` | `{ "anchor": "left", "dx": 9, "dy": 6 }` | `{ "anchor": "left", "dx": 12, "dy": 9 }` | Clears triangle corner & separates cleanly from `heshbon` |

3. **Update `furniture`:**
   Change:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 936, "y": 86 },
     "scaleBar": { "x": 42, "y": 1178, "kmChoices": [10, 20, 25, 50, 100] },
     "legend": { "x": 694, "y": 1020, "width": 270, "height": 196 }
   }
   ```
   to:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 936, "y": 86 },
     "scaleBar": { "x": 42, "y": 1168, "kmChoices": [10, 20, 25, 50, 100] },
     "legend": { "x": 684, "y": 1020, "width": 280, "height": 196 }
   }
   ```

### WP-2 Done Check
```sh
npm run build:bundles -- twelve-tribes
npm run render:svg
npm run validate
npm run check:layout -- --map twelve-tribes
```
Must exit `0` with **0 collisions**, **0 regionOutside**, and **0 Chromium DOM errors** across all 16 default variants + `all-toggles-strict`.

---

## 3. WP-3: Re-Export Print Assets & Mandatory Visual Verification Gate

Run:
```sh
npm run export:print -- --map twelve-tribes
```
Open and visually inspect at high resolution:
- `dist/png/twelve-tribes/print-color.en.png`
- `dist/png/twelve-tribes/print-color.es.png`
- `dist/png/twelve-tribes/print-color.ar.png`
- `dist/png/twelve-tribes/print-bw.en.png`
- `dist/png/twelve-tribes/print-bw.he.png`
- `dist/png/twelve-tribes/app-dark.en.png`

Verify every item:
- [ ] `ISSACHAR` sits cleanly inside Issachar, well clear of the Kishon River; `DAN` (north) and `ZABULÓN` sit cleanly inside their polygons.
- [ ] `Succoth` sits completely above the Jabbok River in all 4 languages; `Gilgal (?)` sits on the west bank of the Jordan River in all 4 languages.
- [ ] `Bethlehem` sits east of its dot, eliminating the `Gath Bethlehem` pinch, and both `Bethlehem` and `Mount Nebo` render at balanced Tier-2 weight.
- [ ] All 6 Cities of Refuge bullseye markers (including `Shechem`) are identical in radius and match the legend 1:1.
- [ ] In `app-dark` and `print-bw`, `tribe_dan_north` vs `tribe_naphtali` and `tribe_benjamin` vs `tribe_judah` separate clearly.
- [ ] In `ar`, `دان (لايش)` clears the upper Jordan River and `نهر اليرموك` clears the Yarmuk River.

Commit changes cleanly before starting Plan 5 (`monarchy.md`).
