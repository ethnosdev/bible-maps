# Phase 1.6 Cartographic Polish & Quality Hardening Specification

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-7** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip verification steps, or import data from non-CC0 sources. Every design decision, coordinate, color hex, and code change is specified below.

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`).
2. **No Vendored Fonts:** Keep `@fontsource/*` strictly in `node_modules/` as `devDependencies`.
3. **File Size Budgets:** Every `dist/bundles/*.bundle.json` MUST remain `< 150 KB`, and every `dist/svg/**/*.svg` MUST remain `< 200 KB`.
4. **Cross-Platform Parity:** Every schema or rendering change in TypeScript (`scripts/lib/schemas.ts`, `scripts/lib/render.ts`) MUST be mirrored identically in Flutter (`packages/flutter_bible_maps/`) and documented in `docs/BUNDLE_FORMAT.md`.
5. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Schema & Bundle Format Extensions

### Files to Edit
* `scripts/lib/schemas.ts`
* `docs/BUNDLE_FORMAT.md`

### Exact Changes in `scripts/lib/schemas.ts`

1. **Optional coastline smoothing toggle in `MapConfig.simplification`:**
   ```ts
   simplification: z.object({
     coastline_percent: z.number().min(1).max(100),
     rivers_percent: z.number().min(1).max(100),
     lakes_percent: z.number().min(1).max(100),
     borders_percent: z.number().min(1).max(100),
     smooth_coastline: z.boolean().optional(),
   }),
   ```

2. **Optional `tributaryWidth`, `regionLabel.uppercase`, and `frame` neatline in `Theme`:**
   * Update `rivers`:
     ```ts
     rivers: Stroke.extend({ tributaryWidth: z.number().optional() }),
     ```
   * Update `regionLabel`:
     ```ts
     regionLabel: z.object({
       fill: z.string(),
       opacity: z.number(),
       letterSpacing: z.number(),
       uppercase: z.boolean().optional(),
     }),
     ```
   * Add optional `frame` at top level of `Theme`:
     ```ts
     frame: z
       .object({
         stroke: z.string(),
         strokeWidth: z.number(),
         inset: z.number(),
       })
       .optional(),
     ```

3. **Optional `short` display name in `NameEntry` (for concise default labels on variant sites):**
   ```ts
   const NameEntry = z.union([
     z.string(),
     z.object({
       default: z.string(),
       short: z.string().optional(),
       eras: z.record(z.string(), z.string()).optional(),
     }).strict(),
   ]);
   ```
   Also update `resolveName` to accept an optional `useShort = false` flag:
   ```ts
   export function resolveName(entry: NameEntry | undefined, era?: string, useShort = false): string | undefined {
     if (entry === undefined) return undefined;
     if (typeof entry === "string") return entry;
     if (useShort && entry.short) return entry.short;
     return (era && entry.eras?.[era]) || entry.default;
   }
   ```

4. **Optional `riverClass` on `LineFeature`:**
   ```ts
   const LineFeature = z.object({
     id: z.string(),
     d: z.string(),
     confidence: Confidence.optional(),
     group: z.string().optional(),
     variant: z.string().optional(),
     direction: z.enum(["forward", "backward", "both"]).optional(),
     riverClass: z.enum(["major", "tributary"]).optional(),
   });
   ```

5. **Update `docs/BUNDLE_FORMAT.md`:**
   * Document `LineFeature.riverClass` (`"major" | "tributary"`).
   * Document `NameEntry.short` (used for variant places when a single variant is active; full `default` name is used when `"all"` variants are shown).
   * Document the updated `splitTwoLines` rule:
     1. Trim `raw`. If it contains no space (`" "`), return `[text]`.
     2. If `text` contains `" ("` (a space immediately before an opening parenthesis, with non-empty text before it), split at that space so parenthetical qualifiers stay intact on line 2 (e.g., `"Cana (Kafr Kanna)?"` -> `["Cana", "(Kafr Kanna)?"]`).
     3. Otherwise, split at the space index closest to `text.length / 2`.
   * Document localized uncertainty punctuation: Arabic (`lang === "ar"`) uses `؟` (`U+061F`); all other languages use `?`.

### Done Check (WP-1)
* `npm run typecheck` passes (no breaking changes to existing consumers).

---

## 2. WP-2: Clean Levant Hydrography, Layer Ordering & Coastline Smoothing

### Problems Being Fixed
1. `capernaum` (`[35.575, 32.8811]`) currently falls **inside** Natural Earth's angular Sea of Galilee polygon.
2. Natural Earth's `river_jordan` has 90-degree raster-staircase glitches (`[35.5652, 32.3682] -> [35.559, 32.3682] -> [35.559, 32.375]`) and does not align with `regions.geojson`.
3. `rivers` is rendered **after** `water`, causing `river_jordan_upper` to draw a line straight through the middle of **Lake Hula** and river mouths to poke over lake outlines.
4. Tributaries (`river_yarmuk`, `river_jabbok`, `river_arnon`, `river_kishon`) have only 4–6 stiff segments and draw at the exact same heavy thickness as the Jordan River.
5. Natural Earth's Levant coastline has tiny self-pinching staircase vertices near Tyre/Rosh HaNikra and angular corners at Levant zoom scale.

### Files to Edit
* `data/physical/levant-ancient-hydro.geojson`
* `scripts/fetch-physical.ts`
* `SOURCES.md`
* `maps/nt-palestine.map.json`
* `scripts/build-bundles.ts`

### Step 2.1: Replace `data/physical/levant-ancient-hydro.geojson`
Replace the entire file with this exact GeoJSON (keeps `lake_dead_sea` and `lake_hula`, adds smooth `lake_sea_of_galilee` with Capernaum/Magdala/Tiberias cleanly on dry land, replaces stair-stepped `river_jordan` with a smooth 28-vertex meandering Jordan River, and upgrades the 4 tributaries with `"river_class": "tributary"` and natural meanders):

```json
{
  "type": "FeatureCollection",
  "features": [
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
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "Polygon",
        "coordinates": [[
          [35.605, 32.893], [35.622, 32.890], [35.634, 32.881], [35.640, 32.866],
          [35.641, 32.848], [35.640, 32.828], [35.638, 32.808], [35.638, 32.788],
          [35.636, 32.770], [35.631, 32.752], [35.622, 32.735], [35.608, 32.722],
          [35.592, 32.717], [35.576, 32.719], [35.568, 32.732], [35.564, 32.748],
          [35.554, 32.764], [35.543, 32.778], [35.537, 32.790], [35.528, 32.805],
          [35.519, 32.822], [35.518, 32.838], [35.525, 32.852], [35.540, 32.864],
          [35.559, 32.872], [35.579, 32.876], [35.593, 32.886], [35.605, 32.893]
        ]]
      },
      "properties": {
        "id": "lake_sea_of_galilee",
        "name": "Sea of Galilee",
        "layer_kind": "lake",
        "source": "pd-pre1930"
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "Polygon",
        "coordinates": [[
          [35.604, 33.092], [35.619, 33.086], [35.625, 33.072],
          [35.622, 33.055], [35.613, 33.046], [35.602, 33.051],
          [35.597, 33.067], [35.599, 33.082], [35.604, 33.092]
        ]]
      },
      "properties": {
        "id": "lake_hula",
        "name": "Lake Hula",
        "layer_kind": "lake",
        "source": "pd-pre1930"
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [35.665, 33.245], [35.642, 33.205], [35.624, 33.165],
          [35.614, 33.125], [35.610, 33.088], [35.610, 33.050],
          [35.618, 33.015], [35.621, 32.980], [35.616, 32.945],
          [35.610, 32.915], [35.605, 32.888]
        ]
      },
      "properties": {
        "id": "river_jordan_upper",
        "name": "Upper Jordan River",
        "layer_kind": "river",
        "river_class": "major",
        "source": "original-cc0"
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [35.578, 32.724],
          [35.574, 32.705],
          [35.565, 32.680],
          [35.568, 32.655],
          [35.566, 32.636],
          [35.572, 32.605],
          [35.568, 32.570],
          [35.562, 32.535],
          [35.568, 32.500],
          [35.562, 32.465],
          [35.554, 32.435],
          [35.558, 32.405],
          [35.560, 32.370],
          [35.556, 32.330],
          [35.562, 32.290],
          [35.564, 32.245],
          [35.556, 32.195],
          [35.550, 32.155],
          [35.548, 32.128],
          [35.536, 32.085],
          [35.528, 32.040],
          [35.534, 31.990],
          [35.542, 31.945],
          [35.536, 31.900],
          [35.542, 31.860],
          [35.540, 31.835],
          [35.548, 31.795],
          [35.559, 31.760]
        ]
      },
      "properties": {
        "id": "river_jordan",
        "name": "Jordan River",
        "layer_kind": "river",
        "river_class": "major",
        "source": "pd-pre1930"
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [36.18, 32.735], [36.07, 32.742], [35.96, 32.732],
          [35.86, 32.725], [35.77, 32.705], [35.70, 32.688],
          [35.63, 32.668], [35.566, 32.636]
        ]
      },
      "properties": {
        "id": "river_yarmuk",
        "name": "Yarmuk River",
        "layer_kind": "river",
        "river_class": "tributary",
        "source": "original-cc0"
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [36.02, 32.105], [35.95, 32.145], [35.88, 32.185],
          [35.81, 32.200], [35.74, 32.192], [35.67, 32.178],
          [35.61, 32.155], [35.548, 32.128]
        ]
      },
      "properties": {
        "id": "river_jabbok",
        "name": "Jabbok River",
        "layer_kind": "river",
        "river_class": "tributary",
        "source": "original-cc0"
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [36.02, 31.415], [35.92, 31.438], [35.83, 31.456],
          [35.74, 31.462], [35.65, 31.465], [35.568, 31.468]
        ]
      },
      "properties": {
        "id": "river_arnon",
        "name": "Arnon River",
        "layer_kind": "river",
        "river_class": "tributary",
        "source": "original-cc0"
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [35.29, 32.575], [35.23, 32.625], [35.18, 32.675],
          [35.13, 32.725], [35.085, 32.770], [35.055, 32.805],
          [35.032, 32.830]
        ]
      },
      "properties": {
        "id": "river_kishon",
        "name": "Kishon River",
        "layer_kind": "river",
        "river_class": "tributary",
        "source": "original-cc0"
      }
    }
  ]
}
```

### Step 2.2: Update `scripts/fetch-physical.ts` & `SOURCES.md`
1. In `scripts/fetch-physical.ts`:
   * For `lakes-ancient.geojson`, filter out `"lake_dead_sea"`, `"lake_dead_sea_2"`, **and `"lake_sea_of_galilee"`**, then append `...hydroLakes`.
   * For `rivers-10m.geojson`, filter out `"river_jordan"` completely (replacing Natural Earth's stair-stepped Jordan with the clean `river_jordan` from `levant-ancient-hydro.geojson`), then append `...hydroRivers`.
2. In `SOURCES.md`, update the "Ancient-water adjustments" and "Levant Ancient Hydrography Override" notes to record that `lake_sea_of_galilee` and `river_jordan` are also supplied by `data/physical/levant-ancient-hydro.geojson`.

### Step 2.3: Swap Layer Order & Enable Coastline Smoothing
1. In `maps/nt-palestine.map.json`:
   * Add `"smooth_coastline": true` under `"simplification"`.
   * Move the `rivers` layer object **before** the `water` layer object in `"layers"` (`regions` -> `rivers` -> `water` -> `modern_borders` -> `roads`).
2. In `scripts/build-bundles.ts`:
   * Add a helper `smoothLandFc(fc: Fc): Fc` invoked ONLY when `cfg.simplification.smooth_coastline` is `true`, **before** `clipToLand` and `landMask` are built:
     ```ts
     function cleanAndSmoothRing(ring: Pos[]): Pos[] {
       if (ring.length < 5) return ring;
       const open = ring.slice(0, -1);
       // 1) Drop tiny sub-0.008 deg digitization zig-zag glitches.
       const dedup: Pos[] = [open[0]!];
       for (let i = 1; i < open.length; i++) {
         const p = open[i]!;
         const prev = dedup[dedup.length - 1]!;
         if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= 0.008) dedup.push(p);
       }
       if (dedup.length < 4) return ring;
       // 2) One light Chaikin pass (0.2/0.8) on short coastline segments (< 0.25 deg)
       //    leaving long outer clip-box edges untouched.
       const out: Pos[] = [];
       const n = dedup.length;
       for (let i = 0; i < n; i++) {
         const prev = dedup[(i - 1 + n) % n]!;
         const cur = dedup[i]!;
         const next = dedup[(i + 1) % n]!;
         const dPrev = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
         const dNext = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
         if (dPrev < 0.25 && dNext < 0.25) {
           out.push([0.2 * prev[0] + 0.8 * cur[0], 0.2 * prev[1] + 0.8 * cur[1]]);
           out.push([0.8 * cur[0] + 0.2 * next[0], 0.8 * cur[1] + 0.2 * next[1]]);
         } else {
           out.push(cur);
         }
       }
       out.push(out[0]!);
       return out;
     }

     function smoothLandFc(fc: Fc): Fc {
       return {
         type: "FeatureCollection",
         features: fc.features.map((f) => {
           if (f.geometry.type === "Polygon") {
             return { ...f, geometry: { type: "Polygon", coordinates: (f.geometry.coordinates as Pos[][]).map(cleanAndSmoothRing) } };
           }
           if (f.geometry.type === "MultiPolygon") {
             return {
               ...f,
               geometry: {
                 type: "MultiPolygon",
                 coordinates: (f.geometry.coordinates as Pos[][][]).map((poly) => poly.map(cleanAndSmoothRing)),
               },
             };
           }
           return f;
         }),
       };
     }
     ```
   * When assembling `line` features in `scripts/build-bundles.ts`, copy `f.properties?.river_class` onto `base.riverClass` if present (`if (f.properties?.river_class) base.riverClass = f.properties.river_class;`).

### Done Check (WP-2)
Run `npm run fetch:physical` and run this verification check (must output `UNDERWATER: []`):
```sh
node -e '
const fs = require("fs");
const places = JSON.parse(fs.readFileSync("data/places.geojson", "utf8")).features;
const land = JSON.parse(fs.readFileSync("data/physical/land-10m.geojson", "utf8")).features;
const lakes = JSON.parse(fs.readFileSync("data/physical/lakes-ancient.geojson", "utf8")).features;
const pip = (pt, rings) => {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
};
const rings = g => g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : [];
const landR = land.flatMap(f => rings(f.geometry));
const lakeR = lakes.flatMap(f => rings(f.geometry));
const bad = places
  .filter(p => !["region_label", "water_label"].includes(p.properties.category))
  .filter(p => !pip(p.geometry.coordinates, landR) || pip(p.geometry.coordinates, lakeR))
  .map(p => p.properties.id);
