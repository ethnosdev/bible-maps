# Phase 2.5 Implementation Specification: `ancient-near-east` (World of the Patriarchs) & Continuous Ancient Rivers

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-5** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every code edit, coordinate array, polygon ring, route polyline, color/dash token, translation entry, label override, QC check, and verification command is specified verbatim below.  
**Scope boundary:** This specification covers **Phase 2.5 (`ancient-near-east`)** plus the backwards-compatible restoration of Natural Earth 1:10m `Lake Centerline` channels for stripped modern reservoirs (`Firat`, `Al Furat`, `Murat`, `Nile`) in `scripts/fetch-physical.ts` (needed for unbroken Euphrates & Nile rivers here and in Phase 2.6 `ot-empires`) and `patriarchs_route` theme tokens. Zero schema, SVG renderer, Flutter renderer, or web-demo code changes are required. Once WP-5 and the Mandatory Visual Verification Gate pass, commit cleanly and **stop** for user review before starting Phase 2.6 (`ot-empires`).

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`). Every GeoJSON feature MUST carry an allowlisted `"source"` value (`"natural-earth-10m"`, `"nasadem-30m"`, `"wikidata-cc0"`, `"pd-pre1930"`, `"original-cc0"`).
2. **Zero New Dependencies:** Do not add any new packages to `package.json` or `packages/flutter_bible_maps/pubspec.yaml`.
3. **Zero Regressions on Existing Maps:** Do NOT modify `maps/nt-palestine.map.json`, `maps/pauls-journeys.map.json`, `maps/exodus.map.json`, `maps/twelve-tribes.map.json`, or `maps/monarchy.map.json`, and do NOT regress their layout, legend, era names, river IDs, or tests.
4. **File Size Budgets:** `dist/bundles/ancient-near-east.bundle.json` MUST be `< 150 KB` (expected `~70–76 KB`), and every `dist/svg/ancient-near-east/*.svg` MUST be `< 200 KB` (expected `~78–84 KB`).
5. **Cross-Platform Parity:** `ancient-near-east` consumes existing bundle & theme contracts (`role: "regions"` with `noInnerBorders: true`, `role: "route"` with `routeColors`/`routeDashes`, `legendItems`, era-specific `i18n` overrides) that are already mirrored identically in `scripts/lib/render.ts`, `packages/flutter_bible_maps/`, and `web-demo/`. Verify Flutter parity via `flutter analyze && flutter test`.
6. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Restore Continuous Ancient Rivers (`scripts/fetch-physical.ts`) & `patriarchs_route` Theme Tokens

### Why This Is Needed
1. **Unbroken Euphrates, Murat & Nile Rivers (Natural Earth Public Domain):** Natural Earth 1:10m splits rivers wherever modern dams/reservoirs exist (Keban, Karakaya, and Atatürk reservoirs on `Firat`; Lake Assad on `Al Furat`; Keban junction on `Murat`; Lake Nasser on `Nile`) and stores the submerged channel segments with `featurecla: "Lake Centerline"`. Because `scripts/fetch-physical.ts` stripped modern reservoirs from `lakes-ancient.geojson` and filtered `rivers-10m.geojson` to `featurecla === "River"` only, the Euphrates currently has 4 visible ~40–70 km gaps across Turkey and Syria. Restoring those 4 `Lake Centerline` features from the already-cached Natural Earth v5.1.2 GeoJSON—appended *after* existing `River` features with distinct `_centerline` IDs (`river_firat_centerline`, `river_al_furat_centerline`, `river_murat_centerline`, `river_nile_centerline`)—preserves 100% of existing river IDs (zero byte change on existing maps) while giving `ancient-near-east` and Phase 2.6 (`ot-empires`) seamless, continuous ancient rivers.
2. **`patriarchs_route` Theme Tokens:** Abraham's migration follows the Euphrates River from Ur to Haran and the Nile Delta to Memphis. Styling `patriarchs_route` with warm terracotta in color themes (`#a83318` / `#b8472a` / `#e07a5f`) and black (`#000000`) in `print-bw` combined with a crisp `"7 3.5"` dash pattern in all 4 themes keeps the migration unmistakably distinct from solid rivers (especially in `print-bw`), conveys approximate Bronze Age travel corridors, and matches the legend swatch identically across SVG and Flutter.

### Files to Edit
* `scripts/fetch-physical.ts`
* `data/physical/rivers-10m.geojson` *(regenerated deterministically via `npm run fetch:physical`)*
* `themes/print-color.json`
* `themes/app-light.json`
* `themes/app-dark.json`
* `themes/print-bw.json`

### Step 1.1: Restore Reservoir Channel Centerlines in `scripts/fetch-physical.ts`
Make these exact 3 updates in `scripts/fetch-physical.ts`:

1. **Add `RESTORED_RIVER_CENTERLINES` immediately after `MODERN_RESERVOIRS` (~line 53):**
   ```ts
   /**
    * Natural Earth `Lake Centerline` rivers whose modern reservoirs were stripped above.
    * Restoring their centerlines under `river_<slug>_centerline` IDs closes modern dam
    * gaps (Keban, Karakaya, Ataturk, Lake Assad, Lake Nasser) without altering existing
    * river IDs.
    */
   const RESTORED_RIVER_CENTERLINES = new Set(["firat", "al furat", "murat", "nile"]);
   ```

2. **Add an optional `appendExtra` hook on `Dataset` and populate it for `rivers-10m.geojson` (~lines 55–80):**
   In `interface Dataset`, add:
   ```ts
     /** Optional secondary filter whose matching features are appended after `keep` (preserves fallback indices). */
     appendExtra?: (props: Record<string, unknown>) => boolean;
   ```
   On the `ne_10m_rivers_lake_centerlines` entry in `DATASETS`, add `appendExtra`:
   ```ts
     {
       ne: "ne_10m_rivers_lake_centerlines",
       out: "rivers-10m.geojson",
       idPrefix: "river",
       // Drop modern canals (Suez, Ismailiya, ...), which postdate biblical times.
       keep: (p) => p.featurecla === "River" && !/canal|csatorna/i.test(String(p.name ?? "")),
       appendExtra: (p) =>
         p.featurecla === "Lake Centerline" &&
         RESTORED_RIVER_CENTERLINES.has(String(p.name ?? "").toLowerCase()),
     },
   ```
   And in `main()` right where `kept` is computed (~line 167), replace:
   ```ts
       const kept = ds.keep ? parsed.features.filter((f) => ds.keep!(f.properties ?? {})) : parsed.features;
   ```
   with:
   ```ts
       const primary = ds.keep ? parsed.features.filter((f) => ds.keep!(f.properties ?? {})) : parsed.features;
       const extra = ds.appendExtra ? parsed.features.filter((f) => ds.appendExtra!(f.properties ?? {})) : [];
       const kept = [...primary, ...extra];
   ```

3. **Suffix `_centerline` in `slimProps` (~line 129):**
   Replace:
   ```ts
     const props: Record<string, unknown> = {
       id: slug ? `${ds.idPrefix}_${slug}` : `${ds.idPrefix}_${index}`,
       source: SOURCE_TAG,
     };
   ```
   with:
   ```ts
     const suffix =
       ds.out === "rivers-10m.geojson" && p.featurecla === "Lake Centerline" ? "_centerline" : "";
     const props: Record<string, unknown> = {
       id: slug ? `${ds.idPrefix}_${slug}${suffix}` : `${ds.idPrefix}_${index}`,
       source: SOURCE_TAG,
     };
   ```

4. **Regenerate physical files offline from `.cache/natural-earth/`:**
   Run:
   ```bash
   npm run fetch:physical
   ```
   Verify `data/physical/rivers-10m.geojson` now includes the 4 new IDs (`river_nile_centerline`, `river_firat_centerline`, `river_al_furat_centerline`, `river_murat_centerline`) and `git diff data/physical/provenance.json` is empty (same cached Natural Earth v5.1.2 SHA-256 hashes).

### Step 1.2: Add `patriarchs_route` to All 4 Themes (`themes/*.json`)
Add `"patriarchs_route"` to both `"routeColors"` and `"routeDashes"` in each theme file (preserving all existing keys unchanged):

1. **`themes/print-color.json`**:
   - `"routeColors"`: add `"patriarchs_route": "#a83318"`
   - `"routeDashes"`: add `"patriarchs_route": "7 3.5"`

2. **`themes/app-light.json`**:
   - `"routeColors"`: add `"patriarchs_route": "#b8472a"`
   - `"routeDashes"`: add `"patriarchs_route": "7 3.5"`

3. **`themes/app-dark.json`**:
   - `"routeColors"`: add `"patriarchs_route": "#e07a5f"`
   - `"routeDashes"`: add `"patriarchs_route": "7 3.5"`

4. **`themes/print-bw.json`**:
   - `"routeColors"`: add `"patriarchs_route": "#000000"`
   - `"routeDashes"`: add `"patriarchs_route": "7 3.5"`

### Done Check (WP-1)
Run:
```bash
node -e 'const r = JSON.parse(require("fs").readFileSync("data/physical/rivers-10m.geojson","utf8")).features.map(f=>f.properties.id).filter(id=>id.endsWith("_centerline")); console.log("Centerlines:", r); if (r.length !== 4) process.exit(1);' && npm run typecheck && npm run build && npm run validate && npm test
```
Expected: prints the 4 `_centerline` IDs (`river_nile_centerline`, `river_firat_centerline`, `river_al_furat_centerline`, `river_murat_centerline`), all 5 existing maps build with all QC metrics `0`, `Validation passed`, and all existing tests pass.

---

## 2. WP-2: Canonical `ancient-near-east` Data (`data/places.geojson` & `data/eras/ancient-near-east/*.geojson`)

### Step 2.1: Reuse 19 Existing Features in `data/places.geojson`
Add `"ancient-near-east"` to the `"eras"` array of ONLY these 19 existing features in `data/places.geojson` (do NOT change their coordinates, categories, `importance`, or other properties):

*Egypt (2):*
1. `memphis`
2. `on_heliopolis`

*Canaan & Levant (10):*
3. `kadesh_barnea`
4. `beersheba`
5. `gaza`
6. `hebron`
7. `jerusalem` *(resolves as `Salem (Jerusalem)` in `ancient-near-east` via WP-3)*
8. `bethel`
9. `shechem`
10. `dan`
11. `sidon`
12. `damascus`

*Water labels (4):*
13. `mediterranean_sea` *(resolves as `Great Sea` in `ancient-near-east` via WP-3)*
14. `red_sea`
15. `nile_river`
16. `dead_sea` *(resolves as `Salt Sea` in `ancient-near-east` via WP-3)*

*Region labels (3):*
17. `aegyptus`
18. `canaan`
19. `cyprus`

### Step 2.2: Append 34 New Features to `data/places.geojson`
Append these exact 34 features (23 settlements/sites/mountains + 5 water labels + 6 region labels) to the `"features"` array of `data/places.geojson`. Every settlement/site/mountain coordinate has been mathematically verified on simplified Natural Earth 1:10m land (`underwater = 0`):

```json
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [46.1031, 30.9628] },
      "properties": { "id": "ur", "wikidata_qid": "Q5699", "category": "city", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell el-Muqayyar; Ur of the Chaldeans, homeland of Abraham (Gen 11:28, 31)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [45.9961, 30.8158] },
      "properties": { "id": "eridu", "wikidata_qid": "Q211820", "category": "site", "importance": 3, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell Abu Shahrain; earliest Sumerian city near Ur in southern Mesopotamia." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [45.6361, 31.3222] },
      "properties": { "id": "uruk", "wikidata_qid": "Q168497", "category": "city", "importance": 2, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Warka; biblical Erech in Shinar (Gen 10:10)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [45.2308, 32.1261] },
      "properties": { "id": "nippur", "wikidata_qid": "Q217120", "category": "city", "importance": 3, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Nuffar; ancient Sumerian and Babylonian religious center on the Euphrates plain." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [44.4208, 32.5422] },
      "properties": { "id": "babylon", "wikidata_qid": "Q5684", "category": "city", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Babel / Babylon on the Euphrates (Gen 10:10; 11:9)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [48.2575, 32.1892] },
      "properties": { "id": "susa", "wikidata_qid": "Q180773", "category": "city", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Shushan; ancient capital of Elam (Gen 14:1; Neh 1:1; Esth 1:2)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [43.2606, 35.4561] },
      "properties": { "id": "asshur", "wikidata_qid": "Q190150", "category": "city", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Qal'at Sherqat; ancient capital of Assyria on the Tigris (Gen 2:14; 10:11)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [43.1528, 36.3594] },
      "properties": { "id": "nineveh", "wikidata_qid": "Q5680", "category": "city", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Kuyunjik / Mosul; great Assyrian city on the Tigris (Gen 10:11; Jonah 1:2)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [44.2547, 35.3672] },
      "properties": { "id": "nuzi", "wikidata_qid": "Q674775", "category": "town", "importance": 3, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Yorghan Tepe; Bronze Age Hurrian archive illuminating patriarchal legal customs." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [40.89, 34.5494] },
      "properties": { "id": "mari", "wikidata_qid": "Q244762", "category": "city", "importance": 2, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell Hariri; major Middle Bronze Age Amorite kingdom and archive on the Euphrates." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [39.0314, 36.86] },
      "properties": { "id": "haran", "wikidata_qid": "Q199547", "category": "city", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Harran; Terah's, Abraham's, and Laban's city in Paddan-aram (Gen 11:31; 27:43)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [38.015, 36.8286] },
      "properties": { "id": "carchemish", "wikidata_qid": "Q281622", "category": "city", "importance": 2, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Jerablus; strategic Euphrates crossing between Mesopotamia and Syria (Isa 10:9)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [37.1631, 36.2022] },
      "properties": { "id": "aleppo", "wikidata_qid": "Q41183", "category": "city", "importance": 2, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Halab (Yamhad); major Amorite kingdom capital of northern Syria." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.7986, 35.7981] },
      "properties": { "id": "ebla", "wikidata_qid": "Q5749", "category": "town", "importance": 3, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell Mardikh; Bronze Age Syrian city-state and royal archive." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.7856, 35.6019] },
      "properties": { "id": "ugarit", "wikidata_qid": "Q191369", "category": "city", "importance": 2, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Ras Shamra; major Bronze Age Levantine port and Canaanite alphabetic archive." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [38.2686, 34.5503] },
      "properties": { "id": "tadmor", "wikidata_qid": "Q5747", "category": "town", "importance": 3, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Palmyra; ancient desert oasis linking the Euphrates and Damascus." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.5206, 34.5578] },
      "properties": { "id": "qadesh_orontes", "wikidata_qid": "Q501007", "category": "town", "importance": 3, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell Nebi Mend; strategic Bronze Age city on the Orontes valley highway." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.68, 34.1208] },
      "properties": { "id": "byblos", "wikidata_qid": "Q173532", "category": "city", "importance": 2, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Gebal (Byblos); ancient Phoenician port trading cedar with Egypt (Ezek 27:9)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.6153, 40.0197] },
      "properties": { "id": "hattusa", "wikidata_qid": "Q189522", "category": "city", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Bogazkale; capital of the Hittite kingdom (Hatti; cf. Gen 23)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.6347, 38.8503] },
      "properties": { "id": "kanesh", "wikidata_qid": "Q674772", "category": "town", "importance": 3, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Kultepe; Old Assyrian trade colony (karum) in central Anatolia." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [44.2991, 39.7019] },
      "properties": { "id": "mount_ararat", "wikidata_qid": "Q72303", "category": "mountain", "importance": 1, "eras": ["ancient-near-east"], "confidence": "traditional", "source": "wikidata-cc0", "notes": "Traditional peak associated with the mountains of Ararat (Gen 8:4)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.53, 31.18] },
      "properties": { "id": "sodom", "wikidata_qid": "Q164964", "category": "site", "importance": 2, "eras": ["ancient-near-east"], "confidence": "disputed", "source": "original-cc0", "notes": "Cities of the Plain (Gen 13:12; 19:24); traditional southern Dead Sea site, location debated." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [31.88, 30.9767] },
      "properties": { "id": "zoan", "wikidata_qid": "Q244323", "category": "city", "importance": 2, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tanis; ancient eastern Nile Delta city near Goshen (Num 13:22; Ps 78:12)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [42.1, 33.9] },
      "properties": { "id": "euphrates_river", "wikidata_qid": "Q34589", "category": "water_label", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [44.2, 34.2] },
      "properties": { "id": "tigris_river", "wikidata_qid": "Q35591", "category": "water_label", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [49.4, 28.8] },
      "properties": { "id": "persian_gulf", "wikidata_qid": "Q34675", "category": "water_label", "importance": 1, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [42.95, 38.62] },
      "properties": { "id": "lake_van", "wikidata_qid": "Q126307", "category": "water_label", "importance": 3, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [45.45, 37.7] },
      "properties": { "id": "lake_urmia", "wikidata_qid": "Q199551", "category": "water_label", "importance": 3, "eras": ["ancient-near-east"], "confidence": "high", "source": "wikidata-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.4, 39.2] },
      "properties": { "id": "hatti", "category": "region_label", "importance": 1, "eras": ["ancient-near-east"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [39.0, 35.6] },
      "properties": { "id": "paddan_aram", "category": "region_label", "importance": 1, "eras": ["ancient-near-east"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [43.3, 36.0] },
      "properties": { "id": "assyria", "category": "region_label", "importance": 1, "eras": ["ancient-near-east"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [45.0, 32.0] },
      "properties": { "id": "babylonia", "category": "region_label", "importance": 1, "eras": ["ancient-near-east"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [48.7, 32.7] },
      "properties": { "id": "elam", "category": "region_label", "importance": 1, "eras": ["ancient-near-east"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [39.6, 32.1] },
      "properties": { "id": "syrian_desert", "category": "region_label", "importance": 2, "eras": ["ancient-near-east"], "confidence": "high", "source": "original-cc0" }
    }
```

### Step 2.3: Create `data/eras/ancient-near-east/regions.geojson`
Create `data/eras/ancient-near-east/regions.geojson` verbatim with these 7 mathematically verified, non-overlapping Middle Bronze Age cultural regions (`aegyptus`, `canaan`, `paddan_aram`, `hatti`, `assyria`, `babylonia`, `elam`). Leaving the Syrian Desert, Arabian Desert, Sinai, and Zagros/Armenian highlands unshaded neutral parchment makes the Fertile Crescent arc stand out naturally without anachronistic political borders (`noInnerBorders: true`, `regionOverlaps = 0`, `regionOutside = 0`):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "id": "aegyptus", "fill_index": 1, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[28.2,31.9],[30.2,31.9],[32.4,31.8],[32.6,30.8],[32.5,29.8],[32.4,28.6],[32.3,27.6],[32.2,26.6],[29.4,26.6],[29.5,27.8],[29.5,29.0],[29.2,30.0],[28.6,30.9],[28.2,31.9]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "canaan", "fill_index": 2, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[33.8,34.4],[35.4,34.4],[36.0,34.4],[36.05,33.8],[36.0,33.3],[35.95,32.6],[35.95,31.8],[35.85,31.0],[35.3,30.7],[34.6,30.65],[34.1,30.9],[33.8,31.6],[33.8,34.4]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "paddan_aram", "fill_index": 4, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.2,36.4],[35.8,37.0],[36.6,37.4],[37.8,37.65],[39.2,37.65],[40.5,37.5],[41.7,37.25],[42.05,36.4],[42.1,35.4],[41.9,34.1],[40.6,34.0],[39.6,34.4],[38.7,34.8],[37.9,34.1],[37.2,33.5],[36.5,33.1],[36.0,33.3],[36.05,33.8],[36.0,34.4],[35.4,34.4],[35.2,36.4]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "hatti", "fill_index": 3, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[31.0,41.4],[34.5,41.5],[38.0,41.3],[38.4,40.2],[38.5,39.2],[38.2,38.3],[37.8,37.65],[36.6,37.4],[35.5,37.1],[34.3,36.9],[33.0,37.0],[31.8,37.4],[31.0,38.2],[30.7,39.5],[31.0,41.4]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "assyria", "fill_index": 0, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[41.7,37.25],[42.8,37.5],[43.8,37.4],[44.8,36.8],[45.4,35.8],[45.6,34.6],[44.6,34.0],[43.4,33.95],[42.4,34.05],[41.9,34.1],[42.1,35.4],[42.05,36.4],[41.7,37.25]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "babylonia", "fill_index": 5, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[41.9,34.1],[42.4,34.05],[43.4,33.95],[44.6,34.0],[45.6,34.6],[46.2,34.1],[46.5,33.4],[46.9,32.5],[47.3,31.6],[47.8,30.8],[48.6,29.8],[47.6,29.5],[46.4,29.8],[45.2,30.4],[44.1,31.2],[43.1,32.2],[42.2,33.2],[41.9,34.1]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "elam", "fill_index": 7, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[46.5,33.4],[47.4,34.0],[48.6,34.1],[49.8,33.6],[50.7,32.6],[51.3,31.4],[51.3,29.6],[49.8,29.6],[48.6,29.8],[47.8,30.8],[47.3,31.6],[46.9,32.5],[46.5,33.4]]]
      }
    }
  ]
}
```

### Step 2.4: Create `data/eras/ancient-near-east/routes.geojson`
Create `data/eras/ancient-near-east/routes.geojson` verbatim with Abraham's 3-leg migration across the Fertile Crescent (Gen 11:31–12:10 — Ur → Haran, Haran → Canaan, Canaan → Egypt; smoothed and snapped cleanly to anchor cities during compilation):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "id": "abraham_ur_haran", "group": "patriarchs_route", "direction": "forward", "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [46.1031, 30.9628],
          [45.6361, 31.3222],
          [45.2308, 32.1261],
          [44.4208, 32.5422],
          [43.45, 33.35],
          [42.25, 34.15],
          [40.89, 34.5494],
          [40.15, 35.38],
          [39.42, 36.12],
          [39.0314, 36.86]
        ]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "abraham_haran_canaan", "group": "patriarchs_route", "direction": "forward", "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [39.0314, 36.86],
          [38.015, 36.8286],
          [37.1631, 36.2022],
          [36.7986, 35.7981],
          [36.5206, 34.5578],
          [36.2919, 33.5131],
          [35.6522, 33.2489],
          [35.2819, 32.2136],
          [35.2217, 31.9306],
          [35.0986, 31.535],
          [34.7867, 31.2522]
        ]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "abraham_canaan_egypt", "group": "patriarchs_route", "direction": "forward", "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [34.7867, 31.2522],
          [34.4597, 31.5075],
          [33.75, 31.12],
          [32.85, 31.04],
          [31.88, 30.9767],
          [31.3075, 30.1294],
          [31.2508, 29.8447]
        ]
      }
    }
  ]
}
```

### Done Check (WP-2)
Run:
```bash
node -e 'for (const f of ["data/places.geojson","data/eras/ancient-near-east/regions.geojson","data/eras/ancient-near-east/routes.geojson"]) { const j = JSON.parse(require("fs").readFileSync(f,"utf8")); console.log(f, j.features.length, "features"); }'
```
Expected: prints `data/places.geojson 247 features`, `data/eras/ancient-near-east/regions.geojson 7 features`, `data/eras/ancient-near-east/routes.geojson 3 features`.

---

## 3. WP-3: Decoupled 4-Language Translations (`i18n/{en,es,he,ar}.json`)

In each of the 4 files:
1. Update the existing reused entries listed under **Replace existing `places.*`** so they carry `"ancient-near-east"` era overrides while preserving ALL existing defaults and era overrides (`nt-palestine`, `exodus`, `twelve-tribes`, `monarchy`).
2. Add the exact new keys below to `"maps"`, `"places"`, `"regions"`, and `"ui"`. Do NOT modify any other existing keys.

### Step 3.1: `i18n/en.json`
- **`maps`**:
  ```json
  "ancient-near-east": { "title": "World of the Patriarchs" }
  ```
- **Replace existing `places.*`** (3 entries):
  ```json
  "jerusalem": { "default": "Jerusalem", "eras": { "twelve-tribes": "Jebus (Jerusalem)", "ancient-near-east": "Salem (Jerusalem)" } },
  "dead_sea": { "default": "Dead Sea", "eras": { "twelve-tribes": "Salt Sea", "monarchy": "Salt Sea", "ancient-near-east": "Salt Sea" } },
  "mediterranean_sea": { "default": "Mediterranean Sea", "eras": { "twelve-tribes": "Great Sea", "monarchy": "Great Sea", "ancient-near-east": "Great Sea" } }
  ```
- **Append to `places`** (28 new keys):
  ```json
  "ur": "Ur",
  "eridu": "Eridu",
  "uruk": "Uruk (Erech)",
  "nippur": "Nippur",
  "babylon": "Babylon",
  "susa": "Susa",
  "asshur": "Asshur",
  "nineveh": "Nineveh",
  "nuzi": "Nuzi",
  "mari": "Mari",
  "haran": "Haran",
  "carchemish": "Carchemish",
  "aleppo": "Aleppo",
  "ebla": "Ebla",
  "ugarit": "Ugarit",
  "tadmor": "Tadmor",
  "qadesh_orontes": "Qadesh",
  "byblos": "Byblos",
  "hattusa": "Hattusa",
  "kanesh": "Kanesh",
  "mount_ararat": "Mount Ararat",
  "sodom": "Sodom",
  "zoan": "Zoan",
  "euphrates_river": "Euphrates River",
  "tigris_river": "Tigris River",
  "persian_gulf": "Persian Gulf",
  "lake_van": "Lake Van",
  "lake_urmia": "Lake Urmia"
  ```
- **Append to `regions`** (6 new keys):
  ```json
  "hatti": "Hatti",
  "paddan_aram": "Paddan-aram",
  "assyria": "Assyria",
  "babylonia": "Babylonia",
  "elam": "Elam",
  "syrian_desert": "Syrian Desert"
  ```
- **Append to `ui`** (2 new keys):
  ```json
  "layer_patriarchs_route": "Abraham's Migration",
  "legend_patriarchs_route": "Abraham's migration (Gen 11–12)"
  ```

### Step 3.2: `i18n/es.json`
- **`maps`**:
  ```json
  "ancient-near-east": { "title": "El mundo de los patriarcas" }
  ```
- **Replace existing `places.*`** (3 entries):
  ```json
  "jerusalem": { "default": "Jerusalén", "eras": { "twelve-tribes": "Jebús (Jerusalén)", "ancient-near-east": "Salem (Jerusalén)" } },
  "dead_sea": { "default": "Mar Muerto", "eras": { "twelve-tribes": "Mar Salado", "monarchy": "Mar Salado", "ancient-near-east": "Mar Salado" } },
  "mediterranean_sea": { "default": "Mar Mediterráneo", "eras": { "twelve-tribes": "Mar Grande", "monarchy": "Mar Grande", "ancient-near-east": "Mar Grande" } }
  ```
- **Append to `places`** (28 new keys):
  ```json
  "ur": "Ur",
  "eridu": "Eridu",
  "uruk": "Uruk (Erec)",
  "nippur": "Nipur",
  "babylon": "Babilonia",
  "susa": "Susa",
  "asshur": "Asur",
  "nineveh": "Nínive",
  "nuzi": "Nuzi",
  "mari": "Mari",
  "haran": "Harán",
  "carchemish": "Carquemis",
  "aleppo": "Alepo",
  "ebla": "Ebla",
  "ugarit": "Ugarit",
  "tadmor": "Tadmor",
  "qadesh_orontes": "Cades",
  "byblos": "Biblos",
  "hattusa": "Hatusa",
  "kanesh": "Kanesh",
  "mount_ararat": "Monte Ararat",
  "sodom": "Sodoma",
  "zoan": "Zoán",
  "euphrates_river": "Río Éufrates",
  "tigris_river": "Río Tigris",
  "persian_gulf": "Golfo Pérsico",
  "lake_van": "Lago Van",
  "lake_urmia": "Lago Urmía"
  ```
- **Append to `regions`** (6 new keys):
  ```json
  "hatti": "Hatti",
  "paddan_aram": "Padán-aram",
  "assyria": "Asiria",
  "babylonia": "Babilonia",
  "elam": "Elam",
  "syrian_desert": "Desierto de Siria"
  ```
- **Append to `ui`** (2 new keys):
  ```json
  "layer_patriarchs_route": "Migración de Abraham",
  "legend_patriarchs_route": "Migración de Abraham (Gn 11–12)"
  ```

### Step 3.3: `i18n/he.json`
- **`maps`**:
  ```json
  "ancient-near-east": { "title": "עולם האבות" }
  ```
- **Replace existing `places.*`** (2 entries — `dead_sea` and `hebron` already use biblical Hebrew defaults):
  ```json
  "jerusalem": { "default": "ירושלים", "eras": { "twelve-tribes": "יבוס (ירושלים)", "ancient-near-east": "שלם (ירושלים)" } },
  "mediterranean_sea": { "default": "הים התיכון", "eras": { "twelve-tribes": "הים הגדול", "monarchy": "הים הגדול", "ancient-near-east": "הים הגדול" } }
  ```
- **Append to `places`** (28 new keys):
  ```json
  "ur": "אור כשדים",
  "eridu": "ארידו",
  "uruk": "ארך (אורוכ)",
  "nippur": "ניפור",
  "babylon": "בבל",
  "susa": "שושן",
  "asshur": "אשור",
  "nineveh": "נינווה",
  "nuzi": "נוזי",
  "mari": "מארי",
  "haran": "חרן",
  "carchemish": "כרכמיש",
  "aleppo": "חלב",
  "ebla": "אבלה",
  "ugarit": "אוגרית",
  "tadmor": "תדמור",
  "qadesh_orontes": "קדש",
  "byblos": "גבל",
  "hattusa": "חתושה",
  "kanesh": "כנש",
  "mount_ararat": "הר אררט",
  "sodom": "סדום",
  "zoan": "צוען",
  "euphrates_river": "נהר פרת",
  "tigris_river": "נהר חידקל",
  "persian_gulf": "המפרץ הפרסי",
  "lake_van": "ימת ואן",
  "lake_urmia": "ימת אורמיה"
  ```
- **Append to `regions`** (6 new keys):
  ```json
  "hatti": "חתי",
  "paddan_aram": "פדן ארם",
  "assyria": "אשור",
  "babylonia": "בבל",
  "elam": "עילם",
  "syrian_desert": "המדבר הסורי"
  ```
- **Append to `ui`** (2 new keys):
  ```json
  "layer_patriarchs_route": "מסע אברהם",
  "legend_patriarchs_route": "מסע אברהם (בראשית י״א–י״ב)"
  ```

### Step 3.4: `i18n/ar.json`
- **`maps`**:
  ```json
  "ancient-near-east": { "title": "عالم الآباء البطاركة" }
  ```
- **Replace existing `places.*`** (4 entries — preserve ALL existing `"nt-palestine"`, `"twelve-tribes"`, and `"monarchy"` overrides!):
  ```json
  "jerusalem": { "default": "القدس", "eras": { "nt-palestine": "أورشليم", "twelve-tribes": "يبوس (أورشليم)", "monarchy": "أورشليم", "ancient-near-east": "سالم (أورشليم)" } },
  "hebron": { "default": "الخليل", "eras": { "nt-palestine": "حبرون", "twelve-tribes": "حبرون", "monarchy": "حبرون", "ancient-near-east": "حبرون" } },
  "dead_sea": { "default": "البحر الميت", "eras": { "twelve-tribes": "بحر الملح", "monarchy": "بحر الملح", "ancient-near-east": "بحر الملح" } },
  "mediterranean_sea": { "default": "البحر الأبيض المتوسط", "eras": { "twelve-tribes": "البحر الكبير", "monarchy": "البحر الكبير", "ancient-near-east": "البحر الكبير" } }
  ```
- **Append to `places`** (28 new keys):
  ```json
  "ur": "أور الكلدانيين",
  "eridu": "إريدو",
  "uruk": "أوروك (أرك)",
  "nippur": "نيبور",
  "babylon": "بابل",
  "susa": "شوشن",
  "asshur": "آشور",
  "nineveh": "نينوى",
  "nuzi": "نوزي",
  "mari": "ماري",
  "haran": "حاران",
  "carchemish": "كركميش",
  "aleppo": "حلب",
  "ebla": "إبلا",
  "ugarit": "أوغاريت",
  "tadmor": "تدمر",
  "qadesh_orontes": "قادش",
  "byblos": "جبيل",
  "hattusa": "خاتوشا",
  "kanesh": "كانيش",
  "mount_ararat": "جبل أراراط",
  "sodom": "سدوم",
  "zoan": "صوعن",
  "euphrates_river": "نهر الفرات",
  "tigris_river": "نهر دجلة",
  "persian_gulf": "الخليج الفارسي",
  "lake_van": "بحيرة وان",
  "lake_urmia": "بحيرة أرومية"
  ```
- **Append to `regions`** (6 new keys):
  ```json
  "hatti": "حاتي",
  "paddan_aram": "فدان أرام",
  "assyria": "آشور",
  "babylonia": "بابل",
  "elam": "عيلام",
  "syrian_desert": "بادية الشام"
  ```
- **Append to `ui`** (2 new keys):
  ```json
  "layer_patriarchs_route": "هجرة إبراهيم",
  "legend_patriarchs_route": "هجرة إبراهيم (تك ١١–١٢)"
  ```

### Done Check (WP-3)
Run:
```bash
npm run validate
```
Expected: `Validation passed` with exit code `0` (verifying 100% key parity across `en`, `es`, `he`, `ar`).

---

## 4. WP-4: `maps/ancient-near-east.map.json`, Bundle Compilation & Print Exports

### Step 4.1: Create `maps/ancient-near-east.map.json`
Create `maps/ancient-near-east.map.json` verbatim. Every cultural region, restored river channel, lake filter, Abraham migration leg, legend item, furniture coordinate, and label override has been mathematically and visually verified across all 4 languages (`collisions = 0`, `allVariantCollisions = 0`, `underwater = 0`, `offshoreRiverEnds = 0`, `regionOverlaps = 0`, `regionOutside = 0`):

```json
{
  "id": "ancient-near-east",
  "era": "ancient-near-east",
  "viewport": {
    "width": 1250,
    "height": 800
  },
  "bounds": {
    "west": 28.0,
    "east": 51.0,
    "south": 27.3,
    "north": 40.6
  },
  "projection": {
    "type": "conicConformal",
    "parallels": [31, 38],
    "rotate": [-39.5, 0]
  },
  "simplification": {
    "coastline_percent": 20,
    "rivers_percent": 20,
    "lakes_percent": 25,
    "borders_percent": 20,
    "smooth_coastline": false
  },
  "typography": {
    "place": {
      "1": 13,
      "2": 11.5,
      "3": 10.5
    },
    "region": 12.5,
    "water": 12.5,
    "marker": {
      "1": 4.5,
      "2": 3.5,
      "3": 2.6
    }
  },
  "qc": {
    "requireFullRegionCoverage": false,
    "checkRegionOverlaps": true,
    "checkRegionLabelContainment": true,
    "regionLabelAllowOffshoreIds": ["cyprus", "canaan"],
    "checkOffshoreRiverEnds": true,
    "clipRiversToLand": true
  },
  "legendItems": [
    { "key": "legend_city", "symbol": "city" },
    { "key": "legend_town", "symbol": "town" },
    { "key": "legend_site", "symbol": "site" },
    { "key": "legend_mountain", "symbol": "mountain" },
    { "key": "legend_uncertain", "symbol": "uncertain" },
    { "key": "legend_river", "symbol": "river" },
    { "key": "legend_patriarchs_route", "symbol": "route", "group": "patriarchs_route", "direction": "forward" }
  ],
  "layers": [
    { "id": "water_bg", "type": "background", "defaultVisible": true },
    { "id": "land", "type": "polygon", "source": "physical/land-10m.geojson", "defaultVisible": true },
    { "id": "terrain", "type": "polygon", "source": null, "defaultVisible": false, "future": true },
    {
      "id": "regions",
      "type": "polygon",
      "role": "regions",
      "source": "eras/ancient-near-east/regions.geojson",
      "clipToLand": true,
      "noInnerBorders": true,
      "defaultVisible": true
    },
    {
      "id": "rivers",
      "type": "line",
      "source": "physical/rivers-10m.geojson",
      "filter": {
        "includeIds": [
          "river_nile",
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
          "river_ceyhan"
        ]
      },
      "defaultVisible": true
    },
    {
      "id": "water",
      "type": "polygon",
      "source": "physical/lakes-ancient.geojson",
      "filter": {
        "includeIds": ["lake_dead_sea", "lake_sea_of_galilee", "lake_tuz", "lake_van", "lake_urmia"]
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
      "id": "patriarchs_route",
      "type": "line",
      "role": "route",
      "source": "eras/ancient-near-east/routes.geojson",
      "smooth": true,
      "snapToPlaces": true,
      "defaultVisible": true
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
      "filter": { "categories": ["city", "town", "mountain", "site"], "minImportance": 3 },
      "defaultVisible": true
    },
    {
      "id": "major_places",
      "type": "point",
      "source": "places.geojson",
      "filter": { "categories": ["city", "town", "mountain", "site"], "maxImportance": 2 },
      "defaultVisible": true
    }
  ],
  "defaultVariants": {},
  "labelOverrides": {
    "mediterranean_sea": { "anchor": "center", "dx": -210, "dy": -66 },
    "red_sea": { "anchor": "center", "dx": -28, "dy": -46, "rotation": 52 },
    "persian_gulf": { "anchor": "center", "dx": 12, "dy": 2, "twoLine": true },
    "nile_river": { "anchor": "center", "dx": 16, "dy": 44, "rotation": -84 },
    "euphrates_river": { "anchor": "center", "dx": -24, "dy": 18, "rotation": 36 },
    "tigris_river": { "anchor": "center", "dx": 14, "dy": -12, "rotation": 54 },
    "dead_sea": { "anchor": "left", "dx": 16, "dy": 8 },
    "lake_van": { "anchor": "center", "dx": 0, "dy": -24 },
    "lake_urmia": { "anchor": "left", "dx": 26, "dy": 4 },
    "aegyptus": { "anchor": "center", "dx": 26, "dy": 82 },
    "canaan": { "anchor": "center", "dx": -90, "dy": -22, "rotation": -66 },
    "cyprus": { "anchor": "center", "dx": 6, "dy": 28 },
    "hatti": { "anchor": "center", "dx": -24, "dy": 48 },
    "paddan_aram": { "anchor": "center", "dx": 92, "dy": -28 },
    "assyria": { "anchor": "center", "dx": 44, "dy": -18 },
    "babylonia": { "anchor": "center", "dx": 34, "dy": -52 },
    "elam": { "anchor": "center", "dx": 28, "dy": -46 },
    "syrian_desert": { "anchor": "center", "dx": 22, "dy": 34, "twoLine": true },
    "memphis": { "anchor": "right", "dx": -9, "dy": 6 },
    "on_heliopolis": { "anchor": "left", "dx": 8, "dy": 6 },
    "zoan": { "anchor": "left", "dx": 6, "dy": -6 },
    "kadesh_barnea": { "anchor": "right", "dx": -9, "dy": 8 },
    "beersheba": { "anchor": "right", "dx": -8, "dy": 12 },
    "gaza": { "anchor": "right", "dx": -10, "dy": 6 },
    "hebron": { "anchor": "right", "dx": -8, "dy": -9 },
    "sodom": { "anchor": "left", "dx": 8, "dy": 10 },
    "jerusalem": { "anchor": "left", "dx": 9, "dy": -4 },
    "bethel": { "anchor": "right", "dx": -9, "dy": -5 },
    "shechem": { "anchor": "right", "dx": -9, "dy": -6 },
    "dan": { "anchor": "right", "dx": -9, "dy": 2 },
    "sidon": { "anchor": "right", "dx": -8, "dy": -4 },
    "byblos": { "anchor": "right", "dx": -8, "dy": 4 },
    "damascus": { "anchor": "left", "dx": 9, "dy": 4 },
    "qadesh_orontes": { "anchor": "left", "dx": 8, "dy": 4 },
    "ugarit": { "anchor": "right", "dx": -8, "dy": 4 },
    "ebla": { "anchor": "left", "dx": 8, "dy": 6 },
    "aleppo": { "anchor": "right", "dx": -8, "dy": -4 },
    "carchemish": { "anchor": "right", "dx": -8, "dy": -4 },
    "haran": { "anchor": "left", "dx": 9, "dy": -4 },
    "tadmor": { "anchor": "center", "dx": 0, "dy": 16 },
    "hattusa": { "anchor": "left", "dx": 9, "dy": 4 },
    "kanesh": { "anchor": "left", "dx": 8, "dy": 4 },
    "mount_ararat": { "anchor": "left", "dx": 11, "dy": 4 },
    "mari": { "anchor": "right", "dx": -8, "dy": 6 },
    "nineveh": { "anchor": "right", "dx": -9, "dy": -4 },
    "asshur": { "anchor": "right", "dx": -9, "dy": 4 },
    "nuzi": { "anchor": "left", "dx": 8, "dy": 4 },
    "babylon": { "anchor": "right", "dx": -9, "dy": 6 },
    "nippur": { "anchor": "left", "dx": 8, "dy": 4 },
    "uruk": { "anchor": "right", "dx": -8, "dy": 4 },
    "ur": { "anchor": "left", "dx": 9, "dy": -3 },
    "eridu": { "anchor": "left", "dx": 8, "dy": 12 },
    "susa": { "anchor": "left", "dx": 9, "dy": 4 }
  },
  "furniture": {
    "title": { "x": 38, "y": 54 },
    "northArrow": { "x": 1188, "y": 86 },
    "scaleBar": { "x": 432, "y": 730, "kmChoices": [100, 200, 300, 400, 500] },
    "legend": { "x": 668, "y": 586, "width": 286, "height": 178 }
  }
}
```

### Done Check (WP-4)
Run:
```bash
npm run build && npm run validate && npm run export:print -- --map ancient-near-east
```
Expected:
- `ancient-near-east` build output reports:
  - `collisions: 0; all-variant collisions: 0; underwater: 0`
  - `roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0; regionOutside=0`
  - `dist/bundles/ancient-near-east.bundle.json` is `< 150 KB` (expected `~70–76 KB`).
- All 5 existing maps (`nt-palestine`, `pauls-journeys`, `exodus`, `twelve-tribes`, `monarchy`) also build cleanly with all QC metrics `0`.
- `npm run validate` passes with exit code `0`.
- `export:print` writes all 16 PNGs (`dist/png/ancient-near-east/*.png`, 300 DPI) and 16 PDFs (`dist/pdf/ancient-near-east/*.pdf`).

---

## 5. WP-5: Regression Tests, Flutter Parity, Docs & Mandatory Visual Verification Gate

### Step 5.1: Add Unit Tests in `scripts/lib/render.test.ts`
Append the following test at the end of `scripts/lib/render.test.ts`:

```ts
test("Phase 2.5: ancient-near-east renders 7 borderless cultural regions, continuous Euphrates centerlines, toggleable Abraham migration route, and era overrides across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/ancient-near-east.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const tribesBundle = Bundle.parse(loadJson("dist/bundles/twelve-tribes.bundle.json"));
  const monarchyBundle = Bundle.parse(loadJson("dist/bundles/monarchy.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1250);
  assert.equal(bundle.viewport.height, 800);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 7);

  // 7 soft borderless cultural regions (noInnerBorders: true)
  const regions = bundle.layers.find((l) => l.id === "regions");
  assert.ok(regions && regions.kind === "polygon" && regions.features.length === 7);
  assert.equal(regions.innerBorders, undefined, "ancient-near-east cultural regions must omit inner borders");

  // Restored continuous Euphrates/Murat reservoir centerlines present in rivers layer
  const rivers = bundle.layers.find((l) => l.id === "rivers");
  assert.ok(rivers && rivers.kind === "line");
  const riverIds = new Set(rivers.features.map((f) => f.id));
  assert.ok(riverIds.has("river_firat_centerline"), "Upper Euphrates dam centerlines must be included");
  assert.ok(riverIds.has("river_al_furat_centerline"), "Lake Assad dam centerline must be included");
  assert.ok(riverIds.has("river_tigris") && riverIds.has("river_euphrates") && riverIds.has("river_nile"));

  // Abraham's 3-leg migration route
  const route = bundle.layers.find((l) => l.id === "patriarchs_route");
  assert.ok(route && route.kind === "line" && route.role === "route" && route.defaultVisible);
  assert.deepEqual(
    route.features.map((f) => f.id).sort(),
    ["abraham_canaan_egypt", "abraham_haran_canaan", "abraham_ur_haran"],
  );

  // Era-specific naming, dashed route styling, and uncertain sites on print-color
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('id="layer-patriarchs_route"'));
  assert.ok(colorEn.includes('stroke="#a83318"') && colorEn.includes('stroke-dasharray="7 3.5"'));
  assert.ok(colorEn.includes(">Salem (Jerusalem)</text>"), "jerusalem must resolve as Salem (Jerusalem)");
  assert.ok(colorEn.includes(">Salt Sea</text>"), "dead_sea must resolve as Salt Sea");
  assert.ok(colorEn.includes(">Great Sea</text>"), "mediterranean_sea must resolve as Great Sea");
  assert.ok(colorEn.includes(">Mount Ararat (?)</text>"));
  assert.ok(colorEn.includes(">Sodom (?)</text>"));
  assert.ok(colorEn.includes(">Hattusa</text>") && colorEn.includes(">Ur</text>") && colorEn.includes(">Haran</text>"));
  assert.ok(colorEn.includes(">Abraham&#39;s migration (Gen 11–12)</text>") || colorEn.includes(">Abraham's migration (Gen 11–12)</text>"));

  // Arabic biblical era overrides and RTL uncertainty mark
  const colorAr = renderSvg(bundle, ar, printColor, {}, en);
  assert.ok(colorAr.includes("سالم (أورشليم)"), "Arabic ANE must resolve jerusalem as سالم (أورشليم)");
  assert.ok(colorAr.includes("حبرون"), "Arabic ANE must use biblical حبرون");
  assert.ok(colorAr.includes("بحر الملح") && colorAr.includes("البحر الكبير"));
  assert.ok(colorAr.includes("سدوم (؟)") && colorAr.includes("جبل أراراط (؟)"));

  // Confirm earlier maps did NOT regress
  assert.ok(renderSvg(ntBundle, en, printColor).includes(">Jerusalem</text>"));
  assert.ok(renderSvg(tribesBundle, en, printColor).includes(">Jebus</tspan>"));
  assert.ok(renderSvg(monarchyBundle, en, printColor).includes(">Jerusalem</text>"));

  // Because noInnerBorders=true, both print-color and print-bw render an identical 7-row legend (height 178)
  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(!bwEn.includes('data-id="region-inner-borders"'));
  assert.ok(bwEn.includes('stroke="#000000"') && bwEn.includes('stroke-dasharray="7 3.5"'));

  for (const tr of [en, es, he, ar]) {
    for (const th of [printColor, printBw]) {
      const svg = renderSvg(bundle, tr, th, {}, en);
      const lg = svg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
      assert.ok(lg, `${tr._meta.lang}/${th.id}: missing legend rect`);
      assert.equal(Number(lg[1]), 178, `${tr._meta.lang}/${th.id}: 7-row legend height should be 178`);
    }
  }

  // Independent layer toggles: hide patriarchs_route OR hide regions
  const noRoute = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "patriarchs_route").map((l) => l.id));
  const svgNoRoute = renderSvg(bundle, en, printColor, { visibleLayers: noRoute });
  assert.ok(!svgNoRoute.includes('id="layer-patriarchs_route"'));
  assert.ok(svgNoRoute.includes('id="layer-regions"'));

  const noRegions = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "regions").map((l) => l.id));
  const svgNoRegions = renderSvg(bundle, en, printColor, { visibleLayers: noRegions });
  assert.ok(svgNoRegions.includes('id="layer-patriarchs_route"'));
  assert.ok(!svgNoRegions.includes('id="layer-regions"'));
});
```

### Step 5.2: Add Flutter Smoke Paint Test (`packages/flutter_bible_maps/test/models_test.dart`)
Append a test in `packages/flutter_bible_maps/test/models_test.dart` loading `../../dist/bundles/ancient-near-east.bundle.json`, asserting:
- `regions` has `7` polygons and `innerBorders == null`
- `patriarchs_route` has `role == 'route'`, `defaultVisible == true`, and `3` lines
- `printBw.routeDashes['patriarchs_route']` equals `[7.0, 3.5]`
- Smoke-painting across:
  - `en` + `printColor` (default layers)
  - `en` + `printBw` (default layers)
  - `he` + `printColor` (RTL)
  - `ar` + `printBw` (RTL)
  - `en` + `printColor` with `patriarchs_route` toggled OFF, and with `regions` toggled OFF.

### Step 5.3: Update `README.md` Status
Update the `## Status` section in `README.md` to add a bullet for **Phase 2.5 (`ancient-near-east`)**:
> - **Phase 2.5 complete (`ancient-near-east`):** World of the Patriarchs (`1250 × 800`, Egypt/Nile Delta to Elam/Persian Gulf, Hattusa & Mount Ararat to the Red Sea) with restored continuous Natural Earth Euphrates/Murat/Nile reservoir channels, 7 soft borderless cultural regions (`Egypt`, `Canaan`, `Paddan-aram`, `Hatti`, `Assyria`, `Babylonia`, `Elam`) leaving the Syrian & Arabian deserts neutral to highlight the Fertile Crescent, toggleable dashed directional Abraham's Migration route (`Ur → Haran → Canaan → Egypt`), OT era-specific naming (`Salem (Jerusalem)`, `Salt Sea`, `Great Sea`), uncertain Genesis landmarks (`Mount Ararat (?)`, `Sodom (?)`), and full 4-language / Flutter parity. See [docs/PHASE_2_5_DESIGN.md](docs/PHASE_2_5_DESIGN.md).

### Step 5.4: Mandatory Visual Verification Gate (DO NOT SKIP)
Visually inspect **all 5** of these rendered 300-DPI PNG files using `read_file` before committing:
1. `dist/png/ancient-near-east/print-color.en.png`
2. `dist/png/ancient-near-east/print-bw.en.png`
3. `dist/png/ancient-near-east/app-dark.en.png`
4. `dist/png/ancient-near-east/print-color.he.png`
5. `dist/png/ancient-near-east/print-color.ar.png`

Verify every single item on this checklist:
- [ ] Zero overlapping city, mountain, site, cultural region, or water labels in any of the 5 PNGs.
- [ ] The Euphrates (`Firat` + `Al Furat` + `Euphrates`), Murat, Tigris (`Dicle` + `Tigris` + `Shatt al Arab`), and Nile flow continuously with zero modern dam gaps.
- [ ] All 7 cultural regions (`EGYPT`, `CANAAN`, `PADDAN-ARAM`, `HATTI`, `ASSYRIA`, `BABYLONIA`, `ELAM`) render with soft borderless fills while the `SYRIAN DESERT` and Arabian Desert remain neutral parchment, visually highlighting the Fertile Crescent arc.
- [ ] Abraham's dashed directional migration route (`Ur → Uruk → Nippur → Babylon → Mari → Haran → Carchemish → Aleppo → Ebla → Qadesh → Damascus → Dan → Shechem → Bethel → Hebron → Beersheba → Gaza → Zoan → On (Heliopolis) → Memphis`) has crisp chevrons, stands out cleanly from solid rivers in `print-bw`, and matches the legend swatch identically.
- [ ] Uncertain Genesis landmarks (`Mount Ararat (?)`, `Sodom (?)`) render with hollow markers and italic LTR / upright RTL labels (`جبل أراراط (؟)`, `سدوم (؟)`).
- [ ] Era-specific names render cleanly (`Salem (Jerusalem)`, `Salt Sea`, `Great Sea`; Arabic `سالم (أورشليم)`, `حبرون`, `بحر الملح`, `البحر الكبير`, `الخليج الفارسي`; Hebrew `שלם (ירושלים)`, `אור כשדים`, `הים הגדול`).
- [ ] Legend (7 rows, height `178`) and Scale Bar (`400 km` / `250 mi`) sit cleanly in the open Arabian Desert clear of `Red Sea` and `Eridu` across all 4 languages and themes.
- [ ] If ANY visual flaw is spotted, fix the specific coordinate/override, re-run `npm run build && npm run export:print -- --map ancient-near-east`, and re-inspect the affected PNG before committing.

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
Phase 2.5: ancient-near-east map and continuous ancient rivers
```
Then **STOP** and report the completed artifacts and PNG paths to the user for visual review before proceeding to Phase 2.6 (`ot-empires`).
