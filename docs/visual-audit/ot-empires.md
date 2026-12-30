# Visual Audit Plan 7 of 7: `ot-empires` (Empires of the Old Testament)

**Audience:** Implementing engineering agent.  
**Prerequisite:** `docs/visual-audit/OVERALL_PLAN.md` MUST be implemented and committed first.  
**Scope:** Map-specific fixes for `maps/ot-empires.map.json` and `data/eras/ot-empires/exile-babylon.geojson`.

---

## 0. Audit Findings Summary

### Resolved Automatically by `OVERALL_PLAN.md`
- Left-edge graticule ticks (`25°N`, `30°N`, `35°N`) clipping at `x0 = -0.7 px`.
- `exile_assyria` missing arrowheads across the eastern 65% of its path (`Hamath → Nineveh → Ecbatana`) — fixed by length-scaled, marker-aware `routeArrows()`.
- `print-bw` visual hierarchy breakdown: rivers (`#5a5a5a`) no longer masquerade as the solid black Assyrian Empire border (`#111111`, `2.0 px`); empire fills boosted (`0.13–0.17` on darker neutral grays) so Persia/Assyria/Babylon and legend swatches are distinct; `exile_assyria` (`4 2.5`) separated from `empire_babylon` (`9 4`) and `exile_babylon` (`10 3 1.8 3`) with white `routeCasing`.
- `app-dark` `empire_persia` fill visibility (`0.16` → `0.20`) and `exile_assyria` hue separation from `empire_assyria.stroke`.
- RTL title cartouche centering (`he`/`ar`), Arabic scale bar Arabic-Indic digits (`٠, ٢٠٠, ٤٠٠`), Spanish `Ciudad o pueblo` consistency, and water-matched halos on `Great Sea`, `Aegean Sea`, `Caspian Sea`, `Red Sea`, `Persian Gulf`.

### Remaining Map-Specific Defects Addressed Below
1. **Critical — Severe route/border/river label collisions:**
   - `arbela` struck through horizontally by `exile_assyria` (all 4 languages).
   - `tigris_river` placed directly on top of the `empire_babylon` dashed border instead of the Tigris channel (all 4 languages).
   - `hamath` sliced directly by `exile_babylon` (all 4 languages).
   - `elam` collides with `river_karkheh` AND crowds `susa` (`0.8 px` overlap in `ar`, DOM audit confirmed).
   - `judah` sliced by `empire_assyria` border; `assyria` sliced by northern `empire_assyria` border (`en`/`es`); `tarsus` sliced by `empire_babylon` corner (`ar`/`he`).
   - `ephesus` buried in Aegean islands & `empire_persia` dotted border while Anatolian interior east of it is empty.
   - `memphis`, `thebes_egypt` (`he`/`ar`), `aegyptus`, and `ur` (`he`/`ar`) cut by empire borders / rivers.
   - `jerusalem` touches `empire_assyria` eastern border.
2. **Critical — Furniture clipping & crowding:**
   - Legend box (`width: 316`, right edge `948`) overlaps/clips `empire_assyria` and `empire_babylon` borders at the head of the Persian Gulf despite `~45–85 px` of unused horizontal space!
   - Scale bar (`x: 402, y: 710`, `500 km`) clips the bottom print frame (`y1 = 757` vs `758`) AND straddles BOTH Red Sea shorelines + `empire_persia` border!
3. **Moderate — Route braiding & hierarchy:**
   - `exile_babylon` braids closely over `exile_assyria` between Samaria and Riblah.
   - `sardis` (capital of Lydia & Persian Royal Road terminus) renders as tiny importance-3 town.
   - `lake_van` sits over Lake Van's NE shore/river.
   - Empire coastal edges double-stroke coastlines where `clipToLand: true` (solvable with `inlandBorderOnly: true`!).

---

## 1. WP-1: Separate Levant Exile Route Braiding (`data/eras/ot-empires/exile-babylon.geojson`)

### Files to Edit
- `data/eras/ot-empires/exile-babylon.geojson`

