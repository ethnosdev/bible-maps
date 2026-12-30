# Visual Audit Plan 2 of 7: `pauls-journeys` (Paul's Missionary Journeys)

**Audience:** Implementing engineering agent.  
**Prerequisite:** `docs/visual-audit/OVERALL_PLAN.md` MUST be implemented and committed first.  
**Scope:** Map-specific fixes for `maps/pauls-journeys.map.json`, `data/eras/pauls-journeys/provinces.geojson`, and `data/eras/pauls-journeys/journey-{1,2,3}.geojson`.

---

## 0. Audit Findings Summary

### Resolved Automatically by `OVERALL_PLAN.md`
- Left-edge graticule ticks (`30°N`, `35°N`, `40°N`) clipping at `x0 = -0.7 px`.
- Route chevrons buried under city markers (`jerusalem` 0 px, `pisidian_antioch` 2 px, `berea` 4 px, `malta` 8 px) and missing arrows on long legs (Malta→Rome, Berea→Corinth, Jerusalem→Antioch) — fixed by length-scaled, marker-aware `routeArrows()`.
- `print-bw` visual breakdown: rivers (`#5a5a5a`) no longer look like 1st Journey; routes gain white casing; softened waterline removes muddy dark cloud around Aegean islands; widened legend swatches + offset chevron separate `journey_2` (`8 4`) from `voyage_rome` (`10 3 1.8 3`).
- Arabic defects in `i18n/ar.json`: `cyrenaica` fixed from `القيروان` (Kairouan) to `برقة`, `jerusalem` mapped to `أورشليم` for `pauls-journeys`, and scale bar uses Arabic-Indic numerals (`٠, ٢٠٠, ٤٠٠`).
- Sea labels (`Mediterranean Sea`, `Aegean Sea`, `Ionian Sea`, `Adriatic Sea`, `Black Sea`) get water-matched halos; region labels get soft halos.
- `legend_site_landmark` added to `i18n/*.json` so Malta, Samothrace, and Fair Havens aren't called "Fortress or site".

### Remaining Map-Specific Defects Addressed Below
1. **Critical — Region labels sitting directly on top of lakes:** `galatia` sits on `lake_tuz`; `judea` sits on `lake_dead_sea` (all 4 themes, all 4 languages).
2. **Critical — Scale bar clipping bottom print frame (`y1 = 777` vs `778`) AND straddling the Cyrenaica coastline** (all 4 themes, all 4 languages).
3. **Critical — 10+ place/region labels sliced directly by route lines:** `smyrna`, `ephesus`, `miletus`, `rhodes`, `pisidian_antioch`, `tarsus`, `samothrace`, `paphos`, `tyre`, `athens`, `achaia`, plus `lystra`, `derbe`, `salamis`, `alexandria`, `berea`.
4. **Moderate — Route geometry overlaps & awkward overland cuts:**
   - `paul_1_return` is occluded under `paul_2_out` between Derbe–Lystra–Iconium–Pisidian Antioch.
   - `paul_2_out` cuts across water of the Gulf of Alexandretta (Antioch→Tarsus) instead of going overland around the bay, and cuts overland across Euboea island with a sharp hook behind `Athens`.
   - `paul_3_return` cuts overland across Lesbos and Karaburun peninsula right through `Smyrna` and `Ephesus` instead of staying offshore in the Aegean (Acts 20:13–15).
5. **Moderate — Province fill collision & region crossings:** `asia_province` (`fill_index: 6`) and `lycia_pamphylia` (`fill_index: 0`) have nearly identical peach fills; `aegyptus` straddles the Mediterranean coast; `bithynia_pontus`, `cappadocia`, and `thracia` cross rivers; `adriatic_sea` touches Italy's Gargano coast in `es`/`he`/`ar`.

---

## 1. WP-1: Refine Route & Province GeoJSON (`data/eras/pauls-journeys/`)

### Files to Edit
- `data/eras/pauls-journeys/provinces.geojson`
- `data/eras/pauls-journeys/journey-1.geojson`
- `data/eras/pauls-journeys/journey-2.geojson`
- `data/eras/pauls-journeys/journey-3.geojson`

