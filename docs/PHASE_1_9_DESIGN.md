# Phase 1.9 Publish-Quality Cartography, Geometry QC, Print Frame & B&W Redesign Specification

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-7** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every coordinate array, schema addition, color hex, rendering formula, and verification command is specified verbatim below.

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`). Every edited GeoJSON feature keeps its existing allowlisted `"source"` value (`"original-cc0"`, `"pd-pre1930"`, `"nasadem-30m"`, `"wikidata-cc0"`).
2. **Zero New NPM Dependencies:** Do not add any new packages to `package.json` or `pubspec.yaml`.
3. **File Size Budgets:** `dist/bundles/nt-palestine.bundle.json` MUST remain `< 150 KB` (target `< 60 KB`), and every `dist/svg/nt-palestine/*.svg` MUST remain `< 200 KB` (target `< 80 KB`).
4. **Cross-Platform Parity:** Every schema, theme, and rendering change (`excludeIds`, `innerBorders`, `<clipPath>` / `clipRect`, double neatline + white outer margin + outer graticule ticks, 3-step feathered waterline, cased B&W roads, title cartouche panel, B&W `legend_region_border` row, Hebrew letter-spacing, Arabic region hierarchy, RTL hollow-marker clearance) MUST be mirrored identically in Flutter (`packages/flutter_bible_maps/`) and documented in `docs/BUNDLE_FORMAT.md`.
5. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Base Geometry, Topology, Hydrology & Road Network Fixes

### Problems Being Fixed
1. **Unpainted triangular gap on land:** In `data/eras/nt-palestine/regions.geojson`, `phoenicia` jumps from `[35.58, 33.42]` directly to `[35.54, 33.24]`, omitting `[35.58, 33.36]` shared by `gaulanitis` and `syria`—creating a visible cream sliver south of Mount Hermon.
2. **Awkward southwest desert cutoff & Carmel lobe:** `idumea` stops short of the coast south of Gaza (`[34.25, 31.33]`), `nabatea` terminates along a ruler-straight diagonal at `~34.7°E` behind the scale bar, and `judea` pokes north past Caesarea up to Haifa Bay.
3. **Kishon River pokes offshore into the Mediterranean Sea:** `river_kishon` ends at `[35.032, 32.83]` (`on_land=False` against NASADEM) and is a straight unlabeled slash crowding lower Galilee. Fix its geometry in `levant-ancient-hydro.geojson` (for future OT maps) and exclude it from `nt-palestine`.
4. **Compiled roads enter water & terminate abruptly:** After Chaikin smoothing, `coastal_road_north` enters the Mediterranean Sea (23 samples), `via_maris_galilee` enters Lake Hula (4 samples) and the Sea of Galilee (5 samples), and `jordan_valley_road` enters the Sea of Galilee (5 samples). Also `ridge_route` dead-ends at Nazareth and `decapolis_road` floats unconnected at Pella.
5. **Hydrology polish:** `river_jordan_upper` begins as a floating stub west of Caesarea Philippi; `lake_dead_sea`'s Lisan peninsula and southern basin look overly hooked; rivers are unsmoothed polygons; `bethany_beyond_jordan` sits on the Jordan River stroke.

### Files to Edit
* `data/eras/nt-palestine/regions.geojson`
* `data/physical/levant-ancient-hydro.geojson`
* `data/eras/nt-palestine/roads.geojson`
* `data/places.geojson`

### Step 1.1: Fix Region Topology & Borders (`data/eras/nt-palestine/regions.geojson`)
Replace the `coordinates[0][0]` ring of ONLY these 4 features (`phoenicia`, `judea`, `idumea`, `nabatea`) with the exact gap-free, overlap-free coordinates below (keep `galilee`, `gaulanitis`, `syria`, `samaria`, `perea`, `decapolis` unchanged):

1. **`phoenicia`** (closes `[35.58, 33.36]` tri-point and extends cleanly to Mount Carmel `32.66°N`):
   ```json
   [
     [33.4, 34.1],
     [35.62, 34.1],
     [35.61, 33.70],
     [35.58, 33.42],
     [35.58, 33.36],
     [35.54, 33.24],
     [35.42, 33.14],
     [35.24, 33.08],
     [35.16, 32.98],
     [35.14, 32.85],
     [35.08, 32.83],
     [35.032, 32.830],
     [35.06, 32.75],
     [35.12, 32.66],
     [34.96, 32.66],
     [33.4, 32.66],
     [33.4, 34.1]
   ]
   ```

2. **`judea`** (meets `phoenicia` cleanly at `32.66°N` south of Mount Carmel):
   ```json
   [
     [33.4, 32.66],
     [34.96, 32.66],
     [35.12, 32.66],
     [35.24, 32.58],
     [35.12, 32.56],
     [35.07, 32.5],
     [35.03, 32.4],
     [35.01, 32.25],
     [35.04, 32.12],
     [35.14, 32.05],
     [35.28, 32.01],
     [35.42, 32.02],
     [35.528, 32.040],
     [35.534, 31.990],
     [35.542, 31.945],
     [35.536, 31.900],
     [35.542, 31.860],
     [35.540, 31.835],
     [35.548, 31.795],
     [35.559, 31.760],
     [35.485, 31.590],
     [35.42, 31.6],
     [35.3, 31.59],
     [35.16, 31.6],
     [35.02, 31.59],
     [34.86, 31.54],
     [34.72, 31.49],
     [34.56, 31.43],
     [34.35, 31.38],
     [33.4, 31.38],
     [33.4, 32.66]
   ]
   ```

3. **`idumea`** (reaches the Mediterranean coast cleanly south of Gaza, eliminating the unpainted notch):
   ```json
   [
     [33.4, 31.38],
     [34.35, 31.38],
     [34.56, 31.43],
     [34.72, 31.49],
     [34.86, 31.54],
     [35.02, 31.59],
     [35.16, 31.6],
     [35.3, 31.59],
     [35.42, 31.6],
     [35.485, 31.590],
     [35.475, 31.468],
     [35.420, 31.340],
     [35.412, 31.265],
     [35.425, 31.180],
     [35.450, 31.095],
     [35.25, 31.08],
     [35.02, 31.1],
     [34.76, 31.14],
     [34.52, 31.17],
     [34.28, 31.22],
     [34.12, 31.26],
     [33.4, 31.26],
     [33.4, 31.38]
   ]
   ```

4. **`nabatea`** (extends smoothly across the Negev/Sinai incense-route corridor to `33.4°E`, eliminating the vertical seam behind the scale bar):
   ```json
   [
     [33.4, 31.26],
     [34.12, 31.26],
     [34.28, 31.22],
     [34.52, 31.17],
     [34.76, 31.14],
     [35.02, 31.1],
     [35.25, 31.08],
     [35.450, 31.095],
     [35.425, 31.180],
     [35.412, 31.265],
     [35.420, 31.340],
     [35.475, 31.468],
     [35.568, 31.468],
     [35.64, 31.460],
     [35.72, 31.474],
     [35.78, 31.64],
     [35.80, 31.82],
     [35.92, 31.86],
     [36.15, 31.84],
     [37.0, 31.84],
     [37.0, 30.4],
     [33.4, 30.4],
     [33.4, 31.26]
   ]
   ```

### Step 1.2: Fix Hydrology in `data/physical/levant-ancient-hydro.geojson`
Update these 3 features in `data/physical/levant-ancient-hydro.geojson` (leave `lake_sea_of_galilee`, `lake_hula`, `river_jordan`, `river_yarmuk`, `river_jabbok`, `river_arnon` intact):

1. **`river_kishon`** (curved onshore course ending cleanly on the NASADEM Haifa Bay shoreline at `[35.042, 32.812]`):
   ```json
   "coordinates": [
     [35.290, 32.575],
     [35.245, 32.605],
     [35.205, 32.648],
     [35.160, 32.678],
     [35.125, 32.725],
     [35.085, 32.765],
     [35.060, 32.795],
     [35.042, 32.812]
   ]
   ```

2. **`river_jordan_upper`** (originates cleanly at the Banias spring by Caesarea Philippi `[35.6939, 33.2472]` instead of a severed floating stub):
   ```json
   "coordinates": [
     [35.6939, 33.2472],
     [35.670, 33.232],
     [35.644, 33.205],
     [35.624, 33.165],
     [35.614, 33.125],
     [35.610, 33.088],
     [35.610, 33.050],
     [35.618, 33.015],
     [35.621, 32.980],
     [35.616, 32.945],
     [35.610, 32.915],
     [35.605, 32.888]
   ]
   ```

3. **`lake_dead_sea`** (authentic pre-1930 Survey of Western Palestine Lisan peninsula—broad blunt tongue from the eastern shore, narrow western strait, natural southern basin without the hooked claw):
   Replace `lake_dead_sea.geometry.coordinates[0]` with:
   ```json
   [
     [35.559, 31.765], [35.535, 31.764], [35.507, 31.755], [35.482, 31.737],
     [35.462, 31.710], [35.446, 31.678], [35.432, 31.648], [35.414, 31.622],
     [35.408, 31.602], [35.414, 31.572], [35.407, 31.546], [35.394, 31.516],
     [35.400, 31.474], [35.398, 31.430], [35.403, 31.385], [35.404, 31.345],
     [35.401, 31.305], [35.395, 31.270], [35.388, 31.238], [35.383, 31.205],
     [35.382, 31.170], [35.386, 31.138], [35.395, 31.112], [35.412, 31.094],
     [35.436, 31.087], [35.462, 31.088], [35.486, 31.097], [35.502, 31.115],
     [35.508, 31.142], [35.506, 31.172], [35.497, 31.196], [35.478, 31.214],
     [35.456, 31.224], [35.442, 31.242], [35.438, 31.268], [35.441, 31.298],
     [35.450, 31.326], [35.466, 31.346], [35.488, 31.356], [35.512, 31.354],
     [35.524, 31.338], [35.526, 31.318], [35.534, 31.314], [35.544, 31.326],
     [35.552, 31.355], [35.558, 31.392], [35.565, 31.432], [35.571, 31.468],
     [35.567, 31.500], [35.556, 31.538], [35.562, 31.584], [35.569, 31.632],
     [35.576, 31.680], [35.585, 31.720], [35.584, 31.748], [35.573, 31.761],
     [35.559, 31.765]
   ]
   ```

Then immediately run `npm run fetch:physical` (uses cached Natural Earth files in `.cache/natural-earth/`, requires zero network access!) so `data/physical/lakes-ancient.geojson` and `data/physical/rivers-10m.geojson` regenerate from the updated `levant-ancient-hydro.geojson`.

### Step 1.3: Fix Roads & Complete Road Network (`data/eras/nt-palestine/roads.geojson`)
Update these existing roads and add 2 connecting segments in `data/eras/nt-palestine/roads.geojson` (all mathematically verified to produce **0 water hits** against NASADEM land + lakes after 2 Chaikin smoothing passes!):

1. **`coastal_road_north`**:
   ```json
   "coordinates": [
     [34.7531, 32.0522],
     [34.795, 32.095],
     [34.835, 32.18],
     [34.875, 32.35],
     [34.8923, 32.5011],
     [34.965, 32.64],
     [35.025, 32.77],
     [35.085, 32.835],
     [35.105, 32.885],
     [35.0839, 32.9261],
     [35.135, 33.08],
     [35.215, 33.17],
     [35.242, 33.245],
     [35.225, 33.266],
     [35.201, 33.27],
     [35.225, 33.271],
     [35.245, 33.292],
     [35.260, 33.330],
     [35.280, 33.385],
     [35.318, 33.445],
     [35.365, 33.505],
     [35.3758, 33.5606]
   ]
   ```

2. **`via_maris_galilee`** (stays cleanly on Gennesaret plain NW of Sea of Galilee and west of Lake Hula):
   ```json
   "coordinates": [
     [34.9304, 32.105],
     [34.985, 32.28],
     [35.06, 32.45],
     [35.184, 32.585],
     [35.34, 32.66],
     [35.43, 32.75],
     [35.5075, 32.8392],
     [35.530, 32.872],
     [35.575, 32.8811],
     [35.582, 32.955],
     [35.584, 33.045],
     [35.588, 33.115],
     [35.635, 33.19],
     [35.6939, 33.2472],
     [35.95, 33.39],
     [36.2919, 33.5131]
   ]
   ```

3. **`jordan_valley_road`** (adds `[35.530, 32.872]` between Magdala and Capernaum so it never clips the Sea of Galilee):
   ```json
   "coordinates": [
     [35.4631, 31.8561],
     [35.465, 32.01],
     [35.44, 32.2],
     [35.47, 32.36],
     [35.4989, 32.4961],
     [35.515, 32.65],
     [35.5247, 32.7897],
     [35.5075, 32.8392],
     [35.530, 32.872],
     [35.575, 32.8811]
   ]
   ```

4. **`ridge_route`** (extend 1 hop north from Nazareth to Sepphoris `[35.2838, 32.7541]` so it joins the Galilean cross-road cleanly instead of dead-ending):
   Append `[35.2838, 32.7541]` to the end of `ridge_route.geometry.coordinates`.

5. **`decapolis_road`** (smooth intermediate waypoints between Gadara, Pella, Gerasa, and Philadelphia):
   ```json
   "coordinates": [
     [36.2919, 33.5131],
     [36.17, 33.20],
     [35.95, 32.90],
     [35.81, 32.73],
     [35.6778, 32.6555],
     [35.640, 32.550],
     [35.6167, 32.45],
     [35.755, 32.365],
     [35.8914, 32.2723],
     [35.920, 32.110],
     [35.9333, 31.95]
   ]
   ```

6. **`jericho_perea_road`** (update second waypoint to match nudged `bethany_beyond_jordan` east of the Jordan River):
   ```json
   "coordinates": [
     [35.4631, 31.8561],
     [35.562, 31.8372],
     [35.65, 31.79],
     [35.69, 31.69],
     [35.6242, 31.5675]
   ]
   ```

7. **Add 2 new features** to `roads.geojson`:
   ```json
   {
     "type": "Feature",
     "geometry": {
       "type": "LineString",
       "coordinates": [
         [35.0839, 32.9261],
         [35.155, 32.845],
         [35.225, 32.790],
         [35.2838, 32.7541],
         [35.3444, 32.7469],
         [35.435, 32.765],
         [35.5247, 32.7897]
       ]
     },
     "properties": {
       "id": "galilee_cross_road",
       "layer": "roads",
       "group": "galilee_cross",
       "confidence": "moderate",
       "source": "original-cc0",
       "notes": "East-west Roman highway linking Ptolemais, Sepphoris, Cana, and Tiberias."
     }
   },
   {
     "type": "Feature",
     "geometry": {
       "type": "LineString",
       "coordinates": [
         [35.4989, 32.4961],
         [35.560, 32.475],
         [35.6167, 32.45]
       ]
     },
     "properties": {
       "id": "pella_scythopolis_link",
       "layer": "roads",
       "group": "decapolis_road",
       "confidence": "moderate",
       "source": "original-cc0",
       "notes": "Jordan Valley crossing linking Scythopolis to Pella."
     }
   }
   ```

### Step 1.4: Nudge `bethany_beyond_jordan` (`data/places.geojson`)
In `data/places.geojson`, update `bethany_beyond_jordan`'s coordinates from `[35.5503, 31.8372]` to `[35.562, 31.8372]` so the diamond marker sits cleanly on the east bank instead of colliding with the Jordan River stroke.

### Done Check (WP-1)
Run:
```sh
npm run fetch:physical && npm run validate
```
MUST exit `0`.

---

## 2. WP-2: Schema Extensions, Theme Overhaul (`print-bw`, `print-color`, `app-dark`) & i18n Legend Entry

### Problems Being Fixed
1. `print-bw` region fills (`#f1f1f1`–`#fefefe`) collapse to white on printers/photocopiers; region borders (`2 3`) are drawn over coastlines, missing from the legend, and confused with uncertain roads (`4.5 3`); thin tributaries (`1.0px`) blend into roads (`1.0px`).
2. Print themes (`print-color`, `print-bw`) lack a white outer paper margin (`outerBg`), double neatline (`double`), and bordered title cartouche (`ui.titlePanel`).
3. `app-dark` water labels use a dark halo (`#10171f`) that makes a faint dark rectangle on `#172431` lakes, and mountain triangles have low contrast on dark land.

### Files to Edit
* `scripts/lib/schemas.ts`
* `themes/print-bw.json`
* `themes/print-color.json`
* `themes/app-dark.json`
* `i18n/en.json`, `i18n/es.json`, `i18n/he.json`, `i18n/ar.json`

### Step 2.1: Update `scripts/lib/schemas.ts`
Make these exact additions (all optional fields so existing configs stay valid):

1. In `LayerFilter`, add:
   ```ts
   excludeIds: z.array(z.string()).optional(),
   ```
2. In `Theme`:
   - Under `roads`:
     ```ts
     roads: Stroke.extend({
       dash: z.string().nullable(),
       uncertainDash: z.string(),
       casing: z.string().optional(),
       casingWidth: z.number().optional(),
     }),
     ```
   - Under `waterLabel`:
     ```ts
     waterLabel: z.object({ fill: z.string(), halo: z.string().optional() }),
     ```
   - Under `ui`:
     ```ts
     ui: z.object({
       text: z.string(),
       panel: z.string(),
       panelStroke: z.string(),
       panelOpacity: z.number(),
       titlePanel: z.boolean().optional(),
     }),
     ```
   - Under `frame`:
     ```ts
     frame: z
       .object({
         stroke: z.string(),
         strokeWidth: z.number(),
         inset: z.number(),
         outerBg: z.string().optional(),
         double: z.boolean().optional(),
       })
       .optional(),
     ```
3. In `Bundle.shape.layers` (on the `polygon` variant):
   Add optional `innerBorders: z.string().optional()` right after `future`:
   ```ts
   z.object({
     id: z.string(),
     kind: z.literal("polygon"),
     defaultVisible: z.boolean(),
     future: z.boolean().optional(),
     innerBorders: z.string().optional(),
     features: z.array(PolygonFeature),
   }),
   ```

### Step 2.2: Replace `themes/print-bw.json`
Photocopy-safe black-and-white cartography: medium-gray water (`#c8c8c8`), distinguishable light-to-mid grayscale regions (`#e6e6e6`–`#fdfdfd`), interior-only dash-dot region boundaries (`6 2.5 1.5 2.5`), bold dark rivers (`2.0px #1a1a1a`), **double-cased ancient roads** (`#ffffff` core inside `#444444` casing), clean white outer paper margin (`inset: 22`, `outerBg: "#ffffff"`, `double: true`), and a bordered title cartouche (`titlePanel: true`):

```json
{
  "id": "print-bw",
  "name": "Print Black & White",
  "print": true,
  "fontFamily": "'Noto Serif', 'Noto Serif Hebrew', 'Noto Naskh Arabic', serif",
  "background": "#c8c8c8",
  "land": { "fill": "#ffffff", "stroke": "#1a1a1a", "strokeWidth": 1.0 },
  "lakes": { "fill": "#c8c8c8", "stroke": "#1a1a1a", "strokeWidth": 0.95 },
  "waterline": { "stroke": "#8f8f8f", "width": 7, "opacity": 0.42 },
  "rivers": { "stroke": "#1a1a1a", "strokeWidth": 2.0, "tributaryWidth": 1.25 },
  "regions": {
    "fills": ["#ececec", "#fcfcfc", "#e6e6e6", "#f5f5f5", "#eaeaea", "#f8f8f8", "#e8e8e8", "#f2f2f2", "#e4e4e4", "#f0f0f0"],
    "opacity": 1.0,
    "stroke": "#555555",
    "strokeWidth": 0.9,
    "strokeDash": "6 2.5 1.5 2.5"
  },
  "modernBorders": { "stroke": "#000000", "strokeWidth": 0.9, "dash": "1 3 6 3" },
  "roads": {
    "stroke": "#ffffff",
    "strokeWidth": 0.9,
    "casing": "#444444",
    "casingWidth": 2.3,
    "dash": null,
    "uncertainDash": "4.5 3"
  },
  "routeColors": {
    "journey_1": "#000000",
    "journey_2": "#333333",
    "journey_3": "#1a1a1a",
    "voyage_rome": "#444444"
  },
  "marker": { "fill": "#000000", "stroke": "#ffffff", "strokeWidth": 1.2, "hollowFill": "#ffffff", "hollowStroke": "#000000" },
  "mountain": { "fill": "#4a4a4a", "stroke": "#000000" },
  "label": { "fill": "#000000", "halo": "#ffffff", "haloWidth": 3.0 },
  "regionLabel": { "fill": "#222222", "opacity": 0.85, "letterSpacing": 3.5, "uppercase": true },
  "waterLabel": { "fill": "#111111" },
  "ui": { "text": "#000000", "panel": "#ffffff", "panelStroke": "#222222", "panelOpacity": 1, "titlePanel": true },
  "frame": { "stroke": "#1a1a1a", "strokeWidth": 1.4, "inset": 22, "outerBg": "#ffffff", "double": true }
}
```

### Step 2.3: Update `themes/print-color.json` & `themes/app-dark.json`
1. **`themes/print-color.json`**:
   - Update `"ui"` to add `"titlePanel": true`:
     ```json
     "ui": { "text": "#000000", "panel": "#ffffff", "panelStroke": "#6f6753", "panelOpacity": 0.92, "titlePanel": true },
     ```
   - Update `"frame"` to enable the 22px white outer paper margin + double neatline:
     ```json
     "frame": { "stroke": "#5c5340", "strokeWidth": 1.4, "inset": 22, "outerBg": "#ffffff", "double": true }
     ```
2. **`themes/app-dark.json`**:
   - Update `"mountain"` for better contrast on dark land:
     ```json
     "mountain": { "fill": "#c2a278", "stroke": "#3a2e1f" },
     ```
   - Update `"waterLabel"` to match lake fill as its halo (eliminating the dark-rectangle artifact on Dead Sea and Lake Hula):
     ```json
     "waterLabel": { "fill": "#86b8da", "halo": "#172431" },
     ```

### Step 2.4: Add `legend_region_border` to All 4 `i18n/*.json` Files
Add the following key inside `"ui"` immediately after `"legend_road_uncertain"` in each file:
* `i18n/en.json`: `"legend_region_border": "Region boundary",`
* `i18n/es.json`: `"legend_region_border": "Límite regional",`
* `i18n/he.json`: `"legend_region_border": "גבול אזור",`
* `i18n/ar.json`: `"legend_region_border": "حدود المنطقة",`

### Done Check (WP-2)
Run `npm run typecheck && npm run validate` — MUST exit `0`.

---

## 3. WP-3: Build Pipeline Upgrades & Automated Cartographic QC (`scripts/build-bundles.ts`)

### Problems Being Fixed
1. `build-bundles.ts` cannot filter out `river_kishon` per map (`excludeIds`).
2. Rivers are unsmoothed polygonal lines.
3. Regions have no interior-only boundary path (`innerBorders`), forcing `print-bw` to stroke coastlines and map edges.
4. `build-bundles.ts` does not automatically detect compiled roads entering water, offshore river endpoints, or interior land gaps between regions.
5. `graticuleTicks` are computed at `0` and `W`/`H` instead of the print neatline margin (`22`).

### Files to Edit
* `scripts/build-bundles.ts`

### Step 3.1: Honor `excludeIds`, Smooth Rivers, and Compute `innerBorders`
Make these exact changes in `scripts/build-bundles.ts`:

1. **Helper for `excludeIds`:**
   ```ts
   function filterByExcludeIds(fc: Fc, excludeIds?: string[]): Fc {
     if (!excludeIds?.length) return fc;
     const drop = new Set(excludeIds);
     return {
       ...fc,
       features: fc.features.filter((f) => !drop.has(String(f.properties?.id ?? ""))),
     };
   }
   ```
   Apply `filterByExcludeIds(fc, layer.filter?.excludeIds)` both when loading `rivers` for `riverSegs` AND during layer assembly for all `polygon`/`line` layers!

2. **Smooth rivers (1 gentle Chaikin pass keeping start/end fixed):**
   - When collecting `riverSegs` AND when building `d` for `layer.id === "rivers"`:
     ```ts
     const smoothRiver = (coords: Pos[]): Pos[] => smoothLine(coords.map(project), new Set(), 1);
     ```
     Use `ringPath(smoothRiver(f.geometry.coordinates as Pos[]), false)` for `LineString` (and map over parts for `MultiLineString`).

3. **Compute `innerBorders` on the `regions` layer:**
   Right after `if (layer.clipToLand) fc = await clipToLand(fc, landFc);` when `layer.id === "regions"`:
   ```ts
   let innerBorders: string | undefined;
   if (layer.id === "regions" && fc.features.length > 1) {
     const ibOut = await ms(
       "-i in.json -innerlines -o out.json format=geojson precision=0.0001",
       { "in.json": JSON.stringify(fc) },
     );
     const ibFc = toFc(JSON.parse(ibOut["out.json"]!));
     const parts = ibFc.features
       .map((f) => geometryPath(f.geometry, project))
       .filter(Boolean);
     if (parts.length > 0) innerBorders = parts.join("");
   }
   ```
   Include `if (innerBorders) layerObj.innerBorders = innerBorders;` on the emitted `polygon` layer object.

4. **Compute `graticuleTicks` along the neatline inset (`const TICK_INSET = 22`):**
   - In `graticuleTicks` calculation, evaluate `solveY(TICK_INSET, lat)`, `solveY(W - TICK_INSET, lat)`, `solveX(TICK_INSET, lon)`, and `solveX(H - TICK_INSET, lon)`, emitting every tick strictly inside `[TICK_INSET + 24, (W|H) - TICK_INSET - 24]` so all `31°N–33°N` and `34°E–36°E` ticks align to 0.1px on the neatline!

### Step 3.2: Add Automated Cartographic QC Gates
Right after step 5 (line-crossing diagnostic audit) in `buildMap()`, add three automated geometry checks (all enforced alongside `collisions` and `underwaterCount` when `--allow-warnings` is not passed):

1. **Compiled road-in-water check (`roadWaterHits`):**
   - Sample every segment of `roadSegs` at 3px intervals, skipping points within `2.5px` of any active city/town/site marker (coastal ports sit on the shoreline) and points outside `[4, W - 4] × [4, H - 4]`.
   - Increment `roadWaterHits` if `isWater(x, y)` is true; push a warning with the first offending coordinates if `roadWaterHits > 0`.

2. **Offshore river-endpoint check (`offshoreRiverEnds`):**
   - For each clipped river feature in `geoByLayer.get("rivers")`, check its projected first and last coordinates: if strictly inside `[4, W - 4] × [4, H - 4]` and `!landMask.contains(x, y)`, increment `offshoreRiverEnds` and push a warning naming the river ID.

3. **Interior region gap/overlap check (`regionGaps`, `regionOverlaps`):**
   - If `geoByLayer.get("regions")` exists, build a `Mask` per region polygon in projected coordinates and sample an `12px` grid across `[30, W - 30] × [30, H - 30]` where `!isWater(x, y)`:
     - Count how many regions contain `(x, y)`.
     - If `count === 0` -> increment `regionGaps`; if `count > 1` -> increment `regionOverlaps`.
   - Push warnings if `regionGaps > 0` or `regionOverlaps > 0`.

4. **Log & gate:**
   Print:
   ```ts
   console.log(
     `  geometry QC: roadWaterHits=${roadWaterHits}; offshoreRiverEnds=${offshoreRiverEnds}; regionGaps=${regionGaps}; regionOverlaps=${regionOverlaps}`,
   );
   ```
   Fail the build (unless `--allow-warnings`) if ANY of `collisions`, `allVariantCollisions`, `underwaterCount`, `roadWaterHits`, `offshoreRiverEnds`, `regionGaps`, or `regionOverlaps` is `> 0`.

### Done Check (WP-3)
Run `npm run typecheck` — MUST exit `0`. (We will run `npm run build` after WP-5 updates `nt-palestine.map.json`, or run `npm run build -- --allow-warnings` here to verify `geometry QC: roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0` immediately!)

---

## 4. WP-4: Renderer Upgrades (`scripts/lib/render.ts`)

### Problems Being Fixed
1. No SVG `<clipPath>` (map bleeds outside neatline frame and overflows artboard in Inkscape/Illustrator).
2. Missing graticule ticks on top/bottom/right edges due to inside-frame furniture collisions.
3. Flat 1-band coastal waterline; cutout-sticker title halo on print themes; uncased B&W roads; region borders drawn on coastlines and missing from legend.
4. RTL flaws: Hebrew stripped of letter-spacing; weak Arabic region hierarchy; `(?)`/`(؟)` colliding with hollow markers when anchored right of marker.

### Files to Edit
* `scripts/lib/render.ts`

### Step 4.1: Add `<defs><clipPath id="map-clip">` & White Outer Margin
In `renderSvg()`:
1. Compute the clip rect before emitting layers:
   ```ts
   const inset = theme.frame?.outerBg ? theme.frame.inset : 0;
   const clipW = W - inset * 2;
   const clipH = H - inset * 2;
   ```
2. Immediately after `<title>...</title>`, emit:
   ```ts
   out.push(
     `<defs><clipPath id="map-clip"><rect x="${inset}" y="${inset}" width="${clipW}" height="${clipH}"/></clipPath></defs>`,
   );
   if (theme.frame?.outerBg) {
     out.push(`<rect id="page-bg" width="${W}" height="${H}" fill="${theme.frame.outerBg}"/>`);
   }
   out.push(`<g id="map-content" clip-path="url(#map-clip)">`);
   ```
3. Close `out.push("</g>");` AFTER all geographic layers AND inside-frame furniture (`title`, `northArrow`, `scaleBar`, `legend`), and THEN draw the `#map-frame` (double neatline) + `#graticule-ticks` OUTSIDE `<g id="map-content">` so ticks and labels sit cleanly in the white outer margin!

### Step 4.2: Upgrade Coastal Waterline, Interior Region Borders & Cased Roads
1. **3-step feathered coastal waterline (`layer.id === "land"`):**
   Replace the single waterline pass with 3 concentric strokes behind the land fill:
   ```ts
   if (layer.id === "land" && theme.waterline) {
     const wl = theme.waterline;
     const steps: [number, number][] = [
       [wl.width * 2.8, wl.opacity * 0.28],
       [wl.width * 1.8, wl.opacity * 0.55],
       [wl.width * 0.9, wl.opacity],
     ];
     for (const [sw, op] of steps) {
       for (const f of layer.features) {
         rows.push(
           `<path d="${f.d}" fill="none" stroke="${wl.stroke}" stroke-width="${r1(sw)}" stroke-opacity="${Number(op.toFixed(2))}" stroke-linejoin="round"/>`,
         );
       }
     }
   }
   ```

2. **Interior-only region borders (`layer.id === "regions"`):**
   - Always render region polygon fills with `stroke="none"`.
   - After the polygon fill loop, if `theme.regions.stroke && layer.innerBorders`:
     ```ts
     rows.push(
       `<path data-id="region-inner-borders" d="${layer.innerBorders}" fill="none" stroke="${theme.regions.stroke}" stroke-width="${theme.regions.strokeWidth}"${theme.regions.strokeDash ? ` stroke-dasharray="${theme.regions.strokeDash}"` : ""} stroke-linecap="round" stroke-linejoin="round"/>`,
     );
     ```

3. **Cased B&W roads (`layer.id === "roads"`):**
   When `layer.id === "roads"` and `theme.roads.casing && theme.roads.casingWidth`:
   - Collect solid roads and uncertain roads separately:
     - First emit casing `<path>` for every solid road (`stroke="${ro.casing}"`, `stroke-width="${ro.casingWidth}"`, `stroke-linecap="round"`, `stroke-linejoin="round"`).
     - Then emit inner core `<path>` for every solid road (`stroke="${ro.stroke}"`, `stroke-width="${ro.strokeWidth}"`, `stroke-linecap="round"`, `stroke-linejoin="round"`).
     - Then emit every uncertain road as a single dashed `<path>` (`stroke="${ro.casing}"`, `stroke-width="${Math.max(1.1, ro.strokeWidth + 0.3)}"`, `stroke-dasharray="${ro.uncertainDash}"`).
   - When `theme.roads.casing` is NOT set (`print-color`, `app-light`, `app-dark`), keep the existing single-pass road rendering unchanged.

### Step 4.3: Water Label Halo Override & RTL Typography Improvements
1. **Water-label halo:**
   Add optional halo parameter to `haloAttrs(fill, halo = theme.label.halo)` and pass `theme.waterLabel.halo ?? theme.label.halo` for water labels (`!isRegion`).
2. **Hebrew letter-spacing & Arabic region hierarchy (`layer.kind === "label"`):**
   ```ts
   const isArabic = tr._meta.lang === "ar";
   const size = isRegion
     ? (isArabic ? ty.region + 2 : ty.region)
     : f.importance === 3
       ? Number((ty.water * 0.8).toFixed(1))
       : ty.water;
   if (isRegion) {
     const ls = isArabic ? 0 : theme.regionLabel.letterSpacing;
     const fw = isArabic ? "700" : "600";
     const op = isArabic ? Number((theme.regionLabel.opacity * 0.85).toFixed(2)) : theme.regionLabel.opacity;
     const regionText = theme.regionLabel.uppercase && !rtl ? label.toLocaleUpperCase(tr._meta.lang) : label;
     rows.push(
       text(regionText, f.label.x, f.label.y, f.label.anchor, size, ` data-id="${esc(f.id)}" fill="${theme.regionLabel.fill}" fill-opacity="${op}" font-weight="${fw}" letter-spacing="${ls}"`, f.label.rotation, f.label.twoLine),
     );
   }
   ```
3. **RTL hollow-marker label clearance (`layer.kind === "point"`):**
   When placing point labels:
   ```ts
   const labelX = rtl && hollow && f.label.anchor === "left" ? Number((f.label.x + 5).toFixed(1)) : f.label.x;
   ```
   Pass `labelX` instead of `f.label.x` to `text(...)` so `(?)`/`(؟)` never crowds the hollow marker circle in Hebrew or Arabic.

### Step 4.4: Title Cartouche, B&W Legend Row, Double Neatline & Outer-Margin Graticule Ticks
Update `furniture()` (split into `innerFurniture()` inside `#map-content` and `frameFurniture()` outside `#map-content`):

1. **Title Cartouche (`theme.ui.titlePanel`):**
   - If `theme.ui.titlePanel` is true:
     ```ts
     const titleStr = tr.maps[bundle.id]?.title ?? bundle.id;
     const padX = 18;
     const estW = Math.round(Math.max(220, Math.min(W - 150, [...titleStr].length * (rtl ? 10.5 : 11.6) + padX * 2)));
     const boxX = inset + 12;
     const boxY = inset + 12;
     const boxH = 44;
     const tx = rtl ? boxX + estW - padX : boxX + padX;
     const tAnchor: LabelPos["anchor"] = rtl ? "right" : "left";
     rows.push(
       `<g id="title-cartouche"><rect x="${boxX}" y="${boxY}" width="${estW}" height="${boxH}" rx="4" fill="${ui.panel}" fill-opacity="${ui.panelOpacity}" stroke="${ui.panelStroke}" stroke-width="1"/>` +
         text(titleStr, tx, boxY + 29, tAnchor, 21, ` font-weight="700" fill="${ui.text}"`) +
         `</g>`,
     );
     ```
   - Else (app themes): keep the existing open title `text(titleStr, f.title.x, f.title.y, "left", 24, ...)`.

2. **Legend with Cased Road Symbol & Optional `legend_region_border` Row:**
   - Update `legend_road` symbol: if `theme.roads.casing && theme.roads.casingWidth`, draw the casing path + inner core path cleanly so the legend matches cased B&W roads!
   - Update `legend_road_uncertain` symbol: stroke with `theme.roads.casing ?? theme.roads.stroke`.
   - If `theme.regions.stroke` is non-null, push an extra legend item:
     ```ts
     {
       key: "legend_region_border",
       sym: (cx, cy) =>
         `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" fill="none" stroke="${theme.regions.stroke}" stroke-width="${theme.regions.strokeWidth}" stroke-dasharray="${theme.regions.strokeDash}" stroke-linecap="round"/>`,
     }
     ```
   - Compute dynamic height anchored to the bottom of `lg`:
     ```ts
     const lgHeight = 46 + items.length * 20 + 8;
     const lgY = lg.y + lg.height - lgHeight;
     ```
     Use `lgY` and `lgHeight` for the legend `<rect>`, title, and row positions so adding the B&W row grows upward cleanly and never touches the bottom neatline.

3. **Double Neatline & Outer-Margin Graticule Ticks (`frameFurniture()`):**
   ```ts
   if (theme.frame) {
     const { stroke, strokeWidth, inset: fi, outerBg, double } = theme.frame;
     const fRows: string[] = [`<g id="layer-frame">`];
     fRows.push(
       `<rect id="map-frame" x="${fi}" y="${fi}" width="${W - fi * 2}" height="${H - fi * 2}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}"/>`,
     );
     if (double && fi >= 6) {
       const o = fi - 3.5;
       fRows.push(
         `<rect id="map-frame-outer" x="${o}" y="${o}" width="${W - o * 2}" height="${H - o * 2}" fill="none" stroke="${stroke}" stroke-width="0.7"/>`,
       );
     }
     if (theme.print && f.graticuleTicks?.length) {
       const tickParts: string[] = [];
       const outerEdge = double && fi >= 6 ? fi - 3.5 : fi;
       const tAttr = `fill="${stroke}" fill-opacity="0.85" direction="ltr"`;
       for (const t of f.graticuleTicks) {
         if (outerBg && fi >= 18) {
           // Clean outer-margin ticks & labels (ALL edges, zero collisions with map furniture!)
           if (t.edge === "left") {
             tickParts.push(
               `<line x1="${outerEdge}" y1="${t.pos}" x2="${outerEdge - 3.5}" y2="${t.pos}" stroke="${stroke}" stroke-width="0.8"/>`,
               `<text x="${r1(outerEdge / 2 - 1)}" y="${t.pos}" text-anchor="middle" font-size="8" transform="rotate(-90 ${r1(outerEdge / 2 - 1)} ${t.pos})" ${tAttr}>${esc(t.label)}</text>`,
             );
           } else if (t.edge === "right") {
             const rx = W - outerEdge;
             const lx = W - outerEdge / 2 + 1;
             tickParts.push(
               `<line x1="${rx}" y1="${t.pos}" x2="${rx + 3.5}" y2="${t.pos}" stroke="${stroke}" stroke-width="0.8"/>`,
               `<text x="${r1(lx)}" y="${t.pos}" text-anchor="middle" font-size="8" transform="rotate(90 ${r1(lx)} ${t.pos})" ${tAttr}>${esc(t.label)}</text>`,
             );
           } else if (t.edge === "top") {
             tickParts.push(
               `<line x1="${t.pos}" y1="${outerEdge}" x2="${t.pos}" y2="${outerEdge - 3.5}" stroke="${stroke}" stroke-width="0.8"/>`,
               `<text x="${t.pos}" y="${r1(outerEdge - 6)}" text-anchor="middle" font-size="8" ${tAttr}>${esc(t.label)}</text>`,
             );
           } else if (t.edge === "bottom") {
             const by = H - outerEdge;
             tickParts.push(
               `<line x1="${t.pos}" y1="${by}" x2="${t.pos}" y2="${by + 3.5}" stroke="${stroke}" stroke-width="0.8"/>`,
               `<text x="${t.pos}" y="${r1(by + 11.5)}" text-anchor="middle" font-size="8" ${tAttr}>${esc(t.label)}</text>`,
             );
           }
         }
       }
       if (tickParts.length) fRows.push(`<g id="graticule-ticks">${tickParts.join("")}</g>`);
     }
     fRows.push(`</g>`);
     out.push(...fRows);
   }
   ```

### Done Check (WP-4)
Run `npm run typecheck` — MUST exit `0`.

---

## 5. WP-5: `nt-palestine` Config & Label Placement Polish (`maps/nt-palestine.map.json`)

### Problems Being Fixed
1. Exclude `river_kishon` from `nt-palestine` (de-clutters Galilee; eliminates crossings with `Sepphoris` and `Nazareth`).
2. Shift `furniture` slightly inward to harmonize with the 22px print neatline.
3. Fix every remaining label placement issue:
   - `Mount Carmel` floating in the sea (`dx: -24`) -> move onto land tucked directly beside/below its triangle!
   - `Cana (?)`, `Nain`, `Scythopolis`, `Mount Gerizim`, `PHOENICIA`, `SAMARIA`, `SYRIA`/`Damascus`, `Qumran`, and `Chorazin`/`Capernaum` crowding or crossing roads.

### Files to Edit
* `maps/nt-palestine.map.json`

### Step 5.1: Exclude `river_kishon` & Update Furniture Coordinates
1. On the `"rivers"` layer in `maps/nt-palestine.map.json`, add `"filter": { "excludeIds": ["river_kishon"] }`:
   ```json
   {
     "id": "rivers",
     "type": "line",
     "source": "physical/rivers-10m.geojson",
     "filter": { "excludeIds": ["river_kishon"] },
     "defaultVisible": true
   }
   ```
2. Update `"furniture"` so everything sits with balanced breathing room inside the 22px print neatline:
   ```json
   "furniture": {
     "title": { "x": 38, "y": 54 },
     "northArrow": { "x": 936, "y": 86 },
     "scaleBar": { "x": 42, "y": 1178, "kmChoices": [10, 20, 25, 50, 100] },
     "legend": { "x": 694, "y": 998, "width": 270, "height": 214 }
   }
   ```

### Step 5.2: Refine `labelOverrides` in `maps/nt-palestine.map.json`
Apply these targeted updates inside `labelOverrides` (and then run `npm run build` and fine-tune if any collision or line crossing appears in the diagnostic log or zoomed visual crops):

- `"phoenicia"`: `{ "anchor": "center", "dx": 72, "dy": 14 }` (shifts `P` east of `coastal_road_north`, centered cleanly over Phoenicia).
- `"syria"`: `{ "anchor": "center", "dx": -46, "dy": -14 }` (creates generous vertical clearance above `Damascus`).
- `"samaria"`: `{ "anchor": "center", "dx": -34, "dy": 32 }` (clears `via_maris_galilee` on the left and `Mount Gerizim` on the right).
- `"mount_carmel"`: `{ "anchor": "left", "dx": 10, "dy": 14, "twoLine": true }` (puts `Mount / Carmel` cleanly ON LAND right beside its triangle—no longer floating in the Mediterranean Sea! Verify it clears `Sepphoris`, `Nazareth`, and `coastal_road_north`).
- `"chorazin"`: `{ "anchor": "right", "dx": -8, "dy": -10 }` (adds 3px extra breathing room above `Capernaum`).
- `"cana_kafr_kanna"`: `{ "anchor": "left", "dx": 8, "dy": -8, "twoLine": true }` (lifts `Cana (?)` slightly up off the `via_maris_galilee` diagonal—verify visually across EN/ES/HE/AR that it clears `Tiberias`, `Sepphoris`, and the Galilean cross-road; if `"anchor": "center", "dx": 0, "dy": -14` is cleaner, prefer whichever achieves 0 road crossings!).
- `"nain"`: `{ "anchor": "right", "dx": -8, "dy": 4 }` (or `{ "anchor": "left", "dx": 8, "dy": 4 }`—pick the side completely clear of `via_maris_galilee` and `ridge_route`!).
- `"scythopolis"`: `{ "anchor": "right", "dx": -9, "dy": -4 }` (or `{ "anchor": "left", "dx": 8, "dy": 12 }`—pick whichever clears both `ridge_route` and `pella_scythopolis_link`!).
- `"mount_gerizim"`: `{ "anchor": "left", "dx": 10, "dy": 12, "twoLine": true }` (pushes `Mount / Gerizim` 2px further east off `ridge_route`).
- `"qumran"`: `{ "anchor": "right", "dx": -8, "dy": 10 }` (or `{ "anchor": "center", "dx": -18, "dy": 16 }`—ensures clear visual separation below `Bethany` and unmistakable association with the Qumran diamond).

### Done Check (WP-5)
Run:
```sh
npm run build && npm run validate
```
MUST exit `0` with:
- `collisions: 0; all-variant collisions: 0; underwater: 0`
- `geometry QC: roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0`
- `line crossings (diagnostic)`: `rivers=0`, and `roads` minimized (`<= 3` unavoidable dense-cluster tangents; specifically `mount_carmel`, `phoenicia`, `samaria`, `nazareth`, `sepphoris`, `nain`, `cana_kafr_kanna` MUST NOT appear!).

---

## 6. WP-6: Flutter Package & Documentation Parity

### Files to Edit
* `packages/flutter_bible_maps/lib/src/models.dart`
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `packages/flutter_bible_maps/test/models_test.dart`
* `docs/BUNDLE_FORMAT.md`

### Step 6.1: Update `packages/flutter_bible_maps/lib/src/models.dart`
1. On `BibleMapLayer`: add `final String? innerBorders;` (parsed from `json['innerBorders'] as String?`).
2. On `BibleMapTheme`: add optional fields with defaults:
   - `final Color? roadCasing;` (`roads['casing']`)
   - `final double roadCasingWidth;` (`roads['casingWidth']`, default `0.0`)
   - `final Color? waterLabelHalo;` (`waterLabel['halo']`)
   - `final bool uiTitlePanel;` (`ui['titlePanel']`, default `false`)
   - `final Color? frameOuterBg;` (`frame['outerBg']`)
   - `final bool frameDouble;` (`frame['double']`, default `false`)

### Step 6.2: Update `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
Mirror EVERY WP-4 change identically:
1. In `CompiledBibleMap`: also parse `innerBordersPaths`:
   ```dart
   innerBordersPaths = {
     for (final layer in bundle.layers)
       if (layer.kind == BibleMapLayerKind.polygon && layer.innerBorders != null)
         layer.id: parseSvgPath(layer.innerBorders!),
   };
   ```
2. In `BibleMapTextCache.build`:
   - Region labels: `final isArabic = translations.lang == 'ar';` -> `fontSize: isArabic ? ty.regionSize + 2 : ty.regionSize`, `fontWeight: isArabic ? FontWeight.w700 : FontWeight.w600`, `color: _withAlpha(theme.regionLabelFill, isArabic ? theme.regionLabelOpacity * 0.85 : theme.regionLabelOpacity)`, `letterSpacing: isArabic ? 0.0 : theme.regionLabelLetterSpacing`.
   - Water labels: `haloColor: theme.waterLabelHalo ?? theme.labelHalo`.
   - Title: when `theme.uiTitlePanel` is true, lay out `ui:title` at `fontSize: 21`, `fontWeight: FontWeight.w700`, `haloColor: null, haloWidth: 0`.
   - Legend: also cache `'ui:legend_region_border'` when `theme.regionStroke != null`.
3. In `BibleMapPainter.paint`:
   - Compute `final inset = theme.frameOuterBg != null ? theme.frameInset : 0.0;`.
   - If `theme.frameOuterBg != null`, fill `Offset.zero & vp` with `theme.frameOuterBg!`.
   - Save canvas, apply `canvas.clipRect(Rect.fromLTWH(inset, inset, vp.width - inset * 2, vp.height - inset * 2))`, draw all layers + inner furniture (`title`, `northArrow`, `scaleBar`, `legend`), restore clip, THEN paint `_paintFrame(canvas)` outside the clip!
4. In `_paintPolygons`:
   - `land`: 3-step feathered waterline (`[2.8, 0.28]`, `[1.8, 0.55]`, `[0.9, 1.0]`).
   - `regions`: fill polygons with NO stroke; then if `theme.regionStroke != null` and `compiled.innerBordersPaths[layer.id] != null`, draw the dashed `innerBorders` path once.
5. In `_paintLines`:
   - `roads`: when `theme.roadCasing != null && theme.roadCasingWidth > 0`, draw solid road casings first, solid road inner cores second, and uncertain roads dashed in `theme.roadCasing!`.
6. In `_paintPoints`:
   - When `translations.isRtl && hollow && f.label.anchor == BibleMapAnchor.left`, offset `f.label.x + 5.0`.
7. In `_paintFurniture` & `_paintFrame`:
   - Draw the bordered title cartouche when `theme.uiTitlePanel` is true (`boxX = inset + 12`, `boxY = inset + 12`, `boxH = 44`, `boxW = math.max(220.0, title.lines.first.fill.width + 36.0)`).
   - Draw cased road legend symbol when `theme.roadCasing != null`, append `legend_region_border` when `theme.regionStroke != null`, and anchor dynamic legend height to `lg.bottom`.
   - Draw double neatline (`frameDouble`) + outer-margin rotated/horizontal `8px` graticule ticks on all 4 edges when `theme.frameOuterBg != null && inset >= 18`.

### Step 6.3: Update `packages/flutter_bible_maps/test/models_test.dart` & `docs/BUNDLE_FORMAT.md`
1. Add assertions in `models_test.dart` verifying `innerBorders`, `roadCasing`, `waterLabelHalo`, `uiTitlePanel`, `frameOuterBg`, and `frameDouble` parse cleanly from real `dist/bundles/nt-palestine.bundle.json` and `themes/*.json`, and that `BibleMapPainter` paints all 4 themes without error.
2. Document `polygon.innerBorders`, `Theme.roads.casing`, `Theme.waterLabel.halo`, `Theme.ui.titlePanel`, `Theme.frame.outerBg`/`double`, and 3-step feathered `waterline` in `docs/BUNDLE_FORMAT.md`.

### Done Check (WP-6)
Run inside `packages/flutter_bible_maps/`:
```sh
flutter analyze && flutter test
```
MUST exit `0`.

---

## 7. WP-7: Unit Tests, Full Export & Mandatory Visual Verification Gate

### Files to Edit
* `scripts/lib/render.test.ts`

### Step 7.1: Expand `scripts/lib/render.test.ts`
Add unit test assertions verifying:
1. `<clipPath id="map-clip">` is emitted on all themes; `print-color` and `print-bw` emit `#page-bg`, `#map-frame-outer` (double neatline), `#title-cartouche`, and all 6 expected graticule labels (`31°N`, `32°N`, `33°N`, `34°E`, `35°E`, `36°E`).
2. `land` waterline emits 3 stepped strokes before the land fill.
3. `print-bw` emits `data-id="region-inner-borders"`, cased road strokes (`stroke="#444444"` followed by `stroke="#ffffff"`), and the `>Region boundary</text>` legend entry (while `print-color` omits `Region boundary`).
4. Hebrew (`he`) retains `letter-spacing="3.5"` on region labels while Arabic (`ar`) uses `letter-spacing="0"` and `font-size="19"` (`ty.region + 2`).
5. `nt-palestine` bundle excludes `river_kishon`.

### Step 7.2: Full End-to-End Build & Verification Matrix
Run every command in exact order — **every command MUST exit `0`**:

```sh
npm run fetch:physical
npm run build
npm run export:print
npm run validate
npm run typecheck
npm test
npm run build:web
```

If Flutter SDK is installed:
```sh
cd packages/flutter_bible_maps && flutter analyze && flutter test
```

### Step 7.3: Mandatory Visual Inspection Checklist
Generate high-res crops (Galilee, Judea/Samaria, North Levant, South Levant, Bottom Furniture) and visually inspect `print-color.en.png`, `print-bw.en.png`, `print-color.es.png`, `print-color.he.png`, `print-color.ar.png`, `print-bw.he.png`, `app-light.en.png`, and `app-dark.en.png` under `dist/png/nt-palestine/` plus `print-color.en.pdf`:

* [ ] **Zero Region Gaps & Clean Borders:** Zero cream sliver under `PHOENICIA` / Mount Hermon; `Idumea` meets the coast smoothly south of Gaza; `Nabatea` fills the Negev/Sinai smoothly behind the scale bar; `Judea` ends cleanly south of Mount Carmel.
* [ ] **Zero Roads in Water & Complete Network:** `coastal_road_north` stays strictly inland around Joppa, Tyre, and Sidon; `via_maris_galilee` and `jordan_valley_road` stay completely clear of Sea of Galilee and Lake Hula; Galilee cross-road and Scythopolis–Pella link join smoothly.
* [ ] **Clean Hydrology:** `river_kishon` is absent from `nt-palestine`; Upper Jordan starts cleanly at Caesarea Philippi; rivers curve smoothly; Dead Sea Lisan peninsula looks natural.
* [ ] **Print Frame, Margin & Graticule:** Pure white 22px outer margin surrounds the double neatline with zero map bleed; ALL degree labels (`31°N–33°N`, `34°E–36°E`) appear cleanly on all 4 sides; crisp title cartouche balances the bottom-right legend.
* [ ] **`print-bw` Photocopy Quality:** Cased roads are unmistakable from solid black rivers; interior-only dash-dot region boundaries never draw on coastlines and appear in the Legend (`Region boundary`); adjacent region grays are subtly distinct and lighter than sea gray.
* [ ] **Labels & RTL:** `Mount Carmel` sits cleanly on land; `Cana (?)`, `Nain`, `Scythopolis`, `Mount Gerizim`, `PHOENICIA`, `SAMARIA`, `SYRIA`/`Damascus`, `Qumran`, and `Bethany beyond the Jordan` are crisp and uncluttered; Hebrew region labels are cleanly letter-spaced; Arabic region labels have strong visual hierarchy; RTL `(?)`/`(؟)` clears hollow markers cleanly.
* [ ] **`app-dark` & Waterline:** 3-step coastal waterline fades gently into the sea; `app-dark` water labels have no dark rectangle artifact and mountain icons read clearly.
* [ ] **Budgets:** `dist/bundles/nt-palestine.bundle.json < 60 KB`, all `dist/svg/nt-palestine/*.svg < 80 KB`, PNG DPI reads `300`.
