# Visual Audit Plan 6 of 7: `ancient-near-east` (World of the Patriarchs)

**Audience:** Implementing engineering agent.  
**Prerequisite:** `docs/visual-audit/OVERALL_PLAN.md` MUST be implemented and committed first.  
**Scope:** Map-specific fixes for `maps/ancient-near-east.map.json` only.

---

## 0. Audit Findings Summary

### Resolved Automatically by `OVERALL_PLAN.md`
- Left-edge graticule ticks (`30°N`, `35°N`) clipping at `x0 = -0.7 px`.
- Route directional chevrons colliding directly with city markers (`zoan` 1.9 px, `babylon` 2.8 px, `aleppo` 6.2 px, `qadesh_orontes` pinch) — fixed automatically by `18 px` marker-clearance nudging in `routeArrows()`.
- `print-bw` braiding between Abraham's Migration route and the solid black Euphrates / Jordan / coastline — fixed by medium-gray rivers (`#5a5a5a`), white `routeCasing`, and richer `print-bw` region grayscale fills (`aegyptus`, `hatti`, `elam` no longer near-white).
- Severe Title Cartouche bloat in `he` (`+118 px`, 50% empty box!) and `ar` (`+99 px`), plus Arabic Western numerals on the scale bar.
- White sticker halos on `Great Sea`, `Red Sea`, `Persian Gulf`, and halo-less `region_labels`.

### Remaining Map-Specific Defects Addressed Below
1. **Critical — `eridu` marker (`948.2, 585.3`) bisected/hidden behind the top-right corner of the Legend box (`x: 668..954, y: 586..764`)**, with its label glued `2.2 px` outside the Legend right edge (all 4 themes, all 4 languages).
2. **Critical — Scale bar clipping the bottom print frame (`y1 = 777` vs `778`)** and right label (`400 ק"מ` / `400 km`) crowding the Legend's left border (all 4 themes, all 4 languages).
3. **Critical — `ur` long RTL strings (`אור כשדים` / `أور الكلدانيين`) slashing across BOTH the Euphrates and Tigris/Shatt al-Arab confluence** in `he` and `ar` across all 4 themes.
4. **Critical — `beersheba` (`dy: 12`) colliding with Abraham's Migration route & arrowhead** in `en`/`es` and detaching from its dot.
5. **Moderate — Label river/route/coastline crossings & mis-association:**
   - `paddan_aram` (`en`/`es`) crosses `abraham_ur_haran`.
   - `babylonia` (`en`/`es`) crosses the Tigris River.
   - `cyprus` overlaps the southern coastline of Cyprus.
   - `uruk` (`Uruk (Erech)`) sits lengthwise on top of the Euphrates River.
   - `hebron` (`dy: -9`) visually aligns with `jerusalem`'s dot instead of Hebron's dot; `gaza` grazes the Gaza→Zoan route.
   - `nineveh` crosses the Tigris River; `lake_van` overlaps Lake Van's NE shore; `red_sea` (`52°`) pokes onto Gulf of Suez shores (especially `ar` `البحر الأحمر`); `aegyptus` (`EGIPTO`) grazes the Nile; `zoan` (`صوعن`) grazes the route below in `ar`.

---

## 1. WP-1: Update `labelOverrides`, `labelOverridesByLang` & `furniture` in `maps/ancient-near-east.map.json`

### Files to Edit
- `maps/ancient-near-east.map.json`

### Exact Edits
1. **Update `labelOverrides`** (keep all unlisted overrides untouched):

| Key | Old Value | New Exact Value | Reason |
| --- | --- | --- | --- |
| `"red_sea"` | `{ "anchor": "center", "dx": -28, "dy": -46, "rotation": 52 }` | `{ "anchor": "center", "dx": -18, "dy": -36, "rotation": 62 }` | Matches Gulf of Suez axis (`62°`) & shifts into wider mouth |
| `"lake_van"` | `{ "anchor": "center", "dx": 0, "dy": -24 }` | `{ "anchor": "center", "dx": 0, "dy": -32 }` | Clears Lake Van NE shoreline cleanly |
| `"aegyptus"` | `{ "anchor": "center", "dx": 26, "dy": 82 }` | `{ "anchor": "center", "dx": 15, "dy": 82 }` | Clears Nile River for Spanish `EGIPTO` |
| `"cyprus"` | `{ "anchor": "center", "dx": 6, "dy": 28 }` | `{ "anchor": "center", "dx": 6, "dy": 38 }` | Drops cleanly into open water south of Cyprus coast |
| `"paddan_aram"` | `{ "anchor": "center", "dx": 92, "dy": -28 }` | `{ "anchor": "center", "dx": 108, "dy": -28 }` | Clears `abraham_ur_haran` route |
| `"assyria"` | `{ "anchor": "center", "dx": 44, "dy": -18 }` | `{ "anchor": "center", "dx": 58, "dy": -18 }` | Opens room east of repositioned `nineveh` |
| `"babylonia"` | `{ "anchor": "center", "dx": 34, "dy": -52 }` | `{ "anchor": "center", "dx": 54, "dy": -62 }` | Moves clear of Tigris River strikethrough in `en`/`es` |
| `"zoan"` | `{ "anchor": "left", "dx": 6, "dy": -6 }` | `{ "anchor": "left", "dx": 6, "dy": -10 }` | Clears Arabic descenders (`صوعن`) off route |
| `"beersheba"` | `{ "anchor": "right", "dx": -8, "dy": 12 }` | `{ "anchor": "center", "dx": 4, "dy": 16 }` | Moves into open Negev clear of route & arrowhead |
| `"gaza"` | `{ "anchor": "right", "dx": -10, "dy": 6 }` | `{ "anchor": "right", "dx": -10, "dy": 8 }` | Clean separation below `hebron` |
| `"hebron"` | `{ "anchor": "right", "dx": -8, "dy": -9 }` | `{ "anchor": "right", "dx": -8, "dy": -6, "leader": true }` | Hairline leader clarifies dot ownership vs `jerusalem` & clears `gaza` |
| `"nineveh"` | `{ "anchor": "right", "dx": -9, "dy": -4 }` | `{ "anchor": "center", "dx": 0, "dy": -12 }` | Lifts cleanly above dot off Tigris River |
| `"uruk"` | `{ "anchor": "right", "dx": -8, "dy": 4 }` | `{ "anchor": "left", "dx": 8, "dy": -10 }` | Moves into open Babylonia east of Euphrates, clear of `ur` |
| `"eridu"` | `{ "anchor": "left", "dx": 8, "dy": 12 }` | `{ "anchor": "right", "dx": -8, "dy": 10 }` | Uncovered from Legend and clear of wrapped RTL `ur` |