### Exact Edits
Shift the 2nd coordinate (`[35.75, 32.95]`) slightly eastward (`[36.05, 32.85]`) so `exile_judah_babylon` rises cleanly through the Damascus/Transjordan corridor instead of braiding on top of `exile_assyria` between Samaria and Riblah:
```json
        "coordinates": [
          [35.235, 31.778],
          [36.05, 32.85],
          [36.55, 34.4333],
          [37.55, 35.48],
          [38.8, 35.85],
          [40.3, 35.05],
          [41.6, 34.35],
          [42.9, 33.75],
          [44.4208, 32.5422],
          [45.2308, 32.1261]
        ]
```

### WP-1 Done Check
```sh
npm run validate
```
Must exit `0`.

---

## 2. WP-2: Update Empire Layers, `importanceOverrides`, `labelOverrides`, `labelOverridesByLang` & `furniture` in `maps/ot-empires.map.json`

### Files to Edit
- `maps/ot-empires.map.json`

### Exact Edits
1. **Enable `"inlandBorderOnly": true`** on all three empire layers (`empire_persia`, `empire_assyria`, `empire_babylon`) so empire borders cleanly frame inland frontiers without double-stroking Mediterranean, Black Sea, Aegean, Red Sea, or Persian Gulf coastlines!
2. **Add `"importanceOverrides"`** at the root of `maps/ot-empires.map.json` (right after `"defaultVariants"`):
   ```json
   "importanceOverrides": {
     "sardis": 2
   },
   ```
   *(Promotes Lydian/Persian western capital Sardis to match Ephesus and Tarsus.)*
3. **Update `labelOverrides`** (keep all unlisted overrides untouched):

| Key | Old Value | New Exact Value | Reason |
| --- | --- | --- | --- |
| `"tigris_river"` | `{ "anchor": "center", "dx": 24, "dy": -16, "rotation": 54 }` | `{ "anchor": "center", "dx": 4, "dy": 6, "rotation": 56 }` | Moves off `empire_babylon` dashed border directly onto actual Tigris channel |
| `"lake_van"` | `{ "anchor": "center", "dx": 0, "dy": -22 }` | `{ "anchor": "left", "dx": 18, "dy": 0 }` | Moves east into open land off Lake Van shoreline/river |
| `"aegyptus"` | `{ "anchor": "center", "dx": -10, "dy": 118 }` | `{ "anchor": "center", "dx": -34, "dy": 118 }` | Clears vertical `empire_persia` and `empire_assyria` borders in `en`/`es`/`he` |
| `"judah"` | `{ "anchor": "center", "dx": 22, "dy": 30 }` | `{ "anchor": "center", "dx": 2, "dy": 30 }` | Centers in Judah/Negev interior off `empire_assyria` solid border |
| `"assyria"` | `{ "anchor": "center", "dx": 22, "dy": -56 }` | `{ "anchor": "center", "dx": 2, "dy": -46 }` | Moves SW inside northern `empire_assyria` border |
| `"elam"` | `{ "anchor": "center", "dx": 4, "dy": 40 }` | `{ "anchor": "center", "dx": 22, "dy": 58 }` | Moves SE off `river_karkheh` & clears Arabic `susa` (`0.8 px` overlap) |
| `"jerusalem"` | `{ "anchor": "left", "dx": 11, "dy": 6 }` | `{ "anchor": "left", "dx": 11, "dy": 10 }` | Better clearance from Dead Sea head & `empire_assyria` border |
| `"susa"` | `{ "anchor": "left", "dx": 11, "dy": 4 }` | `{ "anchor": "left", "dx": 11, "dy": -4 }` | Lifts slightly to open generous gap above `ELAM` |
| `"ephesus"` | `{ "anchor": "right", "dx": -8, "dy": 6 }` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | Moves east into empty Anatolia off Aegean islands & Persian dotted coast |
| `"tarsus"` | `{ "anchor": "right", "dx": -8, "dy": -4 }` | `{ "anchor": "center", "dx": -6, "dy": -12 }` | Lifts clear of `empire_babylon` NW corner in `ar`/`he`/`en` |
| `"hamath"` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | `{ "anchor": "right", "dx": -8, "dy": 0 }` | Flips west of dot completely off `exile_babylon` |
| `"memphis"` | `{ "anchor": "right", "dx": -9, "dy": 4 }` | `{ "anchor": "left", "dx": 9, "dy": 4 }` | Flips east of Nile off vertical `empire_assyria` border |
| `"arbela"` | `{ "anchor": "left", "dx": 8, "dy": 4 }` | `{ "anchor": "center", "dx": 4, "dy": -10 }` | Lifts cleanly above `exile_assyria` route (no more strikethrough!) |

