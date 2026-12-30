# Visual Audit Plan 3 of 7: `exodus` (The Exodus and Wilderness Wanderings)

**Audience:** Implementing engineering agent.  
**Prerequisite:** `docs/visual-audit/OVERALL_PLAN.md` MUST be implemented and committed first.  
**Scope:** Map-specific fixes for `maps/exodus.map.json`, `data/eras/exodus/regions.geojson`, and `data/eras/exodus/routes.geojson`.

---

## 0. Audit Findings Summary

### Resolved Automatically by `OVERALL_PLAN.md`
- Left-edge graticule ticks (`28°N`, `30°N`, `32°N`) clipping at `x0 = -0.7 px`.
- `route_exodus_south` chevron buried on `rephidim` hollow diamond, plus missing chevrons on `ezion_geber → kadesh_barnea` and `mount_sinai_jabal_al_lawz → ezion_geber` — fixed by marker-aware, length-scaled `routeArrows()`.
- Broken Hebrew scale bar bidi (`150 ק"מ` vs `50 מייל` inverted) and Arabic Western digits — fixed by separate trailing unit label and `formatNum()`.
- `print-bw` route ambiguity (`exodus_canaan` now solid `""` vs dashed `exodus_south`, dotted `exodus_north`, dash-dot `exodus_midian`, with white route casing and wider legend swatches) and washed-out `#fcfcfc` region fills.
- Harsh white sticker halos on `Mediterranean Sea`, `Red Sea`, `Gulf of Suez`, `Gulf of Aqaba`, `Dead Sea`, plus title cartouche bloat in `es` (`+88 px`) and `ar` (`+94 px`).

### Remaining Map-Specific Defects Addressed Below
1. **Critical — `canaan` overlaps `jordan_river` by `3.5 px`** in `en`/`es` across all 4 themes (DOM audit confirmed).
2. **Critical — Scale bar `150 km` collides with the Gulf of Suez shoreline AND bottom `50 mi` touches/clips the print frame (`y1 = 877` vs `878`)**.
3. **Critical — Route label collisions:** `mount_nebo`, `mount_hor`, and `kir_hareseth` are sliced directly by `route_exodus_canaan`; `on_heliopolis` crosses the Nile/Rosetta bifurcation.
4. **Critical — Coincident route overlap:** `route_exodus_midian` draws directly on top of `route_exodus_south` between `ramses` and `succoth`, creating an unreadable striped smudge in `print-bw`.
5. **Moderate — Geometric sliver gaps in `data/eras/exodus/regions.geojson`:** `ammon`/`moab` eastern vertex mismatch (`31.78` vs `31.72` at `36.68°E`) leaves a visible wedge; `canaan`/`moab` hairline gap (`31.05` vs `31.02` at `35.42°E`). Also `noInnerBorders: true` leaves adjacent regions borderless in `print-bw`.
6. **Moderate — Label near-misses & crossings:** `goshen` crosses Rosetta branch; `dibon`, `elim`, `ezion_geber`, and `succoth` graze routes; `mount_sinai_jebel_musa` touches Gulf of Suez coast; `gaza` breaks Mediterranean shoreline; `heshbon` crowds `mount_nebo`.

---

## 1. WP-1: Fix Region Sliver Gaps & Route Overlaps (`data/eras/exodus/`)

### Files to Edit
- `data/eras/exodus/regions.geojson`
- `data/eras/exodus/routes.geojson`

### Exact Edits
1. **`data/eras/exodus/regions.geojson`:**
   - Close the `ammon`/`moab` sliver by updating `moab`'s vertex `[36.68, 31.72]` to `[36.68, 31.78]` (matching `ammon` exactly).
   - Close the `canaan`/`moab`/`edom` triple-point hairline by updating `canaan`'s vertex `[35.42, 31.05]` to `[35.42, 31.02]` (matching `moab` and `edom` exactly).
   - Add 2 gentle intermediate curve points along the stark straight eastern faces of `ammon` (`[36.84, 32.08]`), `moab` (`[36.84, 31.26]`), and `edom` (`[36.75, 30.28]`) so Transjordan borders look cartographically organic rather than angular octagons.