console.log("UNDERWATER:", bad);
if (bad.length) process.exit(1);
'
```

---

## 3. WP-3: Exact Jordan-Aligned Regions & Clean Roads

### Problems Being Fixed
1. `regions.geojson` currently drifts from the Jordan River, producing colored slivers across both banks.
2. `coastal_road_north` cuts across Haifa Bay water between Mount Carmel and Ptolemais.
3. `decapolis_road` slices directly through the `Sea of Galilee` text and `Hippos`.

### Files to Edit
* `data/eras/nt-palestine/regions.geojson`
* `data/eras/nt-palestine/roads.geojson`

### Step 3.1: Replace `data/eras/nt-palestine/regions.geojson`
Every east/west boundary along the Upper Jordan and Lower Jordan shares the **exact** vertices from `levant-ancient-hydro.geojson`, and every outer edge extends past `west: 33.4, east: 37.0, south: 30.4, north: 34.1`. Replace the entire file with:

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [33.4, 34.1],
              [35.62, 34.1],
              [35.61, 33.70],
              [35.58, 33.42],
              [35.54, 33.24],
              [35.42, 33.14],
              [35.24, 33.08],
              [35.16, 32.98],
              [35.14, 32.85],
              [35.08, 32.83],
              [35.02, 32.78],
              [33.4, 32.78],
              [33.4, 34.1]
            ]
          ]
        ]
      },
      "properties": {
        "id": "phoenicia",
        "layer": "regions",
        "confidence": "moderate",
        "source": "original-cc0",
        "fill_index": 0,
        "notes": "Territory of Tyre, Sidon, and Ptolemais down to Mount Carmel; schematic."
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [35.14, 32.85],
              [35.16, 32.98],
              [35.24, 33.08],
              [35.42, 33.14],
              [35.54, 33.24],
              [35.614, 33.125],
              [35.610, 33.088],
              [35.610, 33.050],
              [35.618, 33.015],
              [35.621, 32.980],
              [35.616, 32.945],
              [35.610, 32.915],
              [35.605, 32.888],
              [35.578, 32.724],
              [35.574, 32.705],
              [35.565, 32.680],
              [35.568, 32.655],
              [35.566, 32.636],
              [35.47, 32.59],
              [35.37, 32.56],
              [35.24, 32.58],
              [35.12, 32.66],
              [35.02, 32.78],
              [35.08, 32.83],
              [35.14, 32.85]
            ]
          ]
        ]
      },
      "properties": {
        "id": "galilee",
        "layer": "regions",
        "confidence": "moderate",
        "source": "original-cc0",
        "fill_index": 1,
        "notes": "Herod Antipas's Galilee east of Ptolemais's coastal plain; schematic."
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [35.614, 33.125],
              [35.54, 33.24],
              [35.58, 33.36],
              [35.78, 33.44],
              [35.98, 33.39],
              [36.15, 33.32],
              [36.4, 33.26],
              [37.0, 33.25],
              [37.0, 32.8],
              [36.18, 32.78],
              [35.92, 32.76],
              [35.75, 32.72],
              [35.636, 32.770],
              [35.605, 32.888],
              [35.610, 32.915],
              [35.616, 32.945],
              [35.621, 32.980],
              [35.618, 33.015],
              [35.610, 33.050],
              [35.610, 33.088],
              [35.614, 33.125]
            ]
          ]
        ]
      },
      "properties": {
        "id": "gaulanitis",
        "layer": "regions",
        "confidence": "moderate",
        "source": "original-cc0",
        "fill_index": 2,
        "notes": "Philip's tetrarchy (Gaulanitis, Iturea, Batanea); schematic."
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [35.62, 34.1],
              [37.0, 34.1],
              [37.0, 33.25],
              [36.4, 33.26],
              [36.15, 33.32],
              [35.98, 33.39],
              [35.78, 33.44],
              [35.58, 33.36],
              [35.58, 33.42],
              [35.61, 33.70],
              [35.62, 34.1]
            ]
          ]
        ]
      },
      "properties": {
        "id": "syria",
        "layer": "regions",
        "confidence": "moderate",
        "source": "original-cc0",
        "fill_index": 3,
        "notes": "Roman province of Syria; schematic."
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [35.12, 32.56],
              [35.24, 32.58],
              [35.37, 32.56],
              [35.44, 32.49],
              [35.47, 32.42],
              [35.558, 32.405],
              [35.560, 32.370],
              [35.556, 32.330],
              [35.562, 32.290],
              [35.564, 32.245],
              [35.556, 32.195],
              [35.550, 32.155],
              [35.548, 32.128],
              [35.536, 32.085],
              [35.528, 32.040],
              [35.42, 32.02],
              [35.28, 32.01],
              [35.14, 32.05],
              [35.04, 32.12],
              [35.01, 32.25],
              [35.03, 32.4],
              [35.07, 32.5],
              [35.12, 32.56]
            ]
          ]
        ]
      },
      "properties": {
        "id": "samaria",
        "layer": "regions",
        "confidence": "moderate",
        "source": "original-cc0",
        "fill_index": 4,
        "notes": "Hill country between the Jezreel Valley and Judea; schematic."
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [33.4, 32.78],
              [35.02, 32.78],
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
              [35.42, 31.6],
              [35.3, 31.59],
              [35.16, 31.6],
              [35.02, 31.59],
              [34.86, 31.54],
              [34.72, 31.49],
              [34.56, 31.43],
              [34.35, 31.38],
              [33.4, 31.38],
              [33.4, 32.78]
            ]
          ]
        ]
      },
      "properties": {
        "id": "judea",
        "layer": "regions",
        "confidence": "moderate",
        "source": "original-cc0",
        "fill_index": 5,
        "notes": "Judea including the Sharon and Philistine coastal plain; schematic."
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [34.35, 31.38],
              [34.56, 31.43],
              [34.72, 31.49],
              [34.86, 31.54],
              [35.02, 31.59],
              [35.16, 31.6],
              [35.3, 31.59],
              [35.42, 31.6],
              [35.559, 31.760],
              [35.5, 31.468],
              [35.46, 31.1],
              [35.25, 31.08],
              [35.02, 31.1],
              [34.76, 31.14],
              [34.55, 31.18],
              [34.35, 31.26],
              [34.25, 31.33],
              [34.35, 31.38]
            ]
          ]
        ]
      },
      "properties": {
        "id": "idumea",
        "layer": "regions",
        "confidence": "moderate",
        "source": "original-cc0",
        "fill_index": 6,
        "notes": "Idumea (south of Judea to Beersheba and the Negev); schematic."
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [35.558, 32.405],
              [35.67, 32.39],
              [35.75, 32.28],
              [35.78, 32.1],
              [35.78, 31.86],
              [35.76, 31.62],
              [35.72, 31.462],
              [35.568, 31.468],
              [35.5, 31.468],
              [35.559, 31.760],
              [35.548, 31.795],
              [35.540, 31.835],
              [35.542, 31.860],
              [35.536, 31.900],
              [35.542, 31.945],
              [35.534, 31.990],
              [35.528, 32.040],
              [35.536, 32.085],
              [35.548, 32.128],
              [35.550, 32.155],
              [35.556, 32.195],
              [35.564, 32.245],
              [35.562, 32.290],
              [35.556, 32.330],
              [35.560, 32.370],
              [35.558, 32.405]
            ]
          ]
        ]
      },
      "properties": {
        "id": "perea",
        "layer": "regions",
        "confidence": "moderate",
        "source": "original-cc0",
        "fill_index": 7,
        "notes": "Perea, east of the Jordan down to the Arnon River; schematic."
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [35.636, 32.770],
              [35.75, 32.72],
              [35.92, 32.76],
              [36.18, 32.78],
              [37.0, 32.8],
              [37.0, 31.84],
              [36.15, 31.84],
              [35.92, 31.86],
              [35.78, 31.86],
              [35.78, 32.1],
              [35.75, 32.28],
              [35.67, 32.39],
              [35.558, 32.405],
              [35.47, 32.42],
              [35.44, 32.49],
              [35.37, 32.56],
              [35.47, 32.59],
              [35.566, 32.636],
              [35.568, 32.655],
              [35.565, 32.680],
              [35.574, 32.705],
              [35.578, 32.724],
              [35.636, 32.770]
            ]
          ]
        ]
      },
      "properties": {
        "id": "decapolis",
        "layer": "regions",
        "confidence": "disputed",
        "source": "original-cc0",
        "fill_index": 8,
        "notes": "League of cities east of the Jordan (including Scythopolis lobe on the west); schematic."
      }
    },
    {
      "type": "Feature",
      "geometry": {
        "type": "MultiPolygon",
        "coordinates": [
          [
            [
              [33.4, 31.38],
              [34.35, 31.38],
              [34.25, 31.33],
              [34.35, 31.26],
              [34.55, 31.18],
              [34.76, 31.14],
              [35.02, 31.1],
              [35.25, 31.08],
              [35.46, 31.1],
              [35.5, 31.468],
              [35.568, 31.468],
              [35.72, 31.462],
              [35.76, 31.62],
              [35.78, 31.86],
              [35.92, 31.86],
              [36.15, 31.84],
              [37.0, 31.84],
              [37.0, 30.4],
              [33.4, 30.4],
              [33.4, 31.38]
            ]
          ]
        ]
      },
      "properties": {
        "id": "nabatea",
        "layer": "regions",
        "confidence": "moderate",
        "source": "original-cc0",
        "fill_index": 9,
        "notes": "Nabatean kingdom south of Decapolis, Perea, and Idumea; schematic."
      }
    }
  ]
}
```