2. **Add sparse `"labelOverridesByLang"`** at the root of `maps/ancient-near-east.map.json` (right after `"labelOverrides"`):
   ```json
   "labelOverridesByLang": {
     "he": {
       "ur": { "anchor": "left", "dx": 9, "dy": 2, "twoLine": true }
     },
     "ar": {
       "ur": { "anchor": "left", "dx": 9, "dy": 2, "twoLine": true }
     }
   },
   ```
   *(Wraps `אור / כשדים` and `أور / الكلدانيين` onto two compact lines so they fit neatly beside Ur without slashing across the Tigris/Shatt al-Arab confluence!)*

3. **Update `furniture`:**
   Change:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 1188, "y": 86 },
     "scaleBar": { "x": 432, "y": 730, "kmChoices": [100, 200, 300, 400, 500] },
     "legend": { "x": 668, "y": 586, "width": 286, "height": 178 }
   }
   ```
   to:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 1188, "y": 86 },
     "scaleBar": { "x": 386, "y": 714, "kmChoices": [100, 200, 300, 400, 500] },
     "legend": { "x": 616, "y": 594, "width": 286, "height": 180 }
   }
   ```
   *(Moves Legend left by `52 px` — right edge drops from `954` to `902`, leaving `46 px` of clean open land around `eridu`'s marker at `x = 948.2`! Also lifts Scale Bar `16 px` clear of the bottom print frame and shifts it left so `400 km` / `400 ק"מ` has generous clearance before the Legend.)*

### WP-1 Done Check
```sh
npm run build:bundles -- ancient-near-east
npm run render:svg
npm run validate
npm run check:layout -- --map ancient-near-east
```
Must exit `0` with **0 collisions** (including 0 marker-furniture collisions!), **0 regionOutside**, and **0 Chromium DOM errors** across all 16 default variants + `all-toggles-strict`.

---

## 2. WP-2: Re-Export Print Assets & Mandatory Visual Verification Gate

Run:
```sh
npm run export:print -- --map ancient-near-east
```
Open and visually inspect at high resolution:
- `dist/png/ancient-near-east/print-color.en.png`
- `dist/png/ancient-near-east/print-color.es.png`
- `dist/png/ancient-near-east/print-bw.en.png`
- `dist/png/ancient-near-east/print-bw.he.png`
- `dist/png/ancient-near-east/print-color.ar.png`
- `dist/png/ancient-near-east/app-dark.ar.png`

Verify every item:
- [ ] `Eridu`'s diamond marker and label sit completely clear to the right of the Legend box with generous breathing room.
- [ ] Zero directional chevrons collide with `Zoan`, `Babylon`, `Aleppo`, or `Qadesh` markers.
- [ ] `Beersheba`, `Uruk (Erech)`, `Nineveh`, `PADDAN-ARAM`, `BABYLONIA`, `CYPRUS`, `Lake Van`, `Red Sea`, `EGIPTO`, and `Zoan` (`صوعن`) all sit cleanly off routes, rivers, and shorelines.
- [ ] In `he` and `ar`, `Ur` (`אור / כשדים`, `أور / الكلدانيين`) wraps cleanly onto 2 lines without slashing across the Shatt al-Arab confluence, and the Hebrew title cartouche (`עולם האבות`) fits snugly without 50% dead whitespace.
- [ ] In `print-bw`, Abraham's Migration route (white-cased black dashes) stands out crisply against the medium-gray Euphrates and Jordan rivers, and `EGYPT`/`HATTI`/`ELAM` fills remain clearly distinguishable.
- [ ] Scale bar sits comfortably above the bottom print neatline with generous gap from the Legend.

Commit changes cleanly before starting Plan 7 (`ot-empires.md`).