4. **Add sparse `"labelOverridesByLang"`** at the root of `maps/ot-empires.map.json` (right after `"labelOverrides"`):
   ```json
   "labelOverridesByLang": {
     "he": {
       "ur": { "anchor": "right", "dx": -9, "dy": 6, "twoLine": true },
       "thebes_egypt": { "anchor": "left", "dx": 9, "dy": 4, "twoLine": true }
     },
     "ar": {
       "ur": { "anchor": "right", "dx": -9, "dy": 6, "twoLine": true },
       "thebes_egypt": { "anchor": "left", "dx": 9, "dy": 4, "twoLine": true }
     }
   },
   ```
   *(Wraps long Hebrew/Arabic names `אור / כשדים`, `أور / الكلدانيين`, `נא אמון / (תבאי)`, and `نو آمون / (طيبة)` so they stay crisp inside their empire borders without slicing across the Euphrates or Assyrian border!)*

5. **Update `furniture`:**
   Change:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 1188, "y": 86 },
     "scaleBar": { "x": 402, "y": 710, "kmChoices": [100, 200, 300, 400, 500] },
     "legend": { "x": 632, "y": 534, "width": 316, "height": 214 }
   }
   ```
   to:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 1188, "y": 86 },
     "scaleBar": { "x": 422, "y": 694, "kmChoices": [100, 200, 300, 400] },
     "legend": { "x": 648, "y": 536, "width": 274, "height": 220 }
   }
   ```
   *(Trims Legend from `316` to `274` — right edge pulls back from `948` to `922`, completely freeing the Assyrian/Babylonian borders at the Persian Gulf head! Shifts and shortens the Scale Bar (`400 km` / `250 mi`) onto open Arabian interior starting at `x = 422, y = 694`, lifting `16 px` clear of the bottom neatline and moving completely off the western Red Sea shore!)*

### WP-2 Done Check
```sh
npm run build:bundles -- ot-empires
npm run render:svg
npm run validate
npm run check:layout -- --map ot-empires
```
Must exit `0` with **0 collisions** and **0 Chromium DOM errors** across all 16 default variants + `all-toggles-strict` (`return_exiles` ON).

---

## 3. WP-3: Re-Export Print Assets & Mandatory Visual Verification Gate

Run:
```sh
npm run export:print -- --map ot-empires
```
Open and visually inspect at high resolution:
- `dist/png/ot-empires/print-color.en.png`
- `dist/png/ot-empires/print-color.es.png`
- `dist/png/ot-empires/print-bw.en.png`
- `dist/png/ot-empires/print-bw.ar.png`
- `dist/png/ot-empires/print-color.he.png`
- `dist/png/ot-empires/app-dark.en.png`

Verify every item:
- [ ] `Arbela`, `Tigris River`, `Hamath`, `Ephesus`, `Susa`, `ELAM`, `JUDAH`, `ASSYRIA`, `Tarsus`, `Lake Van`, `Memphis`, and `EGYPT` all sit cleanly clear of routes, rivers, and empire borders.
- [ ] `exile_assyria` displays clear directional arrowheads all the way across Mesopotamia and Media (`Haran → Nineveh → Arbela → Ecbatana`), and `exile_babylon` separates cleanly from `exile_assyria` in the Levant.
- [ ] In `he` and `ar`, wrapped `Ur` and `Thebes` stay clean inside their empire boundaries without slicing across borders/rivers.
- [ ] In `print-bw`, rivers (`#5a5a5a`) separate effortlessly from solid black `empire_assyria`, all 3 empire fills & legend swatches are distinguishable, and white-cased exile routes pop cleanly over borders and rivers.
- [ ] Legend box (`x: 648..922`) no longer clips the Persian Gulf border knot, and Scale Bar (`0 200 400 km` / `0 125 250 mi`) sits cleanly above the bottom print frame.
- [ ] `Sardis` renders at Tier-2 weight alongside `Ephesus` and `Tarsus`.

Commit changes cleanly. Next, run the final cross-map regression suite in `docs/visual-audit/README.md` and proceed to `docs/visual-audit/WEB_DEMO_PLAN.md`.