### Step 3.2: Patch `data/eras/nt-palestine/roads.geojson`
Update these two features in `data/eras/nt-palestine/roads.geojson`:
1. **`coastal_road_north`** (keeps road strictly inland around Haifa Bay and between Joppa & Caesarea):
   ```json
   "coordinates": [
     [34.7531, 32.0522],
     [34.815, 32.18],
     [34.87, 32.35],
     [34.8923, 32.5011],
     [34.96, 32.64],
     [35.02, 32.77],
     [35.085, 32.835],
     [35.095, 32.885],
     [35.0839, 32.9261],
     [35.135, 33.08],
     [35.2, 33.2667],
     [35.29, 33.41],
     [35.3758, 33.5606]
   ]
   ```
2. **`decapolis_road`** (follows the Bashan plateau east of the Sea of Galilee label and Hippos):
   ```json
   "coordinates": [
     [36.2919, 33.5131],
     [36.10, 33.18],
     [35.95, 32.90],
     [35.81, 32.73],
     [35.6778, 32.6555],
     [35.6167, 32.45],
     [35.77, 32.35],
     [35.8914, 32.2723],
     [35.9333, 31.95]
   ]
   ```

### Done Check (WP-3)
* `npm run validate` passes.
* Verify `bethany_beyond_jordan` (`[35.5503, 31.8372]`) is strictly inside `perea` and `jericho` (`[35.4631, 31.8561]`) is strictly inside `judea`.