2. **`data/eras/exodus/routes.geojson`:**
   - **Separate `route_exodus_midian` from `route_exodus_south` on `ramses → succoth`** by nudging `route_exodus_midian`'s 2nd vertex slightly southwest (`[32.11, 30.49]` instead of `[32.16, 30.55]` — outside the `0.008°` snap radius of `succoth`, keeping both routes crisp and parallel from Ramses without overprinting!):
     ```json
     "coordinates": [
       [31.833, 30.799],
       [32.11, 30.49],
       [32.56, 30.28],
       [33.15, 29.98],
       [33.85, 29.6],
       [34.38, 29.22],
       [34.65, 29.02],
       [34.86, 28.98],
       [35.06, 28.86],
       [35.305, 28.654],
       [35.15, 29.02],
       [35.04, 29.36],
       [34.98, 29.58]
     ]
     ```
   - **Curve `route_exodus_canaan` slightly east between `dibon` and `heshbon`** so the vertical segment no longer slices through `Mount Nebo`:
     Change the tail of `route_exodus_canaan` from:
     ```json
     [35.783, 31.501],
     [35.809, 31.801],
     [35.725, 31.768],
     [35.58, 31.83]
     ```
     to:
     ```json
     [35.783, 31.501],
     [35.94, 31.65],
     [35.809, 31.801],
     [35.725, 31.768],
     [35.58, 31.83]
     ```

### WP-1 Done Check
```sh
npm run validate
```
Must exit `0`.

---

## 2. WP-2: Update `regions` Layer, `labelOverrides` & `furniture` in `maps/exodus.map.json`

### Files to Edit
- `maps/exodus.map.json`

### Exact Edits
1. **Enable subtle `print-bw` region borders:** On the `"regions"` layer (~line 58), remove `"noInnerBorders": true` (so `print-bw` renders crisp dotted inner boundaries between `ammon`, `moab`, `edom`, `midian`, and `canaan` — while `print-color`, `app-light`, and `app-dark` remain borderless since their `theme.regions.stroke` is `null`!).
   - Also check `legend.height`: in `print-bw`, adding `legend_region_border` makes 11 legend rows (`40 + 11 * 20 = 260 px`). Increase `furniture.legend.y` from `634` to `606` and `height` from `232` to `260` (bottom stays at `866`, top lifts cleanly into open western Egyptian desert with zero collisions!).
2. **Update `labelOverrides`** (keep all unlisted overrides untouched):

| Key | Old Value | New Exact Value | Reason |
| --- | --- | --- | --- |
| `"goshen"` | `{ "anchor": "center", "dx": 0, "dy": 0 }` | `{ "anchor": "center", "dx": 14, "dy": 0 }` | Clears Rosetta branch & centers in eastern Delta |
| `"canaan"` | `{ "anchor": "center", "dx": -4, "dy": 6 }` | `{ "anchor": "center", "dx": -24, "dy": 6 }` | Eliminates `3.5 px` overlap with `jordan_river` |
| `"succoth"` | `{ "anchor": "center", "dx": -4, "dy": 16 }` | `{ "anchor": "center", "dx": 0, "dy": 20 }` | Clears route & `pithom` in all 4 languages |
| `"on_heliopolis"` | `{ "anchor": "right", "dx": -8, "dy": 3 }` | `{ "anchor": "left", "dx": 8, "dy": 3 }` | Moves east into open desert clear of Nile/Rosetta bifurcation |
| `"elim"` | `{ "anchor": "left", "dx": 8, "dy": 8 }` | `{ "anchor": "left", "dx": 8, "dy": 2 }` | Clears `route_exodus_south` |
| `"mount_sinai_jebel_musa"` | `{ "anchor": "center", "dx": -6, "dy": 28, "twoLine": true }` | `{ "anchor": "center", "dx": 10, "dy": 28, "twoLine": true }` | Pulls `(` cleanly inside Sinai off Gulf of Suez shore |
| `"ezion_geber"` | `{ "anchor": "right", "dx": -8, "dy": -6 }` | `{ "anchor": "right", "dx": -9, "dy": 10 }` | Clears NW leg of `route_exodus_south` |
| `"mount_hor"` | `{ "anchor": "right", "dx": -8, "dy": 4 }` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | Moves east into Edom clear of `route_exodus_canaan` |
| `"gaza"` | `{ "anchor": "right", "dx": -8, "dy": 3 }` | `{ "anchor": "right", "dx": -9, "dy": -4 }` | Moves cleanly NW off coastline |
| `"kir_hareseth"` | `{ "anchor": "left", "dx": 7, "dy": 8 }` | `{ "anchor": "center", "dx": 8, "dy": 16 }` | Clears `route_exodus_canaan`, chevron, `dead_sea`, and `arad` |
| `"dibon"` | `{ "anchor": "left", "dx": 7, "dy": -4 }` | `{ "anchor": "center", "dx": 2, "dy": -10 }` | Clears route elbow & `Arnon R.` |
| `"heshbon"` | `{ "anchor": "left", "dx": 8, "dy": -4 }` | `{ "anchor": "left", "dx": 8, "dy": -6 }` | Opens space above `mount_nebo` |
| `"mount_nebo"` | `{ "anchor": "left", "dx": 10, "dy": 14 }` | `{ "anchor": "left", "dx": 11, "dy": 12 }` | Clears curved `dibon → heshbon` route & `jerusalem` |

