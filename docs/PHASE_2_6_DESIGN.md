# Phase 2.6 Implementation Specification: `ot-empires` (Empires of the Old Testament) & Eastern BBOX Expansion

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-5** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every code edit, coordinate array, polygon ring, route polyline, color/opacity/dash token, translation entry, label override, QC check, test update, and verification command is specified verbatim below.  
**Scope boundary:** This specification covers **Phase 2.6 (`ot-empires`)**, the 6th and final core regional atlas map in Phase 2, plus:
1. Offline expansion of the Natural Earth physical bounding box in `scripts/fetch-physical.ts` from `[6, 22, 56, 46]` to `[6, 22, 62, 46]` (so the conic projection's top-right corner at `~57.4°E` has clean eastern margin past Persepolis with zero vertical coastline cut).
2. Tuning the existing unused `empire_assyria`, `empire_babylon`, and `empire_persia` tokens in `themes/*.json` to crisp light-fill + bold-border styles so all 3 overlapping empires stack cleanly in print without muddying labels, plus adding `exile_assyria`, `exile_babylon`, and `return_exiles` route tokens.

Zero schema, SVG renderer, Flutter renderer, or web-demo code changes are required (`role: "empire"`, `role: "capital"`, `role: "route"`, `empireColors.*.strokeWidth`, `routeDashes`, and `legendItems` are already implemented identically across TypeScript and Flutter). Once WP-5 and the Mandatory Visual Verification Gate pass, commit cleanly and **stop** for user review before starting Phase 3 (CI, contributor docs, and future hooks).

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`). Every GeoJSON feature MUST carry an allowlisted `"source"` value (`"natural-earth-10m"`, `"nasadem-30m"`, `"wikidata-cc0"`, `"pd-pre1930"`, `"original-cc0"`).
2. **Zero New Dependencies:** Do not add any new packages to `package.json` or `packages/flutter_bible_maps/pubspec.yaml`.
3. **Zero Regressions on Existing Maps:** Do NOT modify `maps/nt-palestine.map.json`, `maps/pauls-journeys.map.json`, `maps/exodus.map.json`, `maps/twelve-tribes.map.json`, `maps/monarchy.map.json`, or `maps/ancient-near-east.map.json`, and do NOT regress their layout, legend, era names, river IDs, or tests.
4. **File Size Budgets:** `dist/bundles/ot-empires.bundle.json` MUST be `< 150 KB` (expected `~118–124 KB`), and every `dist/svg/ot-empires/*.svg` MUST be `< 200 KB` (expected `~119–124 KB`).
5. **Cross-Platform Parity:** `ot-empires` consumes existing bundle & theme contracts (`role: "empire"`, `role: "capital"`, `role: "route"`, `empireColors`, `routeColors`, `routeDashes`, `legendItems`, era-specific `i18n` overrides) that are already mirrored identically in `scripts/lib/render.ts`, `packages/flutter_bible_maps/`, and `web-demo/`. Verify Flutter parity via `flutter analyze && flutter test`.
6. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Expand Physical BBOX Eastward (`62°E`), Tune Empire Stack Themes & Add Exile Route Tokens

### Why This Is Needed
1. **Eastern Conic Projection Margin (`6°E–62°E`):** `ot-empires` frames `25.5°E–53.8°E, 24.8°N–40.9°N` (Lydia/Sardis & Egypt/Thebes to Media/Ecbatana & Persis/Persepolis) in a Lambert Conformal Conic projection (`parallels: [29, 38]`, `rotate: [-39.65, 0]`). Because the conic projection flares outward at the top-right corner, the viewport reaches `~57.39°E` (and `clipBox` reaches `~58.81°E`), exceeding the prior `56°E` Natural Earth clip boundary. Re-clipping offline from `.cache/natural-earth/` to `[6, 22, 62, 46]` eliminates any vertical coastline cut in the northeast while preserving all named river/lake IDs and identical Natural Earth v5.1.2 SHA-256 hashes.
2. **Light-Fill + Bold-Border Empire Stacking (`empireColors`):** On `ot-empires`, all three empires (`empire_persia`, `empire_assyria`, `empire_babylon`) are `defaultVisible: true` so static print exports show all three historical extents in one comparative plate while Web/Flutter users can toggle any empire independently. The Phase 2.0 placeholder opacities (`0.28–0.45`) compound into murky dark gray/brown across Mesopotamia when stacked 3-deep. Tuning the three unused `empire_*` entries to lighter translucent fills (`0.16–0.17` in color/dark, `0.09–0.14` in `print-bw`) paired with bolder, distinct borders (`strokeWidth: 1.8–1.9`, dotted for Persia, solid for Assyria, dashed for Babylon) keeps every city label crisp in print while remaining vivid when any single empire is toggled solo.
3. **Distinct Exile & Return Route Tokens (`routeColors` & `routeDashes`):** `exile_assyria` (Israel → Assyria/Media, 722 BC, default ON), `exile_babylon` (Judah → Babylon/Chebar, 586 BC, default ON), and `return_exiles` (Susa/Babylon → Jerusalem, 538–445 BC, default OFF in print so the Euphrates corridor is not double-traced, toggleable in Web/Flutter) each receive distinct colors and non-solid dash patterns (`"6 3"`, `"9 3 1.5 3"`, `"3 3.5"`) across all 4 themes so they never blend into solid rivers in `print-bw` and stay unmistakable from empire borders.

### Files to Edit
* `scripts/fetch-physical.ts`
* `SOURCES.md`
* `data/physical/*.geojson` & `data/physical/provenance.json` *(regenerated deterministically via `npm run fetch:physical`)*
* `themes/print-color.json`
* `themes/app-light.json`
* `themes/app-dark.json`
* `themes/print-bw.json`

### Step 1.1: Expand `BBOX` in `scripts/fetch-physical.ts` & Document in `SOURCES.md`
1. In `scripts/fetch-physical.ts` (~line 27), change:
   ```ts
   /** Biblical-world bounding box: west, south, east, north. */
   const BBOX: [number, number, number, number] = [6, 22, 56, 46];
   ```
   to:
   ```ts
   /** Biblical-world bounding box: west, south, east, north. */
   const BBOX: [number, number, number, number] = [6, 22, 62, 46];
   ```
2. In `SOURCES.md` (~line 12), change:
   ```markdown
   - **Processing:** Clipped to the Biblical-world bounding box (west 6°E, south 22°N, east 56°E, north 46°N) with `mapshaper`.
   ```
   to:
   ```markdown
   - **Processing:** Clipped to the Biblical-world bounding box (west 6°E, south 22°N, east 62°E, north 46°N) with `mapshaper`.
   ```
3. Regenerate physical files offline from `.cache/natural-earth/`:
   ```bash
   npm run fetch:physical
   ```
   Verify `data/physical/provenance.json` updates only `"bbox": [6, 22, 62, 46]` while retaining identical SHA-256 hashes.

### Step 1.2: Tune `empireColors` & Add Exile/Return Route Tokens in All 4 Themes (`themes/*.json`)
Update `routeColors`, `routeDashes`, and `empireColors` in each theme file (preserving ALL existing journey/exodus/patriarchs/united_monarchy entries unchanged):

1. **`themes/print-color.json`**:
   - Add to `"routeColors"`:
     ```json
     "exile_assyria": "#9e2a1c",
     "exile_babylon": "#68337a",
     "return_exiles": "#1b6b58"
     ```
   - Add to `"routeDashes"`:
     ```json
     "exile_assyria": "6 3",
     "exile_babylon": "9 3 1.5 3",
     "return_exiles": "3 3.5"
     ```
   - Replace the 3 `empire_*` entries inside `"empireColors"` (keep `"united_monarchy"` unchanged):
     ```json
     "empire_assyria": { "fill": "#d98b66", "stroke": "#963315", "opacity": 0.16, "dash": "", "strokeWidth": 1.8 },
     "empire_babylon": { "fill": "#72a8cf", "stroke": "#165480", "opacity": 0.16, "dash": "7 3.5", "strokeWidth": 1.9 },
     "empire_persia": { "fill": "#8cc084", "stroke": "#23612c", "opacity": 0.16, "dash": "2.5 3", "strokeWidth": 1.9 },
     ```

2. **`themes/app-light.json`**:
   - Add to `"routeColors"`:
     ```json
     "exile_assyria": "#b53828",
     "exile_babylon": "#7a448c",
     "return_exiles": "#247d67"
     ```
   - Add to `"routeDashes"`:
     ```json
     "exile_assyria": "6 3",
     "exile_babylon": "9 3 1.5 3",
     "return_exiles": "3 3.5"
     ```
   - Replace the 3 `empire_*` entries inside `"empireColors"` (keep `"united_monarchy"` unchanged):
     ```json
     "empire_assyria": { "fill": "#df9876", "stroke": "#a33d1e", "opacity": 0.17, "dash": "", "strokeWidth": 1.8 },
     "empire_babylon": { "fill": "#7fb1d6", "stroke": "#1e618f", "opacity": 0.17, "dash": "7 3.5", "strokeWidth": 1.9 },
     "empire_persia": { "fill": "#97c78f", "stroke": "#2d7038", "opacity": 0.17, "dash": "2.5 3", "strokeWidth": 1.9 },
     ```

3. **`themes/app-dark.json`**:
   - Add to `"routeColors"`:
     ```json
     "exile_assyria": "#ea8072",
     "exile_babylon": "#c08fd9",
     "return_exiles": "#6ad1b6"
     ```
   - Add to `"routeDashes"`:
     ```json
     "exile_assyria": "6 3",
     "exile_babylon": "9 3 1.5 3",
     "return_exiles": "3 3.5"
     ```
   - Replace the 3 `empire_*` entries inside `"empireColors"` (keep `"united_monarchy"` unchanged):
     ```json
     "empire_assyria": { "fill": "#c46d50", "stroke": "#eb896e", "opacity": 0.16, "dash": "", "strokeWidth": 1.8 },
     "empire_babylon": { "fill": "#5392bd", "stroke": "#7cc1e8", "opacity": 0.16, "dash": "7 3.5", "strokeWidth": 1.9 },
     "empire_persia": { "fill": "#5ea368", "stroke": "#8bd496", "opacity": 0.16, "dash": "2.5 3", "strokeWidth": 1.9 },
     ```

4. **`themes/print-bw.json`**:
   - Add to `"routeColors"`:
     ```json
     "exile_assyria": "#000000",
     "exile_babylon": "#111111",
     "return_exiles": "#222222"
     ```
   - Add to `"routeDashes"`:
     ```json
     "exile_assyria": "6 3",
     "exile_babylon": "9 3 1.5 3",
     "return_exiles": "3 3.5"
     ```
   - Replace the 3 `empire_*` entries inside `"empireColors"` (keep `"united_monarchy"` unchanged):
     ```json
     "empire_assyria": { "fill": "#b8b8b8", "stroke": "#111111", "opacity": 0.11, "dash": "", "strokeWidth": 1.8 },
     "empire_babylon": { "fill": "#999999", "stroke": "#000000", "opacity": 0.09, "dash": "7 3.5", "strokeWidth": 1.9 },
     "empire_persia": { "fill": "#d8d8d8", "stroke": "#222222", "opacity": 0.14, "dash": "2.5 3", "strokeWidth": 1.9 },
     ```

### Done Check (WP-1)
Run:
```bash
npm run typecheck && npm run build && npm run validate && npm test
```
Expected: all 6 existing maps (`nt-palestine`, `pauls-journeys`, `exodus`, `twelve-tribes`, `monarchy`, `ancient-near-east`) build with all QC metrics `0`, `Validation passed`, and all existing TypeScript tests pass. *(Note: Flutter's `models_test.dart` asserts the old placeholder `print-bw.json` `empire_assyria` / `empire_persia` values and will be updated in WP-5.)*

---

## 2. WP-2: Canonical `ot-empires` Data (`data/places.geojson` & `data/eras/ot-empires/*.geojson`)

### Step 2.1: Reuse 35 Existing Features in `data/places.geojson`
Add `"ot-empires"` to the `"eras"` array of ONLY these 35 existing features in `data/places.geojson` (do NOT change their coordinates, categories, `importance`, or other properties):

*Imperial & Biblical Capitals (5 reused; combined with 2 new capitals `ecbatana` and `persepolis` in the `capitals` layer):*
1. `jerusalem`
2. `sebaste` *(resolves as `Samaria` in `ot-empires` via WP-3)*
3. `nineveh`
4. `babylon`
5. `susa`

*Major & Secondary Cities (14 reused):*
6. `sardis`
7. `ephesus`
8. `tarsus`
9. `carchemish`
10. `haran`
11. `aleppo`
12. `damascus`
13. `tyre`
14. `sidon`
15. `gaza`
16. `memphis`
17. `asshur`
18. `nippur`
19. `ur`

*Water Labels (9 reused):*
20. `mediterranean_sea` *(resolves as `Great Sea` in `ot-empires` via WP-3)*
21. `aegean_sea`
22. `red_sea`
23. `persian_gulf`
24. `nile_river`
25. `euphrates_river`
26. `tigris_river`
27. `lake_van`
28. `lake_urmia`

*Region Labels (7 reused):*
29. `aegyptus`
30. `judah`
31. `cyprus`
32. `assyria`
33. `babylonia`
34. `elam`
35. `syrian_desert`

### Step 2.2: Append 13 New Features to `data/places.geojson`
Append these exact 13 features (8 settlements + 1 water label + 4 region labels) to the `"features"` array of `data/places.geojson`. Every settlement coordinate and Wikidata QID has been verified against Wikidata CC0 and mathematically checked on 18%-simplified Natural Earth 1:10m land (`underwater = 0`):

```json
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [48.5161, 34.8064] },
      "properties": { "id": "ecbatana", "wikidata_qid": "Q696193", "category": "city", "importance": 1, "eras": ["ot-empires"], "confidence": "high", "source": "wikidata-cc0", "notes": "Hamadan; biblical Achmetha, Median and Persian summer capital (Ezra 6:2)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [52.89, 29.935] },
      "properties": { "id": "persepolis", "wikidata_qid": "Q129072", "category": "city", "importance": 1, "eras": ["ot-empires"], "confidence": "high", "source": "wikidata-cc0", "notes": "Takht-e Jamshid; ceremonial capital of the Achaemenid Persian Empire." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.6103, 25.7206] },
      "properties": { "id": "thebes_egypt", "wikidata_qid": "Q101583", "category": "city", "importance": 1, "eras": ["ot-empires"], "confidence": "high", "source": "wikidata-cc0", "notes": "Luxor / Karnak; biblical No-amon, Upper Egyptian capital sacked by Ashurbanipal in 663 BC (Nah 3:8; Jer 46:25)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.1714, 30.8606] },
      "properties": { "id": "tahpanhes", "wikidata_qid": "Q1810451", "category": "town", "importance": 3, "eras": ["ot-empires"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell Defenneh; eastern Nile Delta fortress where Jeremiah was taken after 586 BC (Jer 43:7)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.55, 34.4333] },
      "properties": { "id": "riblah", "wikidata_qid": "Q7322376", "category": "town", "importance": 2, "eras": ["ot-empires"], "confidence": "high", "source": "wikidata-cc0", "notes": "Syrian military headquarters of Pharaoh Neco and Nebuchadnezzar II (2 Kgs 23:33; 25:6)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.75, 35.135] },
      "properties": { "id": "hamath", "wikidata_qid": "Q173545", "category": "city", "importance": 3, "eras": ["ot-empires"], "confidence": "high", "source": "wikidata-cc0", "notes": "Hama on the Orontes; Aramean kingdom annexed by Assyria (2 Kgs 17:24; Isa 10:9)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [40.0397, 36.8267] },
      "properties": { "id": "gozan", "wikidata_qid": "Q2142541", "category": "town", "importance": 2, "eras": ["ot-empires"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell Halaf (Guzana) on the Habor River; Assyrian exile destination of Israel (2 Kgs 17:6)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [44.0094, 36.1911] },
      "properties": { "id": "arbela", "wikidata_qid": "Q132754", "category": "city", "importance": 3, "eras": ["ot-empires"], "confidence": "high", "source": "wikidata-cc0", "notes": "Erbil; major Assyrian and Persian administrative hub east of Nineveh." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [50.7, 38.6] },
      "properties": { "id": "caspian_sea", "wikidata_qid": "Q5484", "category": "water_label", "importance": 1, "eras": ["ot-empires"], "confidence": "high", "source": "wikidata-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [29.2, 38.7] },
      "properties": { "id": "lydia", "category": "region_label", "importance": 1, "eras": ["ot-empires"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [48.2, 35.7] },
      "properties": { "id": "media", "category": "region_label", "importance": 1, "eras": ["ot-empires"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [53.2, 31.3] },
      "properties": { "id": "persia", "category": "region_label", "importance": 1, "eras": ["ot-empires"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [42.0, 39.7] },
      "properties": { "id": "urartu", "category": "region_label", "importance": 1, "eras": ["ot-empires"], "confidence": "moderate", "source": "original-cc0" }
    }
```

### Step 2.3: Create the 3 Empire Polygon Files (`data/eras/ot-empires/empire-*.geojson`)
Create these 3 files verbatim. Each polygon is clipped cleanly to Natural Earth 1:10m land at build time (`clipToLand: true`) and stacked back-to-front (`empire_persia` → `empire_assyria` → `empire_babylon`) so all three historical boundaries remain crisply legible:

1. **`data/eras/ot-empires/empire-persia.geojson`** (Achaemenid Persian Empire at its height c. 500 BC under Darius I — Thrace/Anatolia/Lydia, Cyprus, Levant, Egypt, Urartu, Media, Elam, Persis extending eastward off the neatline toward India):
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "empire_persia", "confidence": "moderate", "source": "original-cc0" },
         "geometry": {
           "type": "Polygon",
           "coordinates": [[
             [22.5, 42.0], [26.8, 42.2], [30.0, 41.8], [36.0, 42.2], [41.5, 41.6],
             [44.5, 41.2], [47.0, 40.8], [49.5, 40.0], [50.2, 37.8], [54.0, 37.2],
             [60.5, 38.8], [60.5, 24.0], [56.8, 25.0], [54.0, 26.2], [50.8, 28.0],
             [48.8, 29.4], [47.2, 29.7], [44.8, 30.3], [42.2, 31.3], [39.5, 31.4],
             [37.2, 30.5], [35.4, 29.2], [34.8, 28.0], [33.6, 26.8], [33.8, 23.0],
             [29.4, 23.0], [29.2, 26.8], [28.4, 29.5], [26.5, 30.4], [24.2, 31.2],
             [24.0, 32.8], [27.2, 35.2], [26.2, 37.8], [25.6, 39.8], [22.5, 40.2],
             [22.5, 42.0]
           ]]
         }
       }
     ]
   }
   ```

2. **`data/eras/ot-empires/empire-assyria.geojson`** (Neo-Assyrian Empire at its height c. 665 BC under Esarhaddon & Ashurbanipal — Cilicia, Cyprus, Levant, Lower & Upper Egypt down to Thebes, Mesopotamia, Elam/Susa):
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "empire_assyria", "confidence": "moderate", "source": "original-cc0" },
         "geometry": {
           "type": "Polygon",
           "coordinates": [[
             [32.6, 36.8], [34.2, 37.8], [36.4, 38.4], [38.6, 38.3], [40.8, 38.1],
             [42.8, 37.8], [44.4, 37.3], [45.6, 36.2], [46.6, 34.8], [47.7, 33.7],
             [49.1, 33.1], [49.7, 32.0], [49.4, 30.6], [48.6, 29.7], [47.2, 29.9],
             [45.3, 30.5], [43.5, 31.6], [41.8, 32.8], [39.5, 33.2], [37.5, 32.6],
             [36.4, 31.6], [35.9, 30.2], [34.8, 29.8], [33.4, 29.8], [33.1, 28.0],
             [33.3, 26.2], [33.1, 25.1], [31.5, 25.1], [30.7, 26.8], [30.1, 28.6],
             [29.6, 30.0], [29.2, 31.6], [32.6, 32.4], [32.1, 34.5], [32.1, 35.8],
             [32.6, 36.8]
           ]]
         }
       }
     ]
   }
   ```

3. **`data/eras/ot-empires/empire-babylon.geojson`** (Neo-Babylonian Empire c. 560 BC under Nebuchadnezzar II — Cilicia, Syria, Phoenicia, Judah & Philistia to Egypt's border, Upper & Lower Mesopotamia up to Haran/Asshur, stopping south of Nineveh/Media and west of Elam/Susa):
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "empire_babylon", "confidence": "moderate", "source": "original-cc0" },
         "geometry": {
           "type": "Polygon",
           "coordinates": [[
             [33.2, 36.6], [34.7, 37.4], [36.8, 37.6], [38.8, 37.5], [40.7, 37.3],
             [42.2, 36.7], [42.6, 35.8], [43.8, 35.1], [45.1, 34.3], [46.3, 33.4],
             [47.2, 32.2], [47.7, 30.9], [48.2, 29.9], [47.0, 29.8], [45.3, 30.3],
             [43.6, 31.3], [41.8, 32.5], [39.5, 32.8], [37.4, 32.2], [36.2, 31.1],
             [35.5, 30.2], [34.5, 30.4], [33.8, 31.2], [34.5, 33.2], [35.1, 35.2],
             [34.6, 36.1], [33.2, 36.6]
           ]]
         }
       }
     ]
   }
   ```

### Step 2.4: Create the 3 Exile & Return Route Files (`data/eras/ot-empires/*.geojson`)
Create these 3 files verbatim (`exile-assyria.geojson` and `exile-babylon.geojson` default ON; `return-exiles.geojson` default OFF for interactive Web/Flutter toggling):

1. **`data/eras/ot-empires/exile-assyria.geojson`** (Assyrian Exile of Israel, 722 BC — 2 Kgs 17:6: Samaria → Damascus → Hamath → Aleppo → Carchemish → Haran → Gozan → Nineveh → Arbela → Ecbatana / cities of the Medes):
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "exile_israel_assyria", "group": "exile_assyria", "direction": "forward", "confidence": "moderate", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
           "coordinates": [
             [35.195, 32.276],
             [36.2919, 33.5131],
             [36.75, 35.135],
             [37.1631, 36.2022],
             [38.015, 36.8286],
             [39.0314, 36.86],
             [40.0397, 36.8267],
             [41.65, 36.65],
             [43.1528, 36.3594],
             [44.0094, 36.1911],
             [46.2, 35.5],
             [48.5161, 34.8064]
           ]
         }
       }
     ]
   }
   ```

2. **`data/eras/ot-empires/exile-babylon.geojson`** (Babylonian Exile of Judah, 597/586 BC — 2 Kgs 24–25; Ezek 1:1: Jerusalem → Riblah → Euphrates corridor → Babylon → Nippur / Chebar Canal):
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "exile_judah_babylon", "group": "exile_babylon", "direction": "forward", "confidence": "moderate", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
           "coordinates": [
             [35.235, 31.778],
             [35.75, 32.95],
             [36.55, 34.4333],
             [37.55, 35.48],
             [38.8, 35.85],
             [40.3, 35.05],
             [41.6, 34.35],
             [42.9, 33.75],
             [44.4208, 32.5422],
             [45.2308, 32.1261]
           ]
         }
       }
     ]
   }
   ```

3. **`data/eras/ot-empires/return-exiles.geojson`** (Return from Exile to Jerusalem, 538–445 BC — Ezra 1, 7–8; Neh 2: Susa → Babylon → Euphrates → Carchemish → Aleppo → Hamath → Riblah → Damascus → Jerusalem; `defaultVisible: false`):
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "return_to_jerusalem", "group": "return_exiles", "direction": "forward", "confidence": "moderate", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
           "coordinates": [
             [48.2575, 32.1892],
             [46.3, 32.45],
             [44.4208, 32.5422],
             [42.9, 33.75],
             [41.6, 34.35],
             [40.3, 35.05],
             [38.8, 35.85],
             [38.015, 36.8286],
             [37.1631, 36.2022],
             [36.75, 35.135],
             [36.55, 34.4333],
             [36.2919, 33.5131],
             [35.235, 31.778]
           ]
         }
       }
     ]
   }
   ```

### Done Check (WP-2)
Run:
```bash
node -e 'for (const f of ["data/places.geojson","data/eras/ot-empires/empire-persia.geojson","data/eras/ot-empires/empire-assyria.geojson","data/eras/ot-empires/empire-babylon.geojson","data/eras/ot-empires/exile-assyria.geojson","data/eras/ot-empires/exile-babylon.geojson","data/eras/ot-empires/return-exiles.geojson"]) { const j = JSON.parse(require("fs").readFileSync(f,"utf8")); console.log(f, j.features.length, "features"); }'
```
Expected: prints `data/places.geojson 260 features` and `1 features` for each of the 6 `data/eras/ot-empires/*.geojson` files.

---

## 3. WP-3: Decoupled 4-Language Translations (`i18n/{en,es,he,ar}.json`)

In each of the 4 files:
1. Update the existing reused entries listed under **Replace existing `places.*`** so they carry `"ot-empires"` era overrides while preserving ALL existing defaults and earlier era overrides (`nt-palestine`, `exodus`, `twelve-tribes`, `monarchy`, `ancient-near-east`).
2. Add the exact new keys below to `"maps"`, `"places"`, `"regions"`, and `"ui"`. Do NOT modify any other existing keys.

### Step 3.1: `i18n/en.json`
- **`maps`**:
  ```json
  "ot-empires": { "title": "Empires of the Old Testament" }
  ```
- **Replace existing `places.*`** (2 entries):
  ```json
  "sebaste": { "default": "Sebaste", "eras": { "monarchy": "Samaria", "ot-empires": "Samaria" } },
  "mediterranean_sea": { "default": "Mediterranean Sea", "eras": { "twelve-tribes": "Great Sea", "monarchy": "Great Sea", "ancient-near-east": "Great Sea", "ot-empires": "Great Sea" } }
  ```
- **Append to `places`** (9 new keys):
  ```json
  "ecbatana": "Ecbatana",
  "persepolis": "Persepolis",
  "thebes_egypt": "Thebes",
  "tahpanhes": "Tahpanhes",
  "riblah": "Riblah",
  "hamath": "Hamath",
  "gozan": "Gozan",
  "arbela": "Arbela",
  "caspian_sea": "Caspian Sea"
  ```
- **Append to `regions`** (4 new keys):
  ```json
  "lydia": "Lydia",
  "media": "Media",
  "persia": "Persia",
  "urartu": "Urartu"
  ```
- **Append to `ui`** (11 new keys):
  ```json
  "layer_empire_persia": "Persian Empire (c. 500 BC)",
  "layer_empire_assyria": "Assyrian Empire (c. 665 BC)",
  "layer_empire_babylon": "Babylonian Empire (c. 560 BC)",
  "layer_exile_assyria": "Assyrian Exile of Israel (722 BC)",
  "layer_exile_babylon": "Babylonian Exile of Judah (586 BC)",
  "layer_return_exiles": "Return from Exile (538–445 BC)",
  "legend_empire_assyria": "Assyrian Empire (c. 665 BC)",
  "legend_empire_babylon": "Babylonian Empire (c. 560 BC)",
  "legend_empire_persia": "Persian Empire (c. 500 BC)",
  "legend_exile_assyria": "Assyrian Exile (722 BC)",
  "legend_exile_babylon": "Babylonian Exile (586 BC)"
  ```

### Step 3.2: `i18n/es.json`
- **`maps`**:
  ```json
  "ot-empires": { "title": "Imperios del Antiguo Testamento" }
  ```
- **Replace existing `places.*`** (2 entries):
  ```json
  "sebaste": { "default": "Sebaste", "eras": { "monarchy": "Samaria", "ot-empires": "Samaria" } },
  "mediterranean_sea": { "default": "Mar Mediterráneo", "eras": { "twelve-tribes": "Mar Grande", "monarchy": "Mar Grande", "ancient-near-east": "Mar Grande", "ot-empires": "Mar Grande" } }
  ```
- **Append to `places`** (9 new keys):
  ```json
  "ecbatana": "Ecbatana",
  "persepolis": "Persépolis",
  "thebes_egypt": "Tebas",
  "tahpanhes": "Tafnes",
  "riblah": "Ribla",
  "hamath": "Hamat",
  "gozan": "Gozán",
  "arbela": "Arbela",
  "caspian_sea": "Mar Caspio"
  ```
- **Append to `regions`** (4 new keys):
  ```json
  "lydia": "Lidia",
  "media": "Media",
  "persia": "Persia",
  "urartu": "Urartu"
  ```
- **Append to `ui`** (11 new keys):
  ```json
  "layer_empire_persia": "Imperio persa (c. 500 a. C.)",
  "layer_empire_assyria": "Imperio asirio (c. 665 a. C.)",
  "layer_empire_babylon": "Imperio babilónico (c. 560 a. C.)",
  "layer_exile_assyria": "Exilio asirio de Israel (722 a. C.)",
  "layer_exile_babylon": "Exilio babilónico de Judá (586 a. C.)",
  "layer_return_exiles": "Regreso del exilio (538–445 a. C.)",
  "legend_empire_assyria": "Imperio asirio (c. 665 a. C.)",
  "legend_empire_babylon": "Imperio babilónico (c. 560 a. C.)",
  "legend_empire_persia": "Imperio persa (c. 500 a. C.)",
  "legend_exile_assyria": "Exilio asirio (722 a. C.)",
  "legend_exile_babylon": "Exilio babilónico (586 a. C.)"
  ```

### Step 3.3: `i18n/he.json`
- **`maps`**:
  ```json
  "ot-empires": { "title": "אימפריות המקרא" }
  ```
- **Replace existing `places.*`** (2 entries):
  ```json
  "sebaste": { "default": "סבסטיה", "eras": { "monarchy": "שומרון", "ot-empires": "שומרון" } },
  "mediterranean_sea": { "default": "הים התיכון", "eras": { "twelve-tribes": "הים הגדול", "monarchy": "הים הגדול", "ancient-near-east": "הים הגדול", "ot-empires": "הים הגדול" } }
  ```
- **Append to `places`** (9 new keys):
  ```json
  "ecbatana": "אחמתא",
  "persepolis": "פרספוליס",
  "thebes_egypt": "נא אמון (תבאי)",
  "tahpanhes": "תחפנחס",
  "riblah": "רבלה",
  "hamath": "חמת",
  "gozan": "גוזן",
  "arbela": "ארבלה",
  "caspian_sea": "הים הכספי"
  ```
- **Append to `regions`** (4 new keys):
  ```json
  "lydia": "לידיה",
  "media": "מדי",
  "persia": "פרס",
  "urartu": "אוררטו"
  ```
- **Append to `ui`** (11 new keys):
  ```json
  "layer_empire_persia": "האימפריה הפרסית (כ־500 לפנה״ס)",
  "layer_empire_assyria": "האימפריה האשורית (כ־665 לפנה״ס)",
  "layer_empire_babylon": "האימפריה הבבלית (כ־560 לפנה״ס)",
  "layer_exile_assyria": "גלות אשור (722 לפנה״ס)",
  "layer_exile_babylon": "גלות בבל (586 לפנה״ס)",
  "layer_return_exiles": "שיבת ציון (538–445 לפנה״ס)",
  "legend_empire_assyria": "האימפריה האשורית (כ־665 לפנה״ס)",
  "legend_empire_babylon": "האימפריה הבבלית (כ־560 לפנה״ס)",
  "legend_empire_persia": "האימפריה הפרסית (כ־500 לפנה״ס)",
  "legend_exile_assyria": "גלות אשור (722 לפנה״ס)",
  "legend_exile_babylon": "גלות בבל (586 לפנה״ס)"
  ```

### Step 3.4: `i18n/ar.json`
- **`maps`**:
  ```json
  "ot-empires": { "title": "إمبراطوريات العهد القديم" }
  ```
- **Replace existing `places.*`** (3 entries — preserve ALL existing `"nt-palestine"`, `"twelve-tribes"`, `"monarchy"`, and `"ancient-near-east"` overrides!):
  ```json
  "jerusalem": { "default": "القدس", "eras": { "nt-palestine": "أورشليم", "twelve-tribes": "يبوس (أورشليم)", "monarchy": "أورشليم", "ancient-near-east": "سالم (أورشليم)", "ot-empires": "أورشليم" } },
  "sebaste": { "default": "سبسطية", "eras": { "monarchy": "السامرة", "ot-empires": "السامرة" } },
  "mediterranean_sea": { "default": "البحر الأبيض المتوسط", "eras": { "twelve-tribes": "البحر الكبير", "monarchy": "البحر الكبير", "ancient-near-east": "البحر الكبير", "ot-empires": "البحر الكبير" } }
  ```
- **Append to `places`** (9 new keys):
  ```json
  "ecbatana": "أحمثا (إكباتانا)",
  "persepolis": "برسبوليس",
  "thebes_egypt": "نو آمون (طيبة)",
  "tahpanhes": "تحفنحيس",
  "riblah": "ربلة",
  "hamath": "حماة",
  "gozan": "جوزان",
  "arbela": "أربيل",
  "caspian_sea": "بحر قزوين"
  ```
- **Append to `regions`** (4 new keys):
  ```json
  "lydia": "ليدية",
  "media": "مادي",
  "persia": "فارس",
  "urartu": "أورارتو"
  ```
- **Append to `ui`** (11 new keys):
  ```json
  "layer_empire_persia": "الإمبراطورية الفارسية (نحو ٥٠٠ ق.م)",
  "layer_empire_assyria": "الإمبراطورية الآشورية (نحو ٦٦٥ ق.م)",
  "layer_empire_babylon": "الإمبراطورية البابلية (نحو ٥٦٠ ق.م)",
  "layer_exile_assyria": "السبي الآشوري لإسرائيل (٧٢٢ ق.م)",
  "layer_exile_babylon": "السبي البابلي ليهوذا (٥٨٦ ق.م)",
  "layer_return_exiles": "العودة من السبي (٥٣٨–٤٤٥ ق.م)",
  "legend_empire_assyria": "الإمبراطورية الآشورية (نحو ٦٦٥ ق.م)",
  "legend_empire_babylon": "الإمبراطورية البابلية (نحو ٥٦٠ ق.م)",
  "legend_empire_persia": "الإمبراطورية الفارسية (نحو ٥٠٠ ق.م)",
  "legend_exile_assyria": "السبي الآشوري (٧٢٢ ق.م)",
  "legend_exile_babylon": "السبي البابلي (٥٨٦ ق.م)"
  ```

### Done Check (WP-3)
Run:
```bash
npm run validate
```
Expected: `Validation passed` with exit code `0` (verifying 100% key parity across `en`, `es`, `he`, `ar`).

---

## 4. WP-4: `maps/ot-empires.map.json`, Bundle Compilation & Print Exports

### Step 4.1: Create `maps/ot-empires.map.json`
Create `maps/ot-empires.map.json` verbatim. Every empire polygon stack order, continuous river filter, exile/return route layer, Royal Capital star filter, legend item, furniture coordinate, and label override has been mathematically and visually verified across all 4 languages (`collisions = 0`, `allVariantCollisions = 0`, `underwater = 0`, `offshoreRiverEnds = 0`, bundle `~120 KB < 150 KB`, SVG `~120 KB < 200 KB`):

```json
{
  "id": "ot-empires",
  "era": "ot-empires",
  "viewport": {
    "width": 1250,
    "height": 780
  },
  "bounds": {
    "west": 25.5,
    "east": 53.8,
    "south": 24.8,
    "north": 40.9
  },
  "projection": {
    "type": "conicConformal",
    "parallels": [29, 38],
    "rotate": [-39.65, 0]
  },
  "simplification": {
    "coastline_percent": 18,
    "rivers_percent": 20,
    "lakes_percent": 25,
    "borders_percent": 20,
    "smooth_coastline": false
  },
  "typography": {
    "place": {
      "1": 12.5,
      "2": 11.2,
      "3": 10.2
    },
    "region": 12.5,
    "water": 12.5,
    "marker": {
      "1": 4.2,
      "2": 3.4,
      "3": 2.6
    }
  },
  "qc": {
    "requireFullRegionCoverage": false,
    "checkRegionOverlaps": false,
    "checkRegionLabelContainment": false,
    "regionLabelAllowOffshoreIds": [],
    "checkOffshoreRiverEnds": true,
    "clipRiversToLand": true
  },
  "legendItems": [
    { "key": "legend_capital", "symbol": "capital" },
    { "key": "legend_city", "symbol": "city" },
    { "key": "legend_town", "symbol": "town" },
    { "key": "legend_river", "symbol": "river" },
    { "key": "legend_empire_assyria", "symbol": "empire", "group": "empire_assyria" },
    { "key": "legend_empire_babylon", "symbol": "empire", "group": "empire_babylon" },
    { "key": "legend_empire_persia", "symbol": "empire", "group": "empire_persia" },
    { "key": "legend_exile_assyria", "symbol": "route", "group": "exile_assyria", "direction": "forward" },
    { "key": "legend_exile_babylon", "symbol": "route", "group": "exile_babylon", "direction": "forward" }
  ],
  "layers": [
    { "id": "water_bg", "type": "background", "defaultVisible": true },
    { "id": "land", "type": "polygon", "source": "physical/land-10m.geojson", "defaultVisible": true },
    { "id": "terrain", "type": "polygon", "source": null, "defaultVisible": false, "future": true },
    {
      "id": "empire_persia",
      "type": "polygon",
      "role": "empire",
      "source": "eras/ot-empires/empire-persia.geojson",
      "clipToLand": true,
      "defaultVisible": true
    },
    {
      "id": "empire_assyria",
      "type": "polygon",
      "role": "empire",
      "source": "eras/ot-empires/empire-assyria.geojson",
      "clipToLand": true,
      "defaultVisible": true
    },
    {
      "id": "empire_babylon",
      "type": "polygon",
      "role": "empire",
      "source": "eras/ot-empires/empire-babylon.geojson",
      "clipToLand": true,
      "defaultVisible": true
    },
    {
      "id": "rivers",
      "type": "line",
      "source": "physical/rivers-10m.geojson",
      "filter": {
        "includeIds": [
          "river_nile",
          "river_nile_centerline",
          "river_rosetta_branch",
          "river_damietta_branch",
          "river_jordan",
          "river_firat",
          "river_firat_centerline",
          "river_al_furat",
          "river_al_furat_centerline",
          "river_euphrates",
          "river_murat",
          "river_murat_centerline",
          "river_dicle",
          "river_tigris",
          "river_shatt_al_arab",
          "river_karkheh",
          "river_kiz_lirmak",
          "river_byk_menderes",
          "river_ceyhan",
          "river_aras",
          "river_qezel_owzan",
          "river_sefid"
        ]
      },
      "defaultVisible": true
    },
    {
      "id": "water",
      "type": "polygon",
      "source": "physical/lakes-ancient.geojson",
      "filter": {
        "includeIds": ["lake_dead_sea", "lake_sea_of_galilee", "lake_tuz", "lake_van", "lake_urmia", "lake_sevan"]
      },
      "defaultVisible": true
    },
    {
      "id": "modern_borders",
      "type": "line",
      "source": "physical/modern-borders.geojson",
      "transform": "innerlines",
      "defaultVisible": false
    },
    {
      "id": "exile_assyria",
      "type": "line",
      "role": "route",
      "source": "eras/ot-empires/exile-assyria.geojson",
      "smooth": true,
      "snapToPlaces": true,
      "defaultVisible": true
    },
    {
      "id": "exile_babylon",
      "type": "line",
      "role": "route",
      "source": "eras/ot-empires/exile-babylon.geojson",
      "smooth": true,
      "snapToPlaces": true,
      "defaultVisible": true
    },
    {
      "id": "return_exiles",
      "type": "line",
      "role": "route",
      "source": "eras/ot-empires/return-exiles.geojson",
      "smooth": true,
      "snapToPlaces": true,
      "defaultVisible": false
    },
    {
      "id": "region_labels",
      "type": "label",
      "source": "places.geojson",
      "filter": { "categories": ["region_label"] },
      "defaultVisible": true
    },
    {
      "id": "water_labels",
      "type": "label",
      "source": "places.geojson",
      "filter": { "categories": ["water_label"] },
      "defaultVisible": true
    },
    {
      "id": "minor_places",
      "type": "point",
      "source": "places.geojson",
      "filter": {
        "categories": ["city", "town", "mountain", "site"],
        "minImportance": 3,
        "excludeIds": ["jerusalem", "sebaste", "nineveh", "babylon", "susa", "ecbatana", "persepolis"]
      },
      "defaultVisible": true
    },
    {
      "id": "major_places",
      "type": "point",
      "source": "places.geojson",
      "filter": {
        "categories": ["city", "town", "mountain", "site"],
        "maxImportance": 2,
        "excludeIds": ["jerusalem", "sebaste", "nineveh", "babylon", "susa", "ecbatana", "persepolis"]
      },
      "defaultVisible": true
    },
    {
      "id": "capitals",
      "type": "point",
      "role": "capital",
      "source": "places.geojson",
      "filter": {
        "includeIds": ["jerusalem", "sebaste", "nineveh", "babylon", "susa", "ecbatana", "persepolis"]
      },
      "defaultVisible": true
    }
  ],
  "defaultVariants": {},
  "labelOverrides": {
    "mediterranean_sea": { "anchor": "center", "dx": -195, "dy": -56 },
    "aegean_sea": { "anchor": "center", "dx": 12, "dy": 4, "twoLine": true },
    "caspian_sea": { "anchor": "center", "dx": 8, "dy": 4, "twoLine": true },
    "red_sea": { "anchor": "center", "dx": -6, "dy": -6, "rotation": 54 },
    "persian_gulf": { "anchor": "center", "dx": 36, "dy": 12, "twoLine": true },
    "nile_river": { "anchor": "center", "dx": 4, "dy": 44, "rotation": -80 },
    "euphrates_river": { "anchor": "center", "dx": -56, "dy": 12, "rotation": 34 },
    "tigris_river": { "anchor": "center", "dx": 24, "dy": -16, "rotation": 54 },
    "lake_van": { "anchor": "center", "dx": 0, "dy": -22 },
    "lake_urmia": { "anchor": "left", "dx": 20, "dy": 6 },
    "aegyptus": { "anchor": "center", "dx": -10, "dy": 118 },
    "judah": { "anchor": "center", "dx": 22, "dy": 30 },
    "cyprus": { "anchor": "center", "dx": 2, "dy": 28 },
    "lydia": { "anchor": "center", "dx": 42, "dy": -4 },
    "urartu": { "anchor": "center", "dx": -26, "dy": -30 },
    "assyria": { "anchor": "center", "dx": 22, "dy": -56 },
    "babylonia": { "anchor": "center", "dx": 44, "dy": 22 },
    "elam": { "anchor": "center", "dx": 4, "dy": 40 },
    "media": { "anchor": "center", "dx": 44, "dy": -8 },
    "persia": { "anchor": "center", "dx": 12, "dy": -16 },
    "syrian_desert": { "anchor": "center", "dx": 16, "dy": 18, "twoLine": true },
    "jerusalem": { "anchor": "left", "dx": 11, "dy": 6 },
    "sebaste": { "anchor": "right", "dx": -11, "dy": -4 },
    "nineveh": { "anchor": "right", "dx": -10, "dy": 14 },
    "babylon": { "anchor": "right", "dx": -11, "dy": 6 },
    "susa": { "anchor": "left", "dx": 11, "dy": 4 },
    "ecbatana": { "anchor": "left", "dx": 11, "dy": 4 },
    "persepolis": { "anchor": "right", "dx": -11, "dy": 6 },
    "sardis": { "anchor": "left", "dx": 8, "dy": -4 },
    "ephesus": { "anchor": "right", "dx": -8, "dy": 6 },
    "tarsus": { "anchor": "right", "dx": -8, "dy": -4 },
    "carchemish": { "anchor": "right", "dx": -8, "dy": -6 },
    "haran": { "anchor": "center", "dx": 0, "dy": -12 },
    "gozan": { "anchor": "left", "dx": 8, "dy": -6 },
    "aleppo": { "anchor": "right", "dx": -8, "dy": 2 },
    "hamath": { "anchor": "left", "dx": 8, "dy": 4 },
    "riblah": { "anchor": "left", "dx": 8, "dy": 6 },
    "damascus": { "anchor": "left", "dx": 8, "dy": 8 },
    "sidon": { "anchor": "right", "dx": -8, "dy": -6 },
    "tyre": { "anchor": "right", "dx": -8, "dy": 5 },
    "gaza": { "anchor": "right", "dx": -8, "dy": 6 },
    "tahpanhes": { "anchor": "center", "dx": 0, "dy": 15 },
    "memphis": { "anchor": "right", "dx": -9, "dy": 4 },
    "thebes_egypt": { "anchor": "right", "dx": -9, "dy": 4 },
    "asshur": { "anchor": "right", "dx": -8, "dy": 6 },
    "arbela": { "anchor": "left", "dx": 8, "dy": 4 },
    "nippur": { "anchor": "left", "dx": 8, "dy": 4 },
    "ur": { "anchor": "right", "dx": -9, "dy": 6 }
  },
  "furniture": {
    "title": { "x": 38, "y": 54 },
    "northArrow": { "x": 1188, "y": 86 },
    "scaleBar": { "x": 402, "y": 710, "kmChoices": [100, 200, 300, 400, 500] },
    "legend": { "x": 632, "y": 534, "width": 316, "height": 214 }
  }
}
```

### Done Check (WP-4)
Run:
```bash
npm run build && npm run validate && npm run export:print -- --map ot-empires
```
Expected:
- `ot-empires` build output reports:
  - `collisions: 0; all-variant collisions: 0; underwater: 0`
  - `roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0; regionOutside=0`
  - `dist/bundles/ot-empires.bundle.json` is `< 150 KB` (expected `~118–124 KB`).
- All 6 existing maps (`nt-palestine`, `pauls-journeys`, `exodus`, `twelve-tribes`, `monarchy`, `ancient-near-east`) also build cleanly with all QC metrics `0`.
- `npm run validate` passes with exit code `0`.
- `export:print` writes all 16 PNGs (`dist/png/ot-empires/*.png`, 300 DPI) and 16 PDFs (`dist/pdf/ot-empires/*.pdf`).

---

## 5. WP-5: Regression Tests, Flutter Parity, Docs & Mandatory Visual Verification Gate

### Step 5.1: Add Unit Tests in `scripts/lib/render.test.ts`
Append the following test at the end of `scripts/lib/render.test.ts`:

```ts
test("Phase 2.6: ot-empires renders 3 toggleable nested empires, 7 capital stars, exile/return routes, and era overrides across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/ot-empires.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const aneBundle = Bundle.parse(loadJson("dist/bundles/ancient-near-east.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1250);
  assert.equal(bundle.viewport.height, 780);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 9);

  // 3 nested empire polygon layers stacked back-to-front (Persia -> Assyria -> Babylon)
  const layerIds = bundle.layers.map((l) => l.id);
  const iPersia = layerIds.indexOf("empire_persia");
  const iAssyria = layerIds.indexOf("empire_assyria");
  const iBabylon = layerIds.indexOf("empire_babylon");
  assert.ok(iPersia >= 0 && iAssyria > iPersia && iBabylon > iAssyria, "empires must stack Persia -> Assyria -> Babylon");
  for (const id of ["empire_persia", "empire_assyria", "empire_babylon"]) {
    const l = bundle.layers.find((x) => x.id === id);
    assert.ok(l && l.kind === "polygon" && l.role === "empire" && l.defaultVisible && l.features.length >= 1);
  }

  // 2 exile routes default ON + return_exiles default OFF
  const exAssyria = bundle.layers.find((l) => l.id === "exile_assyria");
  const exBabylon = bundle.layers.find((l) => l.id === "exile_babylon");
  const retExiles = bundle.layers.find((l) => l.id === "return_exiles");
  assert.ok(exAssyria && exAssyria.kind === "line" && exAssyria.role === "route" && exAssyria.defaultVisible);
  assert.ok(exBabylon && exBabylon.kind === "line" && exBabylon.role === "route" && exBabylon.defaultVisible);
  assert.ok(retExiles && retExiles.kind === "line" && retExiles.role === "route" && !retExiles.defaultVisible);

  // 7 Imperial & Biblical capitals (5-pointed stars)
  const capitals = bundle.layers.find((l) => l.id === "capitals");
  assert.ok(capitals && capitals.kind === "point" && capitals.role === "capital");
  assert.deepEqual(
    capitals.features.map((f) => f.id).sort(),
    ["babylon", "ecbatana", "jerusalem", "nineveh", "persepolis", "sebaste", "susa"],
  );

  // Default print-color render: 3 empires + 2 exile routes, return_exiles hidden, era overrides active
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('id="layer-empire_persia"'));
  assert.ok(colorEn.includes('id="layer-empire_assyria"'));
  assert.ok(colorEn.includes('id="layer-empire_babylon"'));
  assert.ok(colorEn.includes('id="layer-exile_assyria"') && colorEn.includes('stroke="#9e2a1c"') && colorEn.includes('stroke-dasharray="6 3"'));
  assert.ok(colorEn.includes('id="layer-exile_babylon"') && colorEn.includes('stroke="#68337a"') && colorEn.includes('stroke-dasharray="9 3 1.5 3"'));
  assert.ok(!colorEn.includes('id="layer-return_exiles"'), "return_exiles must default OFF");
  assert.ok(colorEn.includes(">Samaria</text>"), "sebaste must resolve as Samaria in ot-empires");
  assert.ok(colorEn.includes(">Great Sea</text>"), "mediterranean_sea must resolve as Great Sea");
  assert.ok(colorEn.includes(">Persepolis</text>") && colorEn.includes(">Ecbatana</text>") && colorEn.includes(">Thebes</text>"));

  // Arabic & Hebrew biblical era overrides
  const colorAr = renderSvg(bundle, ar, printColor, {}, en);
  assert.ok(colorAr.includes("أورشليم") && colorAr.includes("السامرة") && colorAr.includes("البحر الكبير"));
  assert.ok(colorAr.includes("أحمثا (إكباتانا)") && colorAr.includes("نو آمون (طيبة)") && colorAr.includes("برسبوليس"));
  const colorHe = renderSvg(bundle, he, printColor, {}, en);
  assert.ok(colorHe.includes("שומרון") && colorHe.includes("אחמתא") && colorHe.includes("נא אמון (תבאי)"));

  // Confirm earlier maps did NOT regress
  assert.ok(renderSvg(ntBundle, en, printColor).includes(">Sebaste</text>"));
  assert.ok(renderSvg(aneBundle, en, printColor).includes(">Salem (Jerusalem)</text>"));

  // 9-row legend height (214) across all 4 languages and both print themes
  for (const tr of [en, es, he, ar]) {
    for (const th of [printColor, printBw]) {
      const svg = renderSvg(bundle, tr, th, {}, en);
      const lg = svg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
      assert.ok(lg, `${tr._meta.lang}/${th.id}: missing legend rect`);
      assert.equal(Number(lg[1]), 214, `${tr._meta.lang}/${th.id}: 9-row legend height should be 214`);
    }
  }

  // Independent toggles: Persia-only + return_exiles ON
  const persiaReturn = new Set(
    bundle.layers
      .filter((l) => l.defaultVisible && !["empire_assyria", "empire_babylon", "exile_assyria", "exile_babylon"].includes(l.id))
      .map((l) => l.id),
  );
  persiaReturn.add("return_exiles");
  const svgReturn = renderSvg(bundle, en, printColor, { visibleLayers: persiaReturn });
  assert.ok(svgReturn.includes('id="layer-empire_persia"'));
  assert.ok(!svgReturn.includes('id="layer-empire_assyria"'));
  assert.ok(!svgReturn.includes('id="layer-empire_babylon"'));
  assert.ok(svgReturn.includes('id="layer-return_exiles"') && svgReturn.includes('stroke="#1b6b58"') && svgReturn.includes('stroke-dasharray="3 3.5"'));
});
```

### Step 5.2: Update Existing Theme Assertion & Add Flutter Smoke Paint Test (`packages/flutter_bible_maps/test/models_test.dart`)
1. In `packages/flutter_bible_maps/test/models_test.dart` (~lines 398–400), update the two placeholder `print-bw.json` empire assertions to match WP-1's tuned values:
   ```dart
   expect(bw.empireColors['empire_assyria']?.fill, const Color(0xFFB8B8B8));
   expect(bw.empireColors['empire_babylon']?.dash, [7.0, 3.5]);
   expect(bw.empireColors['empire_persia']?.opacity, 0.14);
   ```
2. Append a new test at the end of `packages/flutter_bible_maps/test/models_test.dart` loading `../../dist/bundles/ot-empires.bundle.json`, asserting:
   - `empire_persia`, `empire_assyria`, and `empire_babylon` each have `role == 'empire'` and `defaultVisible == true`, stacked in that order
   - `exile_assyria` and `exile_babylon` have `role == 'route'` and `defaultVisible == true`; `return_exiles` has `role == 'route'` and `defaultVisible == false`
   - `capitals` has `role == 'capital'` and `7` points
   - `printBw.routeDashes['exile_assyria'] == [6.0, 3.0]`, `printBw.routeDashes['exile_babylon'] == [9.0, 3.0, 1.5, 3.0]`, and `printBw.routeDashes['return_exiles'] == [3.0, 3.5]`
   - Smoke-painting across:
     - `en` + `printColor` (default layers — all 3 empires + 2 exile routes)
     - `en` + `printBw` (default layers)
     - `he` + `printColor` (RTL)
     - `ar` + `printBw` (RTL)
     - `en` + `printColor` with Persia-only + `return_exiles` toggled ON (Assyria, Babylon, and exile routes OFF).

### Step 5.3: Update `README.md` Status
Update the `## Status` section in `README.md` to add a bullet for **Phase 2.6 (`ot-empires`)**:
> - **Phase 2.6 complete (`ot-empires`):** Empires of the Old Testament (`1250 × 780`, Lydia/Sardis & Egypt/Thebes to Media/Ecbatana & Persis/Persepolis; offline Natural Earth BBOX expanded to `6°E–62°E`) with 3 independently toggleable nested empire polygon layers (`Persian Empire c. 500 BC`, `Assyrian Empire c. 665 BC`, `Babylonian Empire c. 560 BC`) styled with light fills and distinct dotted/solid/dashed borders, 7 Imperial & Biblical Capital 5-pointed star markers (`Jerusalem`, `Samaria`, `Nineveh`, `Babylon`, `Susa`, `Ecbatana`, `Persepolis`), toggleable directional `Assyrian Exile (722 BC)` and `Babylonian Exile (586 BC)` routes plus an optional interactive `Return from Exile (538–445 BC)` layer, OT era-specific naming (`Samaria`, `Great Sea`), and full 4-language / Flutter parity — completing the 6-map Phase 2 core regional atlas. See [docs/PHASE_2_6_DESIGN.md](docs/PHASE_2_6_DESIGN.md).

### Step 5.4: Mandatory Visual Verification Gate (DO NOT SKIP)
Visually inspect **all 5** of these rendered 300-DPI PNG files using `read_file` before committing:
1. `dist/png/ot-empires/print-color.en.png`
2. `dist/png/ot-empires/print-bw.en.png`
3. `dist/png/ot-empires/app-dark.en.png`
4. `dist/png/ot-empires/print-color.he.png`
5. `dist/png/ot-empires/print-color.ar.png`

Verify every single item on this checklist:
- [ ] Zero overlapping city, capital, region, or water labels in any of the 5 PNGs.
- [ ] Zero vertical coastline clip at the top-right corner (`57.4°E`, Caspian Sea & Persis/Persepolis framed cleanly with eastern Persia running off the neatline).
- [ ] All 3 nested empires (`Persian Empire` dotted green, `Assyrian Empire` solid rust, `Babylonian Empire` dashed steel-blue) are unmistakably distinguishable in both `print-color` and `print-bw` without muddying labels over Mesopotamia.
- [ ] All 7 capitals (`Jerusalem`, `Samaria`, `Nineveh`, `Babylon`, `Susa`, `Ecbatana`, `Persepolis`) render with crisp 5-pointed star markers and bold labels.
- [ ] Both default-ON directional exile routes (`Assyrian Exile (722 BC)` dashed crimson along the northern Samaria → Damascus → Haran → Gozan → Nineveh → Ecbatana arc; `Babylonian Exile (586 BC)` dash-dot purple along the Jerusalem → Riblah → Euphrates → Babylon → Nippur arc) have crisp chevrons, remain visually separated from each other and from solid black rivers in `print-bw`, and match the legend swatches identically.
- [ ] `return_exiles` is OFF on default print exports (not drawn in the 5 default PNGs) and renders cleanly when toggled ON interactively.
- [ ] Era-specific names render cleanly (`Samaria`, `Great Sea`; Hebrew `שומרון`, `אחמתא`, `נא אמון (תבאי)`, `הים הגדול`; Arabic `أورشليم`, `السامرة`, `أحمثا (إكباتانا)`, `نو آمون (طيبة)`, `البحر الكبير`).
- [ ] Legend (9 rows, height `214`, width `316`) and Scale Bar (`500 km` / `300 mi`) sit cleanly in the open Arabian Desert clear of the Red Sea coast, Persian Gulf coast, `Thebes`, and `Ur` across all 4 languages and themes.
- [ ] If ANY visual flaw is spotted, fix the specific coordinate/override, re-run `npm run build && npm run export:print -- --map ot-empires`, and re-inspect the affected PNG before committing.

### Final Verification Command Sequence
Run:
```bash
npm run build && npm run validate && npm run typecheck && npm test && npm run build:web
```
If Flutter SDK is available, also run:
```bash
cd packages/flutter_bible_maps && flutter analyze && flutter test
```
Confirm zero errors, check `git status` (verify no stray temporary files), and commit cleanly with:
```text
Phase 2.6: ot-empires map, nested empire overlays and exile routes
```
Then **STOP** and report the completed artifacts and PNG paths to the user for visual review before proceeding to Phase 3.