---

## 4. WP-4: Warm Atlas Color Palettes, Map Frame (Neatline) & Uppercase Region Labels

### Problems Being Fixed
1. `Decapolis` (`#8ec2e0` / `#bcd8ea`) and `Syria` (`#86c4b8` / `#a9d1c9`) blend into the Mediterranean and Sea of Galilee water colors.
2. Region labels compete visually with city labels.
3. Maps lack a finished border neatline/frame.

### Files to Edit
* `themes/print-color.json`
* `themes/app-light.json`
* `themes/app-dark.json`
* `themes/print-bw.json`

### Exact Theme Updates

1. **`themes/print-color.json`:**
   * `rivers`: `{ "stroke": "#2d76a6", "strokeWidth": 1.9, "tributaryWidth": 1.15 }`
   * `regions.fills`: `["#e0a486", "#f2cf7e", "#b8cf8e", "#d4c4a8", "#c4afd4", "#dfa8bc", "#eab896", "#ded288", "#b2c9b4", "#e2d1b3"]`
   * `regions.opacity`: `0.48`
   * `regionLabel`: `{ "fill": "#3d3626", "opacity": 0.78, "letterSpacing": 3.5, "uppercase": true }`
   * Add `"frame": { "stroke": "#5c5340", "strokeWidth": 1.5, "inset": 8 }`