3. **Update `furniture`:**
   Change:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 1038, "y": 86 },
     "scaleBar": { "x": 342, "y": 830, "kmChoices": [50, 100, 150, 200] },
     "legend": { "x": 36, "y": 634, "width": 286, "height": 232 }
   }
   ```
   to:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 1038, "y": 86 },
     "scaleBar": { "x": 342, "y": 816, "kmChoices": [50, 100] },
     "legend": { "x": 36, "y": 606, "width": 286, "height": 260 }
   }
   ```
   *(Capping `kmChoices` at `100` shortens the km bar by ~69 px so `100 km` clears the Gulf of Suez coastline completely, AND raising `scaleBar.y` from `830` to `816` gives 16+ px bottom neatline clearance!)*

### WP-2 Done Check
```sh
npm run build:bundles -- exodus
npm run render:svg
npm run validate
npm run check:layout -- --map exodus
```
Must exit `0` with **0 collisions**, **0 regionOverlaps**, **0 regionOutside**, and **0 Chromium DOM errors** across all 16 default variants + `all-toggles-strict`.

---

## 3. WP-3: Re-Export Print Assets & Mandatory Visual Verification Gate

Run:
```sh
npm run export:print -- --map exodus
```
Open and visually inspect at high resolution:
- `dist/png/exodus/print-color.en.png`
- `dist/png/exodus/print-color.es.png`
- `dist/png/exodus/print-bw.en.png`
- `dist/png/exodus/print-bw.he.png`
- `dist/png/exodus/print-color.ar.png`
- `dist/png/exodus/app-dark.en.png`

Verify every item:
- [ ] `CANAAN` / `CANAÁN` sits completely clear of `Jordan River` / `Río Jordán`.
- [ ] `Mount Nebo`, `Mount Hor (?)`, `Kir-hareseth`, `Dibon`, `On (Heliopolis)`, `Goshen`, `Elim (?)`, and `Ezion-geber` have zero route/river strikethrough.
- [ ] `route_exodus_south` and `route_exodus_midian` separate cleanly from Ramses through Succoth without overprinting; `Rephidim` diamond has no chevron stamped on it; northward legs (`ezion_geber → kadesh_barnea` and `jabal_al_lawz → ezion_geber`) carry clear directional chevrons.
- [ ] In `print-bw`, `exodus_canaan` (solid) is unmistakably distinct from `exodus_south` (dashed), `exodus_north` (dotted), and `exodus_midian` (dash-dot), and dotted region borders cleanly separate `Ammon`, `Moab`, `Edom`, and `Midian` with zero sliver gap between Ammon and Moab.
- [ ] Scale bar (`0 50 100 km` / `0 25 50 mi`) clears BOTH the Gulf of Suez shoreline AND the bottom print neatline, and Hebrew `100 ק"מ` / `50 מייל` render in identical consistent order.

Commit changes cleanly before starting Plan 4 (`twelve-tribes.md`).