### Exact Edits
1. **`data/eras/pauls-journeys/provinces.geojson`:**
   - Find `"id": "lycia_pamphylia"` and change `"fill_index": 0` to `"fill_index": 9` (contrasts cleanly against neighboring `asia_province` `6`, `galatia` `8`, and `cilicia` `1`).
2. **`data/eras/pauls-journeys/journey-1.geojson` (`paul_1_return`):**
   - Offset the return arc slightly south of `paul_2_out` between Derbe, Lystra, Iconium, and Pisidian Antioch so the red return leg remains visible rather than occluded under the blue 2nd Journey:
     ```json
     "coordinates": [
       [33.4283, 37.3506],
       [32.95, 37.24],
       [32.4533, 37.5758],
       [31.88, 37.76],
       [31.1894, 38.3036],
       [30.72, 37.58],
       [30.8533, 36.9608],
       [30.72, 36.75],
       [31.65, 36.12],
       [33.45, 35.92],
       [35.05, 35.92],
       [36.1604, 36.2021]
     ]
     ```
3. **`data/eras/pauls-journeys/journey-2.geojson` (`paul_2_out`):**
   - Route overland around the eastern/northern shore of the Gulf of Alexandretta (`[36.22, 36.68]`, `[36.15, 36.98]`, `[35.58, 37.05]`) and approach Athens cleanly from the south/Saronic Gulf instead of cutting across Euboea behind `Athens`:
     ```json
     "coordinates": [
       [36.1604, 36.2021],
       [36.22, 36.68],
       [36.15, 36.98],
       [35.58, 37.05],
       [34.8956, 36.9165],
       [34.65, 37.28],
       [33.4283, 37.3506],
       [32.4533, 37.5758],
       [32.4846, 37.8714],
       [31.1894, 38.3036],
       [29.85, 39.02],
       [28.1, 39.55],
       [26.1614, 39.7544],
       [25.57, 40.46],
       [24.48, 40.9],
       [24.2842, 41.0131],
       [23.58, 40.76],
       [22.9444, 40.6401],
       [22.2024, 40.5244],
       [22.65, 39.85],
       [24.35, 39.05],
       [24.65, 38.15],
       [24.22, 37.62],
       [23.7275, 37.9838],
       [22.8806, 37.9061]
     ]
     ```
4. **`data/eras/pauls-journeys/journey-3.geojson` (`paul_3_return`):**
   - Keep the Aegean voyage offshore west of Lesbos, Chios, and Samos (`[26.5547, 39.11]` → `[26.12, 38.42]` → `[26.52, 37.75]` → `[27.2783, 37.5308]`), matching Acts 20:13–15 AND clearing the `Smyrna` and `Ephesus` labels cleanly!
     ```json
     "coordinates": [
       [22.8806, 37.9061],
       [22.38, 38.62],
       [22.05, 39.55],
       [22.2024, 40.5244],
       [22.9444, 40.6401],
       [24.2842, 41.0131],
       [25.15, 40.38],
       [26.1614, 39.7544],
       [26.5547, 39.11],
       [26.12, 38.42],
       [26.52, 37.75],
       [27.2783, 37.5308],
       [27.45, 36.8],
       [28.14, 36.36],
       [29.3142, 36.2606],
       [31.3, 34.72],
       [33.45, 33.85],
       [35.201, 33.27],
       [34.8923, 32.5011],
       [35.2342, 31.7767]
     ]
     ```

### WP-1 Done Check
```sh
npm run validate
```
Must exit `0`.

---

## 2. WP-2: Update `legendItems`, `labelOverrides` & `furniture` in `maps/pauls-journeys.map.json`

### Files to Edit
- `maps/pauls-journeys.map.json`

### Exact Edits
1. **Update `legendItems`:** Change `{ "key": "legend_site", "symbol": "site" }` to `{ "key": "legend_site_landmark", "symbol": "site" }` (removes "Fortress" wording for Malta, Samothrace, and Fair Havens).
2. **Update `labelOverrides`** (keep all unlisted overrides untouched):