2. **`themes/app-light.json`:**
   * `rivers`: `{ "stroke": "#649ec2", "strokeWidth": 1.8, "tributaryWidth": 1.1 }`
   * `regions.fills`: `["#e5b59c", "#f3d896", "#c4d7a0", "#dcd0b8", "#cfc0de", "#e5bacb", "#ecc4a8", "#e2da9d", "#c1d4c3", "#e6d8c0"]`
   * `regions.opacity`: `0.45`
   * `regionLabel`: `{ "fill": "#544b3a", "opacity": 0.78, "letterSpacing": 3.5, "uppercase": true }`
   * Add `"frame": { "stroke": "#9c927d", "strokeWidth": 1, "inset": 6 }`

3. **`themes/app-dark.json`:**
   * `rivers`: `{ "stroke": "#4f86ab", "strokeWidth": 1.8, "tributaryWidth": 1.1 }`
   * `regions.fills`: `["#8a5b4a", "#8d7a45", "#667a45", "#766c58", "#6b5882", "#84556a", "#8c6548", "#7d7648", "#55705c", "#7d6c54"]`
   * `regions.opacity`: `0.38`
   * `regionLabel`: `{ "fill": "#c5ccd8", "opacity": 0.75, "letterSpacing": 3.5, "uppercase": true }`
   * Add `"frame": { "stroke": "#3c4858", "strokeWidth": 1, "inset": 6 }`

