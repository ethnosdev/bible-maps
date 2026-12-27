# Phase 1.5 Design & Implementation Specification

**Audience:** Implementing engineering agent.  
**Rule of execution:** Follow Work Packages **WP-1 through WP-10** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip verification steps, or import data from non-CC0 sources. Every design decision has already been made in this document.

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`).
2. **No Vendored Non-CC0 Fonts:** Open-licensed Noto fonts (`@fontsource/*`, SIL OFL 1.1) are installed ONLY in `node_modules/` as `devDependencies` for Playwright print rendering. Never commit `.ttf`/`.woff2` files into this repository.
3. **File Size Budgets:** Every compiled `dist/bundles/*.bundle.json` MUST remain `< 150 KB`, and every `dist/svg/**/*.svg` MUST remain `< 200 KB`.
4. **No NASA Earthdata Login Dependency:** Do NOT attempt to auto-download SRTM SWBD from NASA/USGS portals (they require user authentication). Use the deterministic Natural Earth + CC0 Levant hydrography override pipeline defined in **WP-2**.
5. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Schema & Bundle Contract Extensions

### Files to Edit / Create
* Edit: `scripts/lib/schemas.ts`
* Create: `docs/BUNDLE_FORMAT.md`

### Exact Schema Changes in `scripts/lib/schemas.ts`

1. **Support `albers` projection** in `MapConfig`:
   ```ts
   projection: z.object({
     type: z.enum(["conicConformal", "albers"]),
     parallels: z.tuple([z.number(), z.number()]),
     rotate: z.tuple([z.number(), z.number()]),
   }),
   ```

2. **Rename `Anchor` to physical coordinates** so RTL never requires mental inversion:
   ```ts
   export const Anchor = z.enum(["left", "center", "right"]);
   export type Anchor = z.infer<typeof Anchor>;
   ```
   *(Every place in the codebase that previously used `"start" | "middle" | "end"` MUST be updated to `"left" | "center" | "right"` in WP-5, WP-6, and WP-9.)*

3. **Extend `LabelOverride` and `LabelPos`** with optional rotation (degrees clockwise) and automatic 2-line wrapping:
   ```ts
   const LabelOverride = z
     .object({
       anchor: Anchor.optional(),
       dx: z.number().default(0),
       dy: z.number().default(0),
       rotation: z.number().min(-90).max(90).optional(),
       twoLine: z.boolean().optional(),
     })
     .strict();
   ```
   ```ts
   const LabelPos = z.object({
     x: z.number(),
     y: z.number(),
     anchor: Anchor,
     rotation: z.number().optional(),
     twoLine: z.boolean().optional(),
   });
   export type LabelPos = z.infer<typeof LabelPos>;
   ```

4. **Extend `LineFeature`** for Phase 2 routes (Paul's journeys, Exodus hypotheses):
   ```ts
   const LineFeature = z.object({
     id: z.string(),
     d: z.string(),
     confidence: Confidence.optional(),
     group: z.string().optional(),
     variant: z.string().optional(),
     direction: z.enum(["forward", "backward", "both"]).optional(),
   });
   ```

5. **Extend `Theme`** to support borderless regions (`stroke: null`) and Phase 2 multi-route colors:
   ```ts
   regions: z.object({
     fills: z.array(z.string()).min(1),
     patterns: z.array(z.enum(["none", "dots", "hatch45", "hatch135", "cross"])).optional(),
     opacity: z.number(),
     stroke: z.string().nullable(),
     strokeWidth: z.number(),
     strokeDash: z.string(),
   }),
   routeColors: z.record(z.string(), z.string()).optional(),
   ```

6. **Create `docs/BUNDLE_FORMAT.md`**:
   Document the exact JSON schema of `dist/bundles/<id>.bundle.json` (root fields, layer kinds `background | polygon | line | point | label`, `Anchor` physical semantics `"left" | "center" | "right"`, `rotation` degrees clockwise, `twoLine` splitting rule, `variants` filtering for both points and lines, and `direction` arrows).

### Exact `splitTwoLines` Rule (Must Be Identical in TypeScript and Dart)
When `label.twoLine === true`:
1. Trim the string. If it contains no space (`" "`), return `[text]`.
2. Find all space indices in `text`.
3. Pick the space index `bestIdx` minimizing `Math.abs(idx - text.length / 2)`.
4. Return `[text.slice(0, bestIdx).trim(), text.slice(bestIdx + 1).trim()]`.
5. Line height is `fontSize * 1.15`. Line 1 baseline is at `y - lineHeight * 0.45`; line 2 baseline is at `y + lineHeight * 0.55`.

### Done Check (WP-1)
* `docs/BUNDLE_FORMAT.md` exists and matches `scripts/lib/schemas.ts`.
* Hold `npm run typecheck` until WP-5/WP-6 update consumers of `Anchor`.

---

## 2. WP-2: Levant Ancient Hydrography & Coastline Resolution

### Problem Being Fixed
1. `maps/nt-palestine.map.json` currently simplifies Natural Earth 1:10m coastlines and rivers down to `60%`, making the coast and Sea of Galilee jagged despite the entire bundle being only `18 KB`.
2. Natural Earth 1:10m splits the Dead Sea into two modern evaporation basins (`lake_dead_sea` and `lake_dead_sea_2`) connected by a modern canal segment in `river_jordan`.
3. Natural Earth's `river_jordan` has a northern spur extending into Syria northeast of Mount Hermon (`33.596°N, 35.864°E`).
4. **Lake Hula** (existed in the 1st century) and the 4 key biblical border rivers (**Yarmuk, Jabbok, Arnon, Kishon**) are missing.

### Files to Create / Edit
* Create: `data/physical/levant-ancient-hydro.geojson`
* Edit: `scripts/fetch-physical.ts`
* Edit: `SOURCES.md`
* Edit: `maps/nt-palestine.map.json`

### Step 2.1: Create `data/physical/levant-ancient-hydro.geojson`
Create a canonical CC0 GeoJSON file containing:
1. **`lake_dead_sea_ancient`** (`Polygon`, `source: "pd-pre1930"`): Single continuous 1st-century Dead Sea polygon uniting the northern basin and southern basin via the Lynch Strait on the west side of the Lisan Peninsula (derived from Natural Earth shoreline + pre-1930 Survey of Western Palestine continuity):
   ```json
   {
     "type": "Feature",
     "geometry": {
       "type": "Polygon",
       "coordinates": [[
         [35.559, 31.7655], [35.5514, 31.7655], [35.5069, 31.7558],
         [35.4766, 31.7305], [35.4545, 31.6952], [35.4354, 31.6557],
         [35.4127, 31.6242], [35.408, 31.6148], [35.4077, 31.6022],
         [35.4142, 31.5777], [35.4148, 31.5663], [35.408, 31.5486],
         [35.3983, 31.5324], [35.3927, 31.5141], [35.4007, 31.4723],
         [35.3936, 31.4358], [35.4019, 31.3952], [35.406, 31.3449],
         [35.401, 31.305], [35.392, 31.268], [35.3698, 31.2354],
         [35.3586, 31.2104], [35.3636, 31.1756], [35.3883, 31.1418],
         [35.393, 31.1126], [35.4007, 31.1009], [35.416, 31.0938],
         [35.4593, 31.0873], [35.4763, 31.0864], [35.4855, 31.0885],
         [35.5105, 31.1038], [35.5178, 31.1103], [35.5275, 31.1636],
         [35.5311, 31.1697], [35.5264, 31.1889], [35.5111, 31.1995],
         [35.4757, 31.2107], [35.452, 31.232], [35.439, 31.272],
         [35.4422, 31.3222], [35.4913, 31.367], [35.5105, 31.3676],
         [35.5125, 31.3543], [35.5013, 31.3181], [35.5037, 31.3063],
         [35.5128, 31.3049], [35.5237, 31.3102], [35.5402, 31.3234],
         [35.5476, 31.3319], [35.5446, 31.354], [35.572, 31.4682],
         [35.5685, 31.4968], [35.5546, 31.5383], [35.5785, 31.7014],
         [35.5882, 31.7305], [35.5864, 31.7529], [35.559, 31.7655]
       ]]
     },
     "properties": {
       "id": "lake_dead_sea",
       "name": "Dead Sea",
       "layer_kind": "lake",
       "source": "pd-pre1930"
     }
   }
   ```
2. **`lake_hula`** (`Polygon`, `source: "pd-pre1930"`): Historic Lake Hula (Semechonitis), drained in the 1950s:
   ```json
   {
     "type": "Feature",
     "geometry": {
       "type": "Polygon",
       "coordinates": [[
         [35.602, 33.092], [35.622, 33.084], [35.626, 33.066],
         [35.616, 33.046], [35.603, 33.048], [35.596, 33.068],
         [35.602, 33.092]
       ]]
     },
     "properties": {
       "id": "lake_hula",
       "name": "Lake Hula",
       "layer_kind": "lake",
       "source": "pd-pre1930"
     }
   }
   ```
3. **Five Levant river features** (`LineString`, `source: "original-cc0"`, `layer_kind: "river"`):
   * **`river_jordan_upper`**: Banias/Dan/Hasbani confluence to Lake Hula and south to Sea of Galilee:
     `[[35.665, 33.245], [35.635, 33.19], [35.615, 33.14], [35.610, 33.090], [35.608, 33.047], [35.622, 32.995], [35.615, 32.945], [35.602, 32.898]]`
   * **`river_yarmuk`** (Yarmuk River — northern boundary of Decapolis/Gilead):
     `[[36.22, 32.73], [36.05, 32.74], [35.88, 32.73], [35.75, 32.70], [35.67, 32.68], [35.565, 32.635]]`
   * **`river_jabbok`** (Jabbok / Zarqa River — central Transjordan):
     `[[36.02, 32.12], [35.93, 32.16], [35.82, 32.20], [35.70, 32.18], [35.562, 32.128]]`
   * **`river_arnon`** (Arnon / Wadi Mujib — southern border of Perea / Moab):
     `[[36.05, 31.42], [35.88, 31.45], [35.72, 31.46], [35.572, 31.468]]`
   * **`river_kishon`** (Kishon River — Jezreel Valley to Haifa Bay):
     `[[35.29, 32.57], [35.21, 32.65], [35.14, 32.72], [35.07, 32.78], [35.025, 32.815]]`

### Step 2.2: Patch `scripts/fetch-physical.ts`
After clipping Natural Earth datasets and before writing `lakes-ancient.geojson` and `rivers-10m.geojson`:
1. Load `data/physical/levant-ancient-hydro.geojson`.
2. **In `lakes-ancient.geojson`:**
   * Remove features whose `properties.id` is `"lake_dead_sea"` or `"lake_dead_sea_2"`.
   * Append all features from `levant-ancient-hydro.geojson` where `properties.layer_kind === "lake"` (stripping `layer_kind` before writing).
3. **In `rivers-10m.geojson`:**
   * For `properties.id === "river_jordan"`, filter its `MultiLineString` segments to keep ONLY the lower Jordan segment (the segment whose latitude spans `31.76°N` to `32.73°N`, dropping the northern Syria spur above `32.85°N` and the southern evaporation canal below `31.70°N`).
   * Append all features from `levant-ancient-hydro.geojson` where `properties.layer_kind === "river"` (stripping `layer_kind` before writing).
4. **Update `SOURCES.md`** to document `data/physical/levant-ancient-hydro.geojson` (continuous Dead Sea, Lake Hula, upper Jordan, Yarmuk, Jabbok, Arnon, Kishon) and note that NASA SRTM SWBD remains an optional manual/authenticated upgrade path.

### Step 2.3: Disable Over-Simplification on Levant Maps
In `maps/nt-palestine.map.json`:
```json
"simplification": {
  "coastline_percent": 100,
  "rivers_percent": 100,
  "lakes_percent": 100,
  "borders_percent": 50
}
```

### Done Check (WP-2)
Run `npm run fetch:physical` and verify via node that:
* `lakes-ancient.geojson` has exactly **1** `lake_dead_sea`, **1** `lake_sea_of_galilee`, and **1** `lake_hula` (no `lake_dead_sea_2`).
* `rivers-10m.geojson` contains `river_jordan` (1 segment from Galilee to Dead Sea), `river_jordan_upper`, `river_yarmuk`, `river_jabbok`, `river_arnon`, and `river_kishon`.

---

## 3. WP-3: Organic Regions & Snapped, Smoothed Roads

### Problem Being Fixed
1. `regions.geojson` currently draws straight-edged rectangles, leaves uncolored strips at the right/bottom edges, puts Ptolemais inside Galilee, stretches Gaulanitis all the way to Damascus, and weaves across the Jordan River.
2. `roads.geojson` has 4–11 raw vertices with hand-typed endpoints that miss Jericho, Philadelphia, Beersheba, Gaza, and Damascus by several pixels.

### Step 3.1: Replace `data/eras/nt-palestine/regions.geojson`
Replace ALL polygons in `data/eras/nt-palestine/regions.geojson` so that:
* **Outer frame coverage:** Every outer boundary extends to at least `west: 33.4`, `east: 37.0`, `south: 30.4`, `north: 34.1` so `clipToLand` + viewport clipping produces ZERO uncolored gaps along any edge.
* **Shared Jordan River seam:** East/west borders along the Jordan River share the exact waypoints:
  `[35.61, 33.09] -> [35.61, 33.05] -> [35.615, 32.95] -> [35.60, 32.90] -> [35.58, 32.72] -> [35.565, 32.635] -> [35.56, 32.50] -> [35.56, 32.35] -> [35.562, 32.128] -> [35.555, 31.95] -> [35.559, 31.765] -> [35.50, 31.468] -> [35.46, 31.10]`.
* **Historical corrections:**
  * **Phoenicia** (`fill_index: 0`): Includes the coastal plain down past **Tyre** AND **Ptolemais** (`35.0839, 32.9261`) to Mount Carmel (`~35.02, 32.81`), curving east along the Upper Galilee hills (`[35.14, 32.85], [35.16, 32.98], [35.24, 33.08], [35.42, 33.14], [35.54, 33.24], [35.58, 33.42], [35.62, 34.1]`).
  * **Galilee** (`fill_index: 1`): Inland east of Ptolemais's coastal plain, north to `[35.54, 33.24] -> [35.61, 33.14]`, east along the upper Jordan & Sea of Galilee to the Yarmuk mouth (`[35.565, 32.635]`), south curving organically through the Jezreel Valley south of Nazareth/Nain and north of Scythopolis (`[35.565, 32.635], [35.47, 32.59], [35.37, 32.56], [35.24, 32.58], [35.12, 32.66], [35.02, 32.78], [35.08, 32.83], [35.14, 32.85]`).
  * **Gaulanitis / Philip's Tetrarchy** (`id: "gaulanitis"`, `fill_index: 2`): Bounded on the west by the upper Jordan and Sea of Galilee (`[35.61, 33.14]` down to `[35.64, 32.79]`), on the north curving past Mount Hermon & Caesarea Philippi (`[35.58, 33.36], [35.78, 33.44], [35.98, 33.39], [36.15, 33.32], [36.40, 33.26], [37.0, 33.25]`), and on the south curving along the Yarmuk corridor (`[35.64, 32.79], [35.75, 32.72], [35.92, 32.76], [36.18, 32.78], [37.0, 32.80]`). *(Damascus remains clearly inside Syria, not boxed right on top of a ruler line.)*
  * **Syria** (`fill_index: 3`): Fills everything north of Gaulanitis and east of Phoenicia up to `34.1°N` and `37.0°E`.
  * **Samaria** (`fill_index: 4`): Organic hill country between the Jezreel Valley / Gilboa (`[35.12, 32.56], [35.24, 32.58], [35.37, 32.56], [35.44, 32.49]`), curving west of Scythopolis to the Jordan (`[35.47, 32.42], [35.56, 32.35]`), south along the Jordan to `[35.558, 32.04]`, then curving west across the hills north of Ephraim/Bethel (`[35.42, 32.02], [35.28, 32.01], [35.14, 32.05], [35.04, 32.12]`), and north along the foothills east of the Sharon coastal plain (`[35.01, 32.25], [35.03, 32.40], [35.07, 32.50], [35.12, 32.56]`).
  * **Judea** (`fill_index: 5`): Includes the coastal plain from Mount Carmel / Caesarea south past Gaza to `31.38°N` and the Judean hill country around Jerusalem, Bethlehem, Jericho, and Qumran; southern transition to Idumea curves organically south of Bethlehem/Herodium and north of Hebron (`[35.42, 31.60], [35.30, 31.59], [35.16, 31.60], [35.02, 31.59], [34.86, 31.54], [34.72, 31.49], [34.56, 31.43], [34.35, 31.38], [33.4, 31.38]`).
  * **Idumea** (`fill_index: 6`): South of Judea's curved border (containing Hebron, Masada, Beersheba), bounded on the east by the Dead Sea (`[35.42, 31.60]` -> `[35.46, 31.10]`), and curving organically south of Beersheba across the Negev (`[35.46, 31.10], [35.25, 31.08], [35.02, 31.10], [34.76, 31.14], [34.55, 31.18], [34.35, 31.26], [34.35, 31.38]`).
  * **Perea** (`fill_index: 7`): Strip east of the Jordan from just south of Pella (`[35.56, 32.41], [35.67, 32.39], [35.75, 32.28], [35.78, 32.10], [35.78, 31.86], [35.76, 31.62], [35.72, 31.46]`) south to the **Arnon River** (`[35.572, 31.468]`), west along the Dead Sea and Jordan back to `[35.56, 32.41]`.
  * **Decapolis** (`fill_index: 8`, `confidence: "disputed"`): Single organic eastern zone south of the Yarmuk (`[35.64, 32.79]` -> Yarmuk -> `[37.0, 32.80]`), extending south past Gerasa and Philadelphia (`[37.0, 31.84], [36.15, 31.84], [35.92, 31.86], [35.78, 31.86]`), and wrapping west past Pella and Gadara (and gently extending across the Jordan around Scythopolis via a smooth lobe `[35.56, 32.50], [35.44, 32.49], [35.47, 32.42], [35.56, 32.41]` rather than a floating square).
  * **Nabatea** (`fill_index: 9`): Fills everything south of Decapolis, Arnon/Perea, and Idumea down to `south: 30.4`, `west: 33.4`, `east: 37.0`.

*(Note: verify with `mapshaper` or a quick overlap check that adjacent polygons share exact vertices with no gaps or ugly slivers.)*

### Step 3.2: Auto-Snap & Smooth Roads in `scripts/build-bundles.ts`
Add two small deterministic passes when compiling `layer.id === "roads"` in `scripts/build-bundles.ts`:

1. **Place-Snapping Pass (`snapLineToPlaces`):**
   * Collect all era `point` features (`city | town | site`, excluding `mountain`) with their WGS84 `[lon, lat]` coordinates.
   * For every vertex `[lon, lat]` of every road `LineString`, find the nearest place using Euclidean degree distance `Math.hypot(lon - plon, lat - plat)`.
   * If distance `<= 0.035` (~3.5 km), snap the road vertex directly to `[plon, plat]` and mark that vertex index as **pinned**.
   * Result: Every road passing through or ending at Jericho, Philadelphia, Beersheba, Gaza, Antipatris, Pella, Damascus, etc., hits the exact center of the city marker!

2. **Pinned Chaikin Smoothing Pass (`smoothLine`):**
   * Run **1 iteration** of Chaikin subdivision on projected 2D road coordinates:
     * Keep index `0`, index `n - 1`, and any **pinned** city vertex unchanged.
     * For every unpinned interior vertex `P[i]`, replace it with two points: `0.25 * P[i-1] + 0.75 * P[i]` and `0.75 * P[i] + 0.25 * P[i+1]`.
   * Result: Eliminates sharp mechanical zig-zags while guaranteeing every road still passes strictly through every city dot.

### Step 3.3: Refine `data/eras/nt-palestine/roads.geojson`
Update `roads.geojson` so:
* `via_maris_galilee` follows the real historical pass from Antipatris north along the eastern Sharon plain -> Megiddo pass (`[35.184, 32.585]`) -> across the Jezreel Valley north of Mount Tabor -> Magdala -> Capernaum -> Hazor -> Caesarea Philippi -> Damascus (instead of cutting straight up the Samaritan hill spine).
* `coastal_road_north` stays strictly inland on the coastal plain (never dipping into the sea past Caesarea or Tyre).
* `decapolis_road` snaps cleanly through Damascus -> Gadara -> Pella -> Gerasa -> Philadelphia.

### Done Check (WP-3)
* Every region polygon extends outside `nt-palestine` bounds with zero dead margin strips.
* Every road endpoint visually terminates dead-center on its city marker.

---

## 4. WP-4: Fix Places, Uncertainty Model & i18n Data

### Step 4.1: Edit `data/places.geojson`
Make these exact edits:
1. **`mount_tabor`** and **`mount_hermon`**:
   * Set `"confidence": "high"`.
   * **Remove** `"alternate_group": "transfiguration"` and `"variant"`.
   * Keep `"notes"` mentioning the Transfiguration tradition.
2. **Replace single `cana` with two variants** in `alternate_group: "cana"`:
   * `cana_kafr_kanna`: coordinates `[35.3444, 32.7469]`, `wikidata_qid: "Q2633158"`, `category: "town"`, `importance: 2`, `confidence: "traditional"`, `alternate_group: "cana"`, `variant: "kafr_kanna"`, `source: "wikidata-cc0"`.
   * `cana_khirbet_qana`: coordinates `[35.3022, 32.8225]`, `wikidata_qid: "Q2908660"`, `category: "town"`, `importance: 2`, `confidence: "disputed"`, `alternate_group: "cana"`, `variant: "khirbet_qana"`, `source: "wikidata-cc0"`.
3. **Rebalance importance tiers:**
   * `masada`: change `importance` from `2` to `3`.
   * `magdala`: change `importance` from `3` to `2`.
4. **Update `maps/nt-palestine.map.json` `defaultVariants`:**
   ```json
   "defaultVariants": {
     "emmaus": "nicopolis",
     "cana": "kafr_kanna"
   }
   ```

### Step 4.2: Clean Uncertain Label Formatting Rule
In both `scripts/lib/render.ts` and `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`:
* Replace `label += " (?)"` with:
  ```ts
  // Avoid ugly double parentheses like "Emmaus (Nicopolis) (?)"
  const uncertainTag = (name: string): string => (name.endsWith(")") ? `${name}?` : `${name} (?)`);
  ```
  (Apply the exact same rule in `scripts/build-bundles.ts` when estimating label widths.)

### Step 4.3: Edit `i18n/en.json`, `i18n/es.json`, `i18n/he.json`, `i18n/ar.json`
Apply ALL of the following exact updates across all 4 files:

1. **Consistent, historically accurate map title (`maps["nt-palestine"].title`):**
   * `en.json`: `"Judea and Galilee in the Time of Jesus"`
   * `es.json`: `"Judea y Galilea en tiempos de Jesús"`
   * `he.json`: `"יהודה והגליל בימי ישוע"`
   * `ar.json`: `"يهودا والجليل في زمن يسوع"`

2. **Add Cana variant place names** (and keep `"cana"` if anything references it, or replace with the two variant IDs):
   * `en.json`: `"cana_kafr_kanna": "Cana (Kafr Kanna)"`, `"cana_khirbet_qana": "Cana (Khirbet Qana)"`
   * `es.json`: `"cana_kafr_kanna": "Caná (Kafr Kanna)"`, `"cana_khirbet_qana": "Caná (Khirbet Qana)"`
   * `he.json`: `"cana_kafr_kanna": "קנה (כפר כנא)"`, `"cana_khirbet_qana": "קנה (ח׳רבת קנה)"`
   * `ar.json`: `"cana_kafr_kanna": "قانا (كفر كنا)"`, `"cana_khirbet_qana": "قانا (خربة قانا)"`

3. **Fix Arabic Wikidata leakage in `i18n/ar.json`:**
   * `"mount_gerizim": "جبل جرزيم"` (remove stray harakat)
   * `"mount_hermon": "جبل حرمون"` (biblical name, not modern `"جبل الشيخ"`)
   * `"qumran": "قمران"` (not `"خربة قمران"`)
   * `"machaerus": "مكاور"` (not `"قلعة مكاور"`)
   * `"pella": "بيلا"` (not modern `"طبقة فحل"`)
   * `"sebaste": "سبسطية"` (avoids duplicating region `"السامرة"`)
   * `"scythopolis": "سكيثوبوليس"` (NT era name)
   * `"ptolemais": "بتولمايس"` (NT Arabic Bible name, Acts 21:7)

4. **Fix Hebrew era/duplicate names in `i18n/he.json`:**
   * `"sebaste": "סבסטיה"` (avoids duplicating region `"שומרון"` right below it)

5. **Add missing `ui` keys to ALL 4 language files** (removing `variant_group_transfiguration`, `variant_tabor`, `variant_hermon` and adding Cana + web/legend keys):
   | Key | `en.json` | `es.json` | `he.json` | `ar.json` |
   | --- | --- | --- | --- | --- |
   | `app_title` | `"Bible Maps"` | `"Mapas Bíblicos"` | `"מפות מקראיות"` | `"خرائط الكتاب المقدس"` |
   | `app_subtitle` | `"Public domain vector cartography"` | `"Cartografía vectorial de dominio público"` | `"קרטוגרפיה וקטורית ברשות הציבור"` | `"خرائط متجهة في الملكية العامة"` |
   | `strict_certainty` | `"Strict certainty (?)"` | `"Certeza estricta (?)"` | `"ודאות מחמירה (?)"` | `"دقة صارمة (?)"` |
   | `zoom_reset` | `"Reset"` | `"Restablecer"` | `"איפוס"` | `"إعادة ضبط"` |
   | `legend_town` | `"Town"` | `"Población"` | `"עיירה"` | `"بلدة"` |
   | `legend_site` | `"Fortress or site"` | `"Fortaleza o sitio"` | `"מצודה או אתר"` | `"حصن أو موقع"` |
   | `variant_group_cana` | `"Site of Cana"` | `"Sitio de Caná"` | `"אתר קנה"` | `"موقع قانا"` |
   | `variant_kafr_kanna` | `"Kafr Kanna"` | `"Kafr Kanna"` | `"כפר כנא"` | `"كفر كنا"` |
   | `variant_khirbet_qana` | `"Khirbet Qana"` | `"Khirbet Qana"` | `"ח׳רבת קנה"` | `"خربة قانا"` |

### Done Check (WP-4)
* All 4 `i18n/*.json` files have the exact same set of keys in `maps`, `places`, `regions`, and `ui`.
* `mount_tabor` and `mount_hermon` have `"confidence": "high"` and no `alternate_group`.

---

## 5. WP-5: Theme Redesign, Legend Fix & Label Placement Overhaul

### Step 5.1: Update All 4 Themes (`themes/*.json`)
Apply these exact changes:

1. **`themes/app-light.json`:**
   * `rivers`: `{ "stroke": "#649ec2", "strokeWidth": 1.8 }`
   * `lakes`: `{ "fill": "#cde2ee", "stroke": "#7aa8c4", "strokeWidth": 0.9 }`
   * `regions`: set `"opacity": 0.42`, `"stroke": null`, `"strokeWidth": 0`, `"strokeDash": ""` (soft borderless translucent regions).
   * `roads`: `{ "stroke": "#9c6239", "strokeWidth": 1.35, "dash": null, "uncertainDash": "5 3.5" }` (subtle, no longer overpowering labels/rivers).
   * `routeColors`: `{ "journey_1": "#b8472a", "journey_2": "#2a6f97", "journey_3": "#3d7a47", "voyage_rome": "#7a448c", "exodus_south": "#b8472a", "exodus_north": "#2a6f97" }`

2. **`themes/app-dark.json`:**
   * `rivers`: `{ "stroke": "#4f86ab", "strokeWidth": 1.8 }`
   * `lakes`: `{ "fill": "#172431", "stroke": "#4f86ab", "strokeWidth": 0.9 }`
   * `regions`: set `"opacity": 0.38`, `"stroke": null`, `"strokeWidth": 0`, `"strokeDash": ""`.
   * `roads`: `{ "stroke": "#b88658", "strokeWidth": 1.35, "dash": null, "uncertainDash": "5 3.5" }`.
   * `routeColors`: `{ "journey_1": "#e07a5f", "journey_2": "#6db1d8", "journey_3": "#7ec487", "voyage_rome": "#b98ad1", "exodus_south": "#e07a5f", "exodus_north": "#6db1d8" }`

3. **`themes/print-color.json`:**
   * `rivers`: `{ "stroke": "#2d76a6", "strokeWidth": 1.9 }`
   * `lakes`: `{ "fill": "#b9d7ea", "stroke": "#2d76a6", "strokeWidth": 1.0 }`
   * `regions`: set `"opacity": 0.45`, `"stroke": null`, `"strokeWidth": 0`, `"strokeDash": ""`.
   * `roads`: `{ "stroke": "#8a4b22", "strokeWidth": 1.5, "dash": null, "uncertainDash": "5 3.5" }`.
   * `routeColors`: `{ "journey_1": "#a83318", "journey_2": "#1d5c85", "journey_3": "#2d6a36", "voyage_rome": "#68337a", "exodus_south": "#a83318", "exodus_north": "#1d5c85" }`

4. **`themes/print-bw.json` (Complete Redesign — Zero SVG `<pattern>` Hatches!):**
   Replace with crisp publication-grade grayscale that prints cleanly at 300 DPI AND never triggers Chromium PDF rasterization:
   ```json
   {
     "id": "print-bw",
     "name": "Print Black & White",
     "print": true,
     "fontFamily": "'Noto Serif', 'Noto Serif Hebrew', 'Noto Naskh Arabic', serif",
     "background": "#cfcfcf",
     "land": { "fill": "#ffffff", "stroke": "#111111", "strokeWidth": 1.0 },
     "lakes": { "fill": "#cfcfcf", "stroke": "#111111", "strokeWidth": 1.0 },
     "rivers": { "stroke": "#222222", "strokeWidth": 1.5 },
     "regions": {
       "fills": ["#ffffff", "#f5f5f5", "#ededed", "#f8f8f8", "#f0f0f0", "#ffffff", "#f2f2f2", "#eaeaea", "#f6f6f6", "#efefef"],
       "opacity": 1.0,
       "stroke": "#555555",
       "strokeWidth": 0.75,
       "strokeDash": "3 3"
     },
     "modernBorders": { "stroke": "#000000", "strokeWidth": 0.9, "dash": "1 3 6 3" },
     "roads": { "stroke": "#222222", "strokeWidth": 1.4, "dash": null, "uncertainDash": "5 3.5" },
     "routeColors": {
       "journey_1": "#000000",
       "journey_2": "#333333",
       "journey_3": "#1a1a1a",
       "voyage_rome": "#444444"
     },
     "marker": { "fill": "#000000", "stroke": "#ffffff", "strokeWidth": 1.2, "hollowFill": "#ffffff", "hollowStroke": "#000000" },
     "mountain": { "fill": "#444444", "stroke": "#000000" },
     "label": { "fill": "#000000", "halo": "#ffffff", "haloWidth": 3.0 },
     "regionLabel": { "fill": "#222222", "opacity": 0.9, "letterSpacing": 3 },
     "waterLabel": { "fill": "#111111" },
     "ui": { "text": "#000000", "panel": "#ffffff", "panelStroke": "#222222", "panelOpacity": 1 }
   }
   ```
   *(Notice: water is `#cfcfcf`, land/regions are `#eaeaea`–`#ffffff` — unmistakable contrast on any B&W laser printer or photocopy, and zero `<pattern>` elements!)*

### Step 5.2: Update Legend & Text Rendering in `scripts/lib/render.ts`
1. **Update `svgAnchor` for physical `Anchor` (`"left" | "center" | "right"`):**
   ```ts
   function svgAnchor(anchor: LabelPos["anchor"], rtl: boolean): "start" | "middle" | "end" {
     if (anchor === "center") return "middle";
     if (!rtl) return anchor === "left" ? "start" : "end";
     // Inside <svg direction="rtl">, "start" aligns right and "end" aligns left.
     return anchor === "left" ? "end" : "start";
   }
   ```
2. **Support `rotation` and `twoLine` in `text()` helper:**
   * If `rotation` is defined and non-zero, add ` transform="rotate(${rotation} ${x} ${y})"`.
   * If `twoLine` is true, split with `splitTwoLines(s)` (Section 1). If 2 lines, render two `<tspan x="${x}" y="${y1}">` and `<tspan x="${x}" y="${y2}">` elements inside `<text>`.
3. **Skip region stroke when `theme.regions.stroke === null`:**
   ```ts
   const stroke = f.confidence === "disputed" || !r.stroke ? "none" : r.stroke;
   ```
4. **Add Diamond Marker (`legend_site`) to Legend:**
   Insert between `legend_town` and `legend_mountain`:
   ```ts
   {
     key: "legend_site",
     sym: (cx, cy) => {
       const h = ty.marker["3"] * 1.15;
       return `<path d="M${cx},${cy - h} L${cx + h},${cy} L${cx},${cy + h} L${cx - h},${cy} Z" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>`;
     },
   }
   ```
   Update `maps/nt-palestine.map.json` legend box to `{ "x": 748, "y": 1026, "width": 232, "height": 196 }` and north arrow to `{ "x": 946, "y": 76 }`.

### Step 5.3: Upgrade Label Placement in `scripts/build-bundles.ts` & `maps/nt-palestine.map.json`
1. Update `Anchor` everywhere in `scripts/build-bundles.ts` from `"start" | "middle" | "end"` to `"left" | "center" | "right"`.
2. When `ov = cfg.labelOverrides[id]` exists, carry `ov.rotation` and `ov.twoLine` into `LabelPos`.
3. When estimating bounding boxes for `twoLine: true`, compute width as `Math.max(line1Width, line2Width)` and height as `fs * 2.15`.
4. **Ignore inactive variant points during collision placement:** Only non-default variants in an `alternate_group` should skip reserving permanent boxes against the default variant (so `emmaus_qubeibeh` and `emmaus_motza` don't push `jerusalem`/`emmaus_nicopolis` around when hidden by default). Still compute valid label positions for inactive variants against all non-variant obstacles!
5. Add clean `labelOverrides` in `maps/nt-palestine.map.json` to eliminate every visual collision identified in Phase 1:
   ```json
   "labelOverrides": {
     "jordan_river": { "anchor": "center", "dx": -14, "dy": 0, "rotation": -86 },
     "dead_sea": { "anchor": "center", "dx": 0, "dy": 0, "twoLine": true },
     "sea_of_galilee": { "anchor": "left", "dx": 14, "dy": 0, "twoLine": true },
     "bethany_beyond_jordan": { "anchor": "left", "dx": 8, "dy": 2, "twoLine": true },
     "jerusalem": { "anchor": "right", "dx": -9, "dy": 4 },
     "bethlehem": { "anchor": "right", "dx": -9, "dy": 6 },
     "bethany": { "anchor": "left", "dx": 8, "dy": 2 },
     "tiberias": { "anchor": "left", "dx": 8, "dy": 4 },
     "capernaum": { "anchor": "right", "dx": -8, "dy": -3 },
     "magdala": { "anchor": "right", "dx": -7, "dy": 4 },
     "cana_kafr_kanna": { "anchor": "center", "dx": 0, "dy": -10 },
     "nazareth": { "anchor": "right", "dx": -9, "dy": 4 },
     "mount_tabor": { "anchor": "left", "dx": 10, "dy": 4 },
     "sychar": { "anchor": "left", "dx": 8, "dy": -2 },
     "mount_gerizim": { "anchor": "right", "dx": -9, "dy": 6 },
     "tyre": { "anchor": "right", "dx": -8, "dy": 4 },
     "hippos": { "anchor": "left", "dx": 8, "dy": 4 },
     "judea": { "anchor": "center", "dx": -34, "dy": -6 }
   }
   ```
   *(After running `npm run build && npm run export:print`, visually inspect `app-light.en.png`, `app-light.es.png`, `app-light.he.png`, `app-light.ar.png` and nudge any `dx`/`dy` by a few units if any label still touches a road or marker.)*

### Done Check (WP-5)
* `npm run build` succeeds with `0` label collisions and `nt-palestine.bundle.json < 40 KB`.

---

## 6. WP-6: Phase 2-Ready Projection & Route Rendering

### Files to Edit
* `scripts/build-bundles.ts`
* `scripts/lib/render.ts`

### Exact Changes
1. **Projection selector in `scripts/build-bundles.ts`:**
   Import `geoAlbers` alongside `geoConicConformal` from `d3-geo`:
   ```ts
   const projection = (cfg.projection.type === "albers" ? geoAlbers() : geoConicConformal())
     .parallels(cfg.projection.parallels)
     .rotate(cfg.projection.rotate);
   ```
2. **Preserve line metadata in `scripts/build-bundles.ts`:**
   For `layer.type === "line"`, copy `f.properties?.variant` and `f.properties?.direction` onto the bundle feature if present, and include line `alternate_group`/`variant` entries in `bundle.variants` (same logic as point variants).
3. **Render route variants, route colors, and directional chevrons in `scripts/lib/render.ts`:**
   * Filter line features using `variantOk(f.group, f.variant)` (same as points).
   * For `layer.id === "routes"` (or any line feature whose `group` is in `theme.routeColors`), pick stroke color `theme.routeColors?.[f.group ?? ""] ?? theme.roads.stroke`.
   * If `f.direction` is set (`"forward" | "backward" | "both"`), compute 1–3 evenly spaced chevron arrowheads along the polyline vertices (small `6 × 4` V-shaped `<path>` rotated by `Math.atan2(dy, dx)` in degrees; reversed 180° for `"backward"`, both directions for `"both"`). Keep arrows pure `<path>` elements (do NOT use SVG `<marker>` because Flutter `CustomPainter` mirrors pure path geometry cleanly).

### Done Check (WP-6)
* `npm run typecheck` passes cleanly across `scripts/` and `web-demo/`.

---

## 7. WP-7: Deterministic Print Export (Open Fonts + Dynamic Page Aspect Ratio)

### Problem Being Fixed
1. `scripts/export-print.ts` hardcodes `8×10 in` portrait, which breaks landscape Phase 2 maps.
2. Playwright currently falls back to proprietary macOS system fonts (`HelveticaNeue`, `TimesNewRomanPS`, `ArialMT`, `GeezaPro`), creating 600 KB–2.1 MB PDFs with non-CC0 embedded fonts and breaking Linux/CI determinism.

### Step 7.1: Install `@fontsource` Dev Dependencies
Run:
```sh
npm install -D @fontsource/noto-sans @fontsource/noto-sans-hebrew @fontsource/noto-sans-arabic @fontsource/noto-serif @fontsource/noto-serif-hebrew @fontsource/noto-naskh-arabic
```
*(Verify `.gitignore` keeps `node_modules/` ignored; never copy font files into tracked directories.)*

### Step 7.2: Update `scripts/export-print.ts`
1. **Dynamic Page Dimensions from SVG `viewBox`:**
   Parse `viewBox="0 0 <W> <H>"` from each SVG. Set the longest side to `10` inches and scale the other side proportionally:
   ```ts
   const LONG_SIDE_IN = 10;
   const pageWIn = W >= H ? LONG_SIDE_IN : Number(((W / H) * LONG_SIDE_IN).toFixed(4));
   const pageHIn = H > W ? LONG_SIDE_IN : Number(((H / W) * LONG_SIDE_IN).toFixed(4));
   ```
   Resize the Playwright viewport (`Math.round(pageWIn * 96)` × `Math.round(pageHIn * 96)`) and `@page` / `page.pdf(...)` dimensions per map.
2. **Inject Local `@font-face` Rules from `node_modules/@fontsource/*`:**
   At startup in `export-print.ts`, read the `.woff2` files for weights `400`, `600`, `700` (regular + italic where available) from `node_modules/@fontsource/{noto-sans,noto-sans-hebrew,noto-sans-arabic,noto-serif,noto-serif-hebrew,noto-naskh-arabic}/files/*.woff2`, base64-encode them into a single `<style>` block of `@font-face` rules, and inject that `<style>` into the HTML wrapper in `wrap(...)`.
3. **Assert Noto Font Loading:**
   After `await page.evaluate(() => document.fonts.ready)`, assert that the primary Noto font for the theme (`Noto Sans` or `Noto Serif`) is loaded (`document.fonts.check('16px "Noto Sans"')` or `'16px "Noto Serif"'`). Throw an error if it failed to load so silent fallback to macOS/Windows system fonts is impossible.
4. **Update `themes/*.json` `fontFamily`** so Noto fonts come first and generic `sans-serif`/`serif` is the only fallback (remove `'Helvetica Neue', Arial, 'Times New Roman', Georgia`).

### Done Check (WP-7)
Run `npm run export:print` and then run this verification one-liner:
```sh
node -e '
const fs = require("fs");
for (const f of fs.readdirSync("dist/pdf/nt-palestine").filter(x => x.endsWith(".pdf"))) {
  const buf = fs.readFileSync("dist/pdf/nt-palestine/" + f).toString("latin1");
  const imgs = (buf.match(/\/Subtype\s*\/Image/g) || []).length;
  const fonts = [...new Set(buf.match(/\/BaseFont\s*\/[^\s\/\[\]()<>]+/g) || [])];
  const bad = fonts.filter(x => /Helvetica|TimesNewRoman|Arial|Geeza/i.test(x));
  if (imgs > 0 || bad.length > 0) {
    console.error("FAIL", f, { imgs, bad });
    process.exitCode = 1;
  } else {
    console.log("OK", f, Math.round(buf.length / 1024) + "KB", "fonts:", fonts.length);
  }
}
'
```
Every single PDF MUST print `OK` with `0` raster images and `0` proprietary system fonts.

---

## 8. WP-8: Strict Validation Upgrades (`scripts/validate.ts`)

### Exact Additions to `scripts/validate.ts`
Add these 5 checks (all must fail non-zero on error):

1. **Bidirectional `data/physical/` provenance check:**
   * List every `.geojson` file under `data/physical/`.
   * Every file MUST either be listed in `data/physical/provenance.json` OR be explicitly allowlisted as `"levant-ancient-hydro.geojson"` (documented in `SOURCES.md`, with every feature's `source` in `SOURCE_ALLOWLIST`).
   * Fail if any undocumented `.geojson` file exists under `data/physical/`.
2. **Map layer `source` existence check:**
   * For every `maps/*.map.json`, verify that every non-null `layer.source` exists at `path.join(ROOT, "data", layer.source)`.
3. **`labelOverrides` referential check:**
   * Every key in `cfg.labelOverrides` MUST exist as an `id` in `data/places.geojson`.
4. **i18n completeness check:**
   * Load `i18n/en.json` as reference.
   * For every other `i18n/*.json`, fail if any key in `en.maps`, `en.places`, `en.regions`, or `en.ui` is missing.
   * For every `maps/*.map.json`, verify that every era place and region ID appears in `en.json` (`places` or `regions`).
5. **Bundle docs presence check:**
   * Verify `docs/BUNDLE_FORMAT.md` exists.

### Done Check (WP-8)
* `npm run validate` passes.
* Temporarily creating an empty `data/physical/rogue.geojson` causes `npm run validate` to fail (then delete `rogue.geojson`).

---

## 9. WP-9: Flutter Package Parity, Performance & Zoom Polish

### Files to Edit
* `packages/flutter_bible_maps/lib/src/models.dart`
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `packages/flutter_bible_maps/lib/src/bible_map_widget.dart`
* `packages/flutter_bible_maps/example/lib/main.dart`
* `packages/flutter_bible_maps/test/models_test.dart`

### Exact Changes
1. **`models.dart` Parity with WP-1/WP-5/WP-6:**
   * Change `BibleMapAnchor` values to `left`, `center`, `right`.
   * Add `final double? rotation;` and `final bool twoLine;` to `BibleMapLabelPos`.
   * Add `final String? variant;` and `final String? direction;` to `BibleMapLineFeature`.
   * Change `BibleMapTheme.regionStroke` to `Color?` (nullable) and add `final Map<String, Color> routeColors;`.
2. **Eliminate Per-Frame Allocations & Layout Work (`bible_map_painter.dart`):**
   * Introduce a `BibleMapTextCache` helper (stored on `_BibleMapWidgetState` and rebuilt ONLY when `bundle`, `translations`, `fallbackTranslations`, `theme`, `fontFamily`, `showUncertain`, `strictCertainty`, or `variants` change—NOT on tap/selection or pan/zoom).
   * Pre-layout both the fill `TextPainter` and halo `TextPainter` (splitting 2-line labels with the exact `splitTwoLines` rule from WP-1) inside the cache.
   * Support `rotation` via `canvas.save(); canvas.translate(x, y); canvas.rotate(rotation * math.pi / 180); ... canvas.restore();`.
   * Remove the O(W×H) `_paintRegionPattern` nested draw loop (no longer needed without hatch patterns).
   * Add `legend_site` diamond row to `_paintFurniture` matching `render.ts`.
   * Mirror WP-6 line filtering (`variantOk`), `routeColors`, and directional chevrons in `_paintLines`.
3. **Separate Selection Overlay & Gentle Zoom-Adaptive Scaling (`bible_map_widget.dart`):**
   * Move the `selectedPlaceId` highlight ring into a tiny `foregroundPainter: _SelectionOverlayPainter(...)` on `CustomPaint`, so tapping a place never triggers a full map repaint.
   * Listen to `_transform` (`ValueNotifier` / `addListener`) and compute `double invScale = 1.0 / math.pow(currentScale.clamp(1.0, 8.0), 0.35)`. Pass `labelScale: invScale` to `BibleMapPainter` only when `currentScale` changes by `>= 0.15` (debounced threshold) so zoomed-in labels stay crisp and legible without thrashing repaints.
4. **Localize `example/lib/main.dart`:**
   * Replace `const Text('Strict certainty (?)')` with `Text(tr.uiLabel('strict_certainty', en))`.
5. **Update `test/models_test.dart`:**
   * Update anchor test values to `'left' | 'center' | 'right'`, add tests for `rotation`, `twoLine`, nullable `regionStroke`, `routeColors`, `LineFeature.variant`/`direction`, and `splitTwoLines`.

### Done Check (WP-9)
Run inside `packages/flutter_bible_maps/`:
```sh
flutter analyze && flutter test
```
*(If `flutter` is not installed in the environment, verify zero syntax errors and document that `flutter` SDK was absent.)*

---

## 10. WP-10: Web Demo UX & Full Localization

### Files to Edit
* `web-demo/index.html`
* `web-demo/src/main.ts`

### Exact Changes
1. **Remove all hardcoded English strings in `web-demo/index.html`:**
   * Add `data-ui="app_title"` to the title span (`Bible Maps`), `data-ui="app_subtitle"` to `.subtitle`, `data-ui="strict_certainty"` to the strict-certainty span, and `data-ui="zoom_reset"` to `#zoom-reset`.
2. **Cursor-Centered Wheel Zoom in `web-demo/src/main.ts`:**
   Replace the wheel handler with:
   ```ts
   stage.addEventListener(
     "wheel",
     (e) => {
       e.preventDefault();
       const rect = stage.getBoundingClientRect();
       const cx = e.clientX - (rect.left + rect.width / 2);
       const cy = e.clientY - (rect.top + rect.height / 2);
       const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
       const nextScale = Math.min(10, Math.max(0.5, scale * factor));
       const ratio = nextScale / scale;
       panX = cx - (cx - panX) * ratio;
       panY = cy - (cy - panY) * ratio;
       scale = nextScale;
       applyTransform();
     },
     { passive: false },
   );
   ```
3. **Two-Pointer Touch Pinch-Zoom in `web-demo/src/main.ts`:**
   Track active pointers in a `Map<number, { x: number; y: number }>`. When `pointers.size === 2`, compute the distance ratio and midpoint delta between the two pointers to update `scale`, `panX`, and `panY` smoothly (preventing single-finger drag jumps while pinching).

### Done Check (WP-10)
* `npm run build:web` succeeds cleanly.
* Switching language to `he` or `ar` leaves zero English strings in the sidebar or toolbar.

---

## 11. Final End-to-End Verification Matrix

Run all commands in order; **every single one MUST exit 0**:

```sh
npm run fetch:physical
npm run build
npm run export:print
npm run validate
npm run typecheck
npm run build:web
```
If Flutter SDK is installed:
```sh
cd packages/flutter_bible_maps && flutter analyze && flutter test
```

### Mandatory Visual Inspection Checklist
Open and inspect these 7 rendered PNGs before declaring Phase 1.5 complete:
1. `dist/png/nt-palestine/app-light.en.png`
   * [ ] Dead Sea is a single continuous lake with the Lisan Peninsula (no split southern pond).
   * [ ] Lake Hula, Yarmuk, Jabbok, Arnon, and Kishon rivers are visible and clean.
   * [ ] Regions have organic, borderless translucent fills reaching every viewport edge (zero dead strips, zero rectangular boxes).
   * [ ] Ptolemais is inside Phoenicia, not Galilee; Mount Hermon and Mount Tabor have solid triangles and NO `(?)`.
   * [ ] Every road terminates cleanly on its city marker and does not overpower labels or rivers.
   * [ ] `Jordan River` is rotated along the river; `Dead Sea` is cleanly stacked inside the lake; `N` does not touch any border.
   * [ ] Legend includes the diamond symbol for fortress/site.
   * [ ] Zero major label collisions around Jerusalem/Bethlehem/Bethany and Sea of Galilee/Nazareth.
2. `dist/png/nt-palestine/print-bw.en.png`
   * [ ] Water (`#cfcfcf`) is unmistakably distinct from land (`#eaeaea`–`#ffffff`).
   * [ ] Zero muddy hatch/grid patterns; every label is crisp.
3. `dist/png/nt-palestine/app-dark.en.png` & `print-color.en.png`
   * [ ] High contrast, clean hierarchy, zero clipped text.
4. `dist/png/nt-palestine/app-light.es.png`, `app-light.he.png`, `app-light.ar.png`
   * [ ] Consistent era title across all 4 languages.
   * [ ] Zero stray Arabic diacritics or modern ruin prefixes (`خربة`, `قلعة`, `طبقة فحل`, `جبل الشيخ`).
   * [ ] Zero overlapping labels in Spanish, Hebrew, and Arabic.
5. **PDF Audit (WP-7 script):**
   * [ ] Zero raster `/Image` XObjects and zero proprietary system fonts (`HelveticaNeue`, `TimesNewRoman`, `Arial`, `GeezaPro`) in all 16 PDFs.