| Key | Old Value | New Exact Value | Reason |
| --- | --- | --- | --- |
| `"adriatic_sea"` | `{ "anchor": "center", "dx": 4, "dy": 4, "rotation": 38 }` | `{ "anchor": "center", "dx": 12, "dy": -6, "rotation": 38 }` | Clears Italy's Gargano coast in `es`/`he`/`ar` |
| `"thracia"` | `{ "anchor": "center", "dx": 0, "dy": -8 }` | `{ "anchor": "center", "dx": 0, "dy": -18 }` | Clears `river_maritsa` |
| `"achaia"` | `{ "anchor": "center", "dx": -12, "dy": 6 }` | `{ "anchor": "center", "dx": -26, "dy": 18 }` | Clears both `journey_3` arcs |
| `"bithynia_pontus"` | `{ "anchor": "center", "dx": -2, "dy": 2 }` | `{ "anchor": "center", "dx": 24, "dy": 2 }` | Clears `river_sakarya` |
| `"galatia"` | `{ "anchor": "center", "dx": 8, "dy": 6 }` | `{ "anchor": "center", "dx": -34, "dy": -16 }` | Moves completely off `lake_tuz` |
| `"cappadocia"` | `{ "anchor": "center", "dx": 10, "dy": 0 }` | `{ "anchor": "center", "dx": 24, "dy": 14 }` | Clears `river_kiz_lirmak` |
| `"judea"` | `{ "anchor": "center", "dx": 26, "dy": 30 }` | `{ "anchor": "center", "dx": 12, "dy": 50 }` | Moves completely off `lake_dead_sea` |
| `"aegyptus"` | `{ "anchor": "center", "dx": -40, "dy": -32 }` | `{ "anchor": "center", "dx": -40, "dy": -8 }` | Moves fully inland off Mediterranean coast |
| `"berea"` | `{ "anchor": "right", "dx": -7, "dy": 6 }` | `{ "anchor": "right", "dx": -8, "dy": -4 }` | Clears `river_haliacmon` |
| `"athens"` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | `{ "anchor": "center", "dx": 4, "dy": 19 }` | Clears `paul_2_out` hook and marker dot |
| `"miletus"` | `{ "anchor": "right", "dx": -8, "dy": 7 }` | `{ "anchor": "left", "dx": 7, "dy": 8 }` | Moves inland east, clearing `paul_2_return` |
| `"rhodes"` | `{ "anchor": "right", "dx": -8, "dy": 6 }` | `{ "anchor": "center", "dx": 0, "dy": 16 }` | Clears `paul_2_return` |
| `"pisidian_antioch"` | `{ "anchor": "right", "dx": -8, "dy": -2, "twoLine": true }` | `{ "anchor": "center", "dx": -10, "dy": -16, "twoLine": true }` | Moves into open Anatolia north of routes |
| `"lystra"` | `{ "anchor": "right", "dx": -7, "dy": 6 }` | `{ "anchor": "center", "dx": -6, "dy": 17 }` | Escapes red/blue route triangle cleanly |
| `"derbe"` | `{ "anchor": "left", "dx": 7, "dy": -6 }` | `{ "anchor": "left", "dx": 6, "dy": 11 }` | Clears `paul_3_out` |
| `"tarsus"` | `{ "anchor": "left", "dx": 8, "dy": -4 }` | `{ "anchor": "center", "dx": 10, "dy": 19 }` | Moves south of dot clear of `paul_2_out` / `paul_3_out` |
| `"salamis"` | `{ "anchor": "left", "dx": 7, "dy": 3 }` | `{ "anchor": "right", "dx": -7, "dy": -6 }` | Clears `voyage_rome` (including Spanish `Salamina`) |
| `"paphos"` | `{ "anchor": "right", "dx": -7, "dy": 4 }` | `{ "anchor": "right", "dx": -7, "dy": -6 }` | Clears `paul_3_return` |
| `"tyre"` | `{ "anchor": "right", "dx": -7, "dy": 6 }` | `{ "anchor": "left", "dx": 7, "dy": 6 }` | Moves inland clear of `paul_2_return` / `paul_3_return` |
| `"alexandria"` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | `{ "anchor": "right", "dx": -8, "dy": 4 }` | Clears `river_rosetta_branch` |
| `"samothrace"` | `{ "anchor": "left", "dx": 6, "dy": 4 }` | `{ "anchor": "right", "dx": -6, "dy": 2 }` | Clears `paul_3_out` |