4. **`themes/print-bw.json`:**
   * `rivers`: `{ "stroke": "#222222", "strokeWidth": 1.5, "tributaryWidth": 0.95 }`
   * `regionLabel`: `{ "fill": "#222222", "opacity": 0.85, "letterSpacing": 3.5, "uppercase": true }`
   * Add `"frame": { "stroke": "#111111", "strokeWidth": 1.5, "inset": 8 }`

### Done Check (WP-4)
* `npm run validate` passes on all 4 theme JSON files.

---

## 5. WP-5: RTL Punctuation, Smart `splitTwoLines`, Short Variant Labels & i18n Cleanup

### Files to Edit
* `i18n/en.json`
* `i18n/es.json`
* `i18n/he.json`
* `i18n/ar.json`
* `scripts/lib/render.ts`

### Step 5.1: Update `i18n/*.json`
1. **Use `{ "default": "...", "short": "..." }` on Cana and Emmaus variants across all 4 files** (so default single-candidate print maps render cleanly as `Cana (?)` / `Emmaus (?)` while `"Show all"` renders the full disambiguated site names):
   * `i18n/en.json`:
     * `"cana_kafr_kanna": { "default": "Cana (Kafr Kanna)", "short": "Cana" }`
     * `"cana_khirbet_qana": { "default": "Cana (Khirbet Qana)", "short": "Cana" }`
     * `"emmaus_qubeibeh": { "default": "Emmaus (Qubeibeh)", "short": "Emmaus" }`
     * `"emmaus_nicopolis": { "default": "Emmaus (Nicopolis)", "short": "Emmaus" }`
     * `"emmaus_motza": { "default": "Emmaus (Motza)", "short": "Emmaus" }`
   * `i18n/es.json`:
     * `"cana_kafr_kanna": { "default": "Caná (Kafr Kanna)", "short": "Caná" }`
     * `"cana_khirbet_qana": { "default": "Caná (Khirbet Qana)", "short": "Caná" }`
     * `"emmaus_qubeibeh": { "default": "Emaús (Qubeibeh)", "short": "Emaús" }`
     * `"emmaus_nicopolis": { "default": "Emaús (Nicópolis)", "short": "Emaús" }`
     * `"emmaus_motza": { "default": "Emaús (Motza)", "short": "Emaús" }`
   * `i18n/he.json`:
     * `"cana_kafr_kanna": { "default": "קנה (כפר כנא)", "short": "קנה" }`
     * `"cana_khirbet_qana": { "default": "קנה (ח׳רבת קנה)", "short": "קנה" }`
     * `"emmaus_qubeibeh": { "default": "אמאוס (קובייבה)", "short": "אמאוס" }`
     * `"emmaus_nicopolis": { "default": "אמאוס (ניקופוליס)", "short": "אמאוס" }`
     * `"emmaus_motza": { "default": "אמאוס (מוצא)", "short": "אמאוס" }`
     * Also fix geresh punctuation: `"gerasa": "ג׳רש"` (replaces ASCII `'`).
   * `i18n/ar.json`:
     * `"cana_kafr_kanna": { "default": "قانا (كفر كنا)", "short": "قانا" }`
     * `"cana_khirbet_qana": { "default": "قانا (خربة قانا)", "short": "قانا" }`
     * `"emmaus_qubeibeh": { "default": "عمواس (القبيبة)", "short": "عمواس" }`
     * `"emmaus_nicopolis": { "default": "عمواس (نيقوبوليس)", "short": "عمواس" }`
     * `"emmaus_motza": { "default": "عمواس (موتسا)", "short": "عمواس" }`
     * Fix Arabic naming & punctuation:
       * `"caesarea": "قيصرية"` (consistent with `"caesarea_philippi": "قيصرية فيلبس"`)
       * `"jamnia": "يبنة"`
       * `"masada": "مسعدة"`
       * `"strict_certainty": "دقة صارمة (؟)"`

### Step 5.2: Update `scripts/lib/render.ts`
1. **Localized `uncertainTag`:**
   ```ts
   const qMark = (lang: string): string => (lang === "ar" ? "؟" : "?");
   const uncertainTag = (name: string, lang = "en"): string => {
     const q = qMark(lang);
     return name.endsWith(")") ? `${name}${q}` : `${name} (${q})`;
   };
   ```
   Pass `tr._meta.lang` when calling `uncertainTag(...)`, and use `qMark(tr._meta.lang)` for `strictCertainty` (`label += \` \${qMark(tr._meta.lang)}\``).
2. **Smart `splitTwoLines` (never break inside parentheses):**
   ```ts
   export function splitTwoLines(raw: string): [string] | [string, string] {
     const text = raw.trim();
     if (!text.includes(" ")) return [text];
     const parenIdx = text.indexOf(" (");
     if (parenIdx > 0) {
       return [text.slice(0, parenIdx).trim(), text.slice(parenIdx + 1).trim()];
     }
     const mid = text.length / 2;
     let bestIdx = -1;
     let bestDist = Infinity;
     for (let i = 0; i < text.length; i++) {
       if (text[i] === " ") {
         const dist = Math.abs(i - mid);
         if (dist < bestDist) {
           bestDist = dist;
           bestIdx = i;
         }
       }
     }
     if (bestIdx === -1) return [text];
     return [text.slice(0, bestIdx).trim(), text.slice(bestIdx + 1).trim()];
   }
   ```
3. **Short name resolution in `makeNames`:**
   Update `places(id: string, useShort?: boolean): string` to return `e.short` when `useShort && e.short` is truthy. In point rendering, compute:
   ```ts
   const useShort = Boolean(f.group && (opts.variants?.[f.group] ?? bundle.variants[f.group]?.default) !== "all");
   let label = names.places(f.id, useShort);
   ```
4. **Tributary stroke widths in `rivers` layer:**
   ```ts
   if (layer.id === "rivers") {
     const rw =
       f.riverClass === "tributary"
         ? (theme.rivers.tributaryWidth ?? theme.rivers.strokeWidth * 0.65)
         : theme.rivers.strokeWidth;
     rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${theme.rivers.stroke}" stroke-width="${rw}" stroke-linecap="round" stroke-linejoin="round"/>`);
   }
   ```
5. **Uppercase region labels for non-RTL scripts:**
   In `layer.kind === "label"` when `isRegion` is true:
   ```ts
   const regionText = theme.regionLabel.uppercase && !rtl ? label.toLocaleUpperCase(tr._meta.lang) : label;
   ```
6. **Draw map frame (neatline) in `furniture()`:**
   At the end of `furniture()` (just before closing `</g>`), if `theme.frame` is defined:
   ```ts
   if (theme.frame) {
     const { stroke, strokeWidth, inset } = theme.frame;
     rows.push(
       `<rect id="map-frame" x="${inset}" y="${inset}" width="${W - inset * 2}" height="${H - inset * 2}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}"/>`,
     );
   }
   ```

### Done Check (WP-5)
* `npm run typecheck` passes cleanly.

---

## 6. WP-6: Collision-Audited Placement & Clean `nt-palestine` Label Overrides

### Files to Edit
* `scripts/build-bundles.ts`
* `maps/nt-palestine.map.json`

### Step 6.1: Upgrade Collision Auditing in `scripts/build-bundles.ts`
1. Track box owner IDs (`interface PlacedBox { id: string; box: Box }`) instead of raw `Box[]`.
2. In `namesFor(...)`, accept `useShort = false` and pass `useShort = Boolean(it.f.properties.alternate_group) && active` when measuring point labels, and pass `lang` into `uncertainTag(n, lang)`.
3. **Audit `labelOverrides` too:** When `ov` is present on an active point or fixed label, still compute its `box`, check collisions against `placedBoxes`, `fixedBoxes`, `markerBoxes`, and `outside(box)`, and push descriptive warnings (`override label ${id} overlaps ${pb.id}` / `override label ${id} overlaps a marker` / `override label ${id} outside viewport`) AND increment `collisions` if an active label overlaps another active label or marker!
4. **Settlement-in-water sanity warning:** For every point feature in `city | town | site`, if `isWater(it.x, it.y)`, push a warning: `point ${id} falls inside water`.

### Step 6.2: Update `maps/nt-palestine.map.json` Furniture & `labelOverrides`
1. Update `furniture` coordinates to breathe cleanly inside the `8px` neatline:
   ```json
   "furniture": {
     "title": { "x": 32, "y": 48 },
     "northArrow": { "x": 942, "y": 80 },
     "scaleBar": { "x": 32, "y": 1188, "kmChoices": [10, 20, 25, 50, 100] },
     "legend": { "x": 702, "y": 1016, "width": 272, "height": 196 }
   }
   ```
2. Replace `labelOverrides` in `maps/nt-palestine.map.json` with these collision-free coordinates (eliminating every Galilee, Jordan, Samaria, coastal, and Emmaus overlap):
   ```json
   "labelOverrides": {
     "jordan_river": { "anchor": "center", "dx": -14, "dy": 4, "rotation": -86 },
     "dead_sea": { "anchor": "center", "dx": 0, "dy": 0, "twoLine": true },
     "sea_of_galilee": { "anchor": "left", "dx": 10, "dy": -4, "twoLine": true },
     "galilee": { "anchor": "center", "dx": -36, "dy": -24 },
     "samaria": { "anchor": "center", "dx": -34, "dy": 18 },
     "judea": { "anchor": "center", "dx": -80, "dy": 28 },
     "syria": { "anchor": "center", "dx": -32, "dy": -4 },
     "damascus": { "anchor": "right", "dx": -10, "dy": 4 },
     "tyre": { "anchor": "right", "dx": -8, "dy": 4 },
     "joppa": { "anchor": "right", "dx": -9, "dy": 4 },
     "caesarea": { "anchor": "right", "dx": -10, "dy": 4 },
     "chorazin": { "anchor": "center", "dx": -4, "dy": -9 },
     "capernaum": { "anchor": "right", "dx": -9, "dy": -1 },
     "magdala": { "anchor": "right", "dx": -8, "dy": 6 },
     "tiberias": { "anchor": "left", "dx": 8, "dy": 3 },
     "hippos": { "anchor": "left", "dx": 8, "dy": 6 },
     "cana_kafr_kanna": { "anchor": "left", "dx": 8, "dy": 3 },
     "sepphoris": { "anchor": "right", "dx": -8, "dy": 3 },
     "nazareth": { "anchor": "right", "dx": -9, "dy": 5 },
     "mount_tabor": { "anchor": "left", "dx": 10, "dy": 4 },
     "scythopolis": { "anchor": "right", "dx": -9, "dy": 4 },
     "sebaste": { "anchor": "right", "dx": -8, "dy": -2 },
     "sychar": { "anchor": "left", "dx": 8, "dy": -2 },
     "mount_gerizim": { "anchor": "right", "dx": -9, "dy": 7 },
     "jericho": { "anchor": "right", "dx": -8, "dy": -6 },
     "bethany_beyond_jordan": { "anchor": "left", "dx": 8, "dy": 8, "twoLine": true },
     "emmaus_nicopolis": { "anchor": "right", "dx": -8, "dy": 4 },
     "jerusalem": { "anchor": "right", "dx": -9, "dy": 4 },
     "bethlehem": { "anchor": "right", "dx": -9, "dy": 6 },
     "bethany": { "anchor": "left", "dx": 8, "dy": 2 }
   }
   ```
   *(After running `npm run build && npm run export:print`, inspect the rendered PNGs in all 4 languages; if any label in `en`, `es`, `he`, or `ar` still touches a marker, road, or neighboring label, adjust its `dx`/`dy` by 2–8 units and re-run until `collisions: 0` AND visual inspection is spotless.)*

### Done Check (WP-6)
* `npm run build` reports `collisions: 0` and **zero** `falls inside water` or `overlaps` warnings.

---

## 7. WP-7: Flutter Package Parity & Tests

### Files to Edit
* `packages/flutter_bible_maps/lib/src/models.dart`
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `packages/flutter_bible_maps/test/models_test.dart`

### Exact Changes

1. **`packages/flutter_bible_maps/lib/src/models.dart`:**
   * Update `splitTwoLines(String raw)` to match WP-5 (split at `" ("` first if `parenIdx > 0`, otherwise midpoint space).
   * Update `uncertainTag(String name, [String lang = 'en'])`:
     ```dart
     String uncertainQuestionMark(String lang) => lang == 'ar' ? '؟' : '?';

     String uncertainTag(String name, [String lang = 'en']) {
       final q = uncertainQuestionMark(lang);
       return name.endsWith(')') ? '$name$q' : '$name ($q)';
     }
     ```
   * Add `final String? riverClass;` to `BibleMapLineFeature` (`riverClass: json['riverClass'] as String?`).
   * Update `BibleMapTranslations.placeName` to accept optional `bool useShort = false`, returning `entry['short']` when `useShort` is true and `entry['short'] is String`.
   * Add to `BibleMapTheme`:
     * `final double? riverTributaryWidth;` (parsed from `rivers['tributaryWidth']`)
     * `final bool regionLabelUppercase;` (parsed from `(regionLabel['uppercase'] as bool?) ?? false`)
     * `final Color? frameStroke;`, `final double frameStrokeWidth;`, `final double frameInset;` (parsed from optional `json['frame']`)

2. **`packages/flutter_bible_maps/lib/src/bible_map_painter.dart`:**
   * In `BibleMapTextCache.build`:
     * For region labels: when `theme.regionLabelUppercase && !rtl`, call `text.toUpperCase()`.
     * For point labels: compute `useShort = f.group != null && sel != 'all'`, pass `useShort` to `translations.placeName(...)`, pass `translations.lang` to `uncertainTag(text, translations.lang)`, and use `uncertainQuestionMark(translations.lang)` for `strictCertainty`.
   * In `_paintLines`:
     * For `layer.id == 'rivers'`, use `f.riverClass == 'tributary' ? (theme.riverTributaryWidth ?? theme.riverStrokeWidth * 0.65) : theme.riverStrokeWidth`.
   * In `_paintFurniture`:
     * If `theme.frameStroke != null`, draw the frame rect `Rect.fromLTWH(inset, inset, vp.width - inset * 2, vp.height - inset * 2)`.

3. **`packages/flutter_bible_maps/test/models_test.dart`:**
   * Add unit tests for:
     * `splitTwoLines('Cana (Kafr Kanna)?')` -> `['Cana', '(Kafr Kanna)?']`
     * `uncertainTag('قانا', 'ar')` -> `'قانا (؟)'` and `uncertainTag('Cana (Kafr Kanna)', 'en')` -> `'Cana (Kafr Kanna)?'`
     * `BibleMapTranslations.placeName` with `useShort: true` vs `false`
     * `BibleMapLineFeature.riverClass`, `BibleMapTheme.riverTributaryWidth`, `regionLabelUppercase`, and `frameStroke`/`frameInset`.

### Done Check (WP-7)
Run inside `packages/flutter_bible_maps/`:
```sh
flutter analyze && flutter test
```

---

## 8. Final End-to-End Verification Matrix

Run all commands in order — every command MUST exit `0`:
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
Open and inspect `print-color.en.png`, `print-bw.en.png`, `app-light.en.png`, `app-dark.en.png`, `print-color.es.png`, `print-color.he.png`, and `print-color.ar.png` under `dist/png/nt-palestine/`:

* [ ] **Capernaum** sits cleanly on dry land on the NW shore of a smooth, harp-shaped **Sea of Galilee** (NOT inside the blue water).
* [ ] **Lake Hula** has NO river line cutting through its interior.
* [ ] **Jordan River** is smooth (no 90° pixel stair-steps) and **region colors align tightly to the river** with zero color slivers bleeding onto the opposite bank.
* [ ] **Tributaries** (Yarmuk, Jabbok, Arnon, Kishon) are visibly thinner than the Jordan River.
* [ ] **Coastal road** stays completely on land around Haifa Bay (no line crossing into blue water).
* [ ] **Decapolis** and **Syria** are warm earth/sage tones clearly distinct from blue water.
* [ ] **Region names** render in ALL CAPS in English/Spanish (`GALILEE`, `SAMARIA`, `JUDEA`, `DECÁPOLIS`) and clean regular script in Hebrew/Arabic.
* [ ] **Outer neatline frame** borders all 4 themes cleanly with breathing room around title, north arrow, scale bar, and legend.
* [ ] **Galilee cluster** (`GALILEE`, `Chorazin`, `Capernaum`, `Magdala`, `Cana (?)`, `Sepphoris`, `Nazareth`, `Tiberias`, `Sea of Galilee`, `Hippos`) has zero label overlaps and NO dashed road crossing `Sea of Galilee`.
* [ ] **Scythopolis** sits cleanly to the west of the Jordan River; **Joppa** and **Caesarea** sit cleanly on the sea side without crossing roads; **Jericho** and **Bethany beyond the Jordan** are clearly separated; **Emmaus (?)** does not cross the ridge route.
* [ ] **Arabic (`ar`)** uses `؟` (not `?`) on `قانا (؟)` and `عمواس (؟)`, spells `قيصرية` consistently with `قيصرية فيلبس`, and has zero mid-parenthesis line breaks.
* [ ] **Hebrew (`he`)** uses proper geresh `ג׳רש` and has zero overlapping labels.
* [ ] **Bundle & SVG budgets:** `nt-palestine.bundle.json < 40 KB` and all SVGs `< 50 KB`.