*(Note: `smyrna` stays `{ "anchor": "right", "dx": -8, "dy": 4 }` because WP-1 moved `paul_3_return` west offshore into the Aegean, clearing both `Smyrna` and `Ephesus` without crowding `Sardis`!)*

3. **Update `furniture`:**
   Change:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 1188, "y": 86 },
     "scaleBar": { "x": 332, "y": 730, "kmChoices": [100, 200, 300, 400, 500] },
     "legend": { "x": 36, "y": 554, "width": 270, "height": 214 }
   }
   ```
   to:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 1188, "y": 86 },
     "scaleBar": { "x": 455, "y": 714, "kmChoices": [100, 200, 300, 400, 500] },
     "legend": { "x": 36, "y": 554, "width": 256, "height": 214 }
   }
   ```
   *(Lifts scale bar 16 px clear of the bottom neatline AND shifts it east off the Cyrenaica coastline into uniform Mediterranean/open interior, while trimming excess Legend width.)*

### WP-2 Done Check
```sh
npm run build:bundles -- pauls-journeys
npm run render:svg
npm run validate
npm run check:layout -- --map pauls-journeys
```
Must exit `0` with **0 collisions**, **0 regionOutside warnings**, and **0 Chromium DOM errors** across all 16 variants + `all-toggles-strict`. *(If `build:bundles` reports `regionOutside` for any shifted region label like `judea` or `achaia`, nudge that label 4–6 px toward the polygon center and re-verify with `npm run check:layout -- --map pauls-journeys`.)*

---

## 3. WP-3: Re-Export Print Assets & Mandatory Visual Verification Gate

Run:
```sh
npm run export:print -- --map pauls-journeys
```
Open and visually inspect at high resolution:
- `dist/png/pauls-journeys/print-color.en.png`
- `dist/png/pauls-journeys/print-color.es.png`
- `dist/png/pauls-journeys/print-color.ar.png`
- `dist/png/pauls-journeys/print-bw.en.png`
- `dist/png/pauls-journeys/print-bw.he.png`
- `dist/png/pauls-journeys/app-dark.en.png`

Verify every item:
- [ ] `GALATIA` is completely clear of `Lake Tuz`; `JUDEA` is completely clear of the `Dead Sea`; `EGYPT` is fully inland.
- [ ] `paul_3_return` stays offshore west of Lesbos/Smyrna/Ephesus; `Smyrna`, `Ephesus`, `Miletus`, `Rhodes`, `Pisidian Antioch`, `Tarsus`, `Athens`, `Tyre`, `Samothrace`, `Paphos`, `Lystra`, `Derbe`, `Salamis`, and `Alexandria` are all clean of route/river strikethrough.
- [ ] Directional chevrons appear clearly along **Malta → Rome**, **Berea ↔ Corinth**, and **Jerusalem → Antioch**, with zero chevrons buried under city dots.
- [ ] In `print-bw`, all 4 journeys are unmistakably distinct in both the map and the legend swatches, rivers recede cleanly as medium gray, and Aegean islands are crisp without muddy dark smudges.
- [ ] In `ar`, Cyrenaica reads `برقة`, Jerusalem reads `أورشليم`, and scale bar uses Arabic-Indic numerals (`٠, ٢٠٠, ٤٠٠`).
- [ ] Scale bar sits comfortably above the bottom print frame with clean clearance.

Commit changes cleanly before starting Plan 3 (`exodus.md`).
