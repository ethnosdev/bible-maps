# Phase 1.7 Cartographic Accuracy, Print-BW, RTL, Interactive Parity & QA Specification

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-7** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every coordinate, color hex, label offset, and code change is specified verbatim below.

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`).
2. **No Vendored Fonts in Git:** Keep `@fontsource/*` strictly in `node_modules/` as `devDependencies`. Never commit `.woff2` / `.ttf` files into the repository (`web-demo/dist/` is already gitignored).
3. **Zero New NPM Dependencies:** Use Node's built-in `node:test` + `node:assert/strict` with `tsx --test` for TypeScript unit tests. Do not add Jest, Vitest, or other packages.
4. **File Size Budgets:** Every `dist/bundles/*.bundle.json` MUST remain `< 150 KB` (target `< 40 KB`), and every `dist/svg/**/*.svg` MUST remain `< 200 KB` (target `< 50 KB`).
5. **Cross-Platform Parity:** Every schema, text-wrapping, RTL-styling, or legend change in TypeScript (`scripts/lib/schemas.ts`, `scripts/lib/render.ts`) MUST be mirrored identically in Flutter (`packages/flutter_bible_maps/`) and documented in `docs/BUNDLE_FORMAT.md`.
6. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Schema Cleanup, Smart `splitTwoLines`, & Documentation Updates

### Problems Being Fixed
1. `regions.patterns` is defined in `schemas.ts` / `render.ts` / `models.dart` but unused by all 4 themes and unimplemented in `bible_map_painter.dart`, creating dead code and a Flutter parity gap.
2. `splitTwoLines("Cana (?)")` and `splitTwoLines("قانا (؟)")` currently split at `" ("`, which orphans `"(?)"` / `"(؟)"` onto line 2 when `twoLine: true` is enabled on variant places.
3. `README.md` still refers to `"Palestine in the Time of Jesus"` instead of `"Judea and Galilee in the Time of Jesus"`, and does not list `npm test`.

### Files to Edit
* `scripts/lib/schemas.ts`
* `docs/BUNDLE_FORMAT.md`
* `README.md`

### Step 1.1: Remove unused `regions.patterns` in `scripts/lib/schemas.ts`
In `Theme.shape.regions`, delete the `patterns` line so `regions` is:
```ts
    regions: z.object({
      fills: z.array(z.string()).min(1),
      opacity: z.number(),
      stroke: z.string().nullable(),
      strokeWidth: z.number(),
      strokeDash: z.string(),
    }),
```

### Step 1.2: Update `docs/BUNDLE_FORMAT.md`
1. Under **"`twoLine` (optional) and Exact `splitTwoLines` Rule"**, replace step 2 with:
   ```markdown
   2. If `text` contains `" ("` (a space immediately before an opening parenthesis, with non-empty text before it):
      - Let `tail = text.slice(parenIdx + 1).trim()` and `head = text.slice(0, parenIdx).trim()`.
      - If `tail` is `"(?)"` or `"(؟)"` (a bare uncertainty marker): if `head` contains no space, return `[text]` (keep single-word uncertain names like `"Cana (?)"` or `"قانا (؟)"` on one line); otherwise fall through to step 3.
      - For any other parenthetical qualifier, split at `parenIdx` so the qualifier stays intact on line 2 (e.g., `"Cana (Kafr Kanna)?"` -> `["Cana", "(Kafr Kanna)?"]`).
   ```
2. Under **"Confidence Values"**, add this sentence at the end of the paragraph:
   ```markdown
   Italic styling on uncertain places and water labels applies to LTR scripts only; RTL scripts (`dir === "rtl"`, e.g. Arabic and Hebrew) render upright to avoid synthesized faux-oblique slanting.
   ```

### Step 1.3: Update `README.md`
1. Change `**nt-palestine (Palestine in the Time of Jesus)**` to `**nt-palestine (Judea and Galilee in the Time of Jesus)**`.
2. Add `npm test` under `## Commands`:
   ```sh
   npm test                 # run TypeScript unit tests (node:test)
   ```

### Done Check (WP-1)
* `npm run typecheck` — wait until WP-3 removes `PATTERNS` from `render.ts`? **Check:** `render.ts` currently accesses `r.patterns?.[idx]`, which will fail `tsc --noEmit` until WP-3 removes it. Therefore, **either** do Step 3.3's `PATTERNS` removal right now OR run `npm run validate` after WP-3. To keep every WP independently green, remove the 5 `PATTERNS` lines in `scripts/lib/render.ts` now as part of WP-1:
  - Delete `const PATTERNS: Record<string, string> = { ... };`
  - Delete `const usedPatterns = new Set<string>();`
  - Delete the `const pat = r.patterns?.[idx]; if (pat && pat !== "none") { ... }` block.
  - Delete `const defsIndex = out.length; out.push("");` and `out[defsIndex] = ...;`.
* Run `npm run typecheck` — MUST exit `0`.

---

## 2. WP-2: Hydrography, Region Boundaries, Road Geometry & Geometry Helper Module

### Problems Being Fixed
1. **Via Maris hijacked into Nazareth & Jerusalem–Joppa elbow hijacked into Emmaus (Qubeibeh):** `snapLineToPlaces` in `scripts/build-bundles.ts` uses `maxDist = 0.035` (~3.8 km), which silently snaps intermediate waypoint `[35.31, 32.68]` onto Nazareth (`d = 0.0252`) and `[35.11, 31.82]` onto inactive `emmaus_qubeibeh` (`d = 0.0335`). Every intentional city stop in `roads.geojson` is within `0.0001°` (`d = 0.0000`).
2. **Angular road bends:** `smoothLine` only runs 1 Chaikin pass, leaving sharp elbows on `jerusalem_joppa_road`, `jericho_perea_road`, and `ridge_route`.
3. **Coastal road touches Mediterranean south of Tyre:** `coastal_road_north` between `[35.135, 33.08]` and Tyre `[35.2, 33.2667]` grazes the water at `lat ≈ 33.22`.
4. **Lisan peninsula colored Idumea:** `idumea`'s eastern border in `regions.geojson` cuts east of the Lisan peninsula instead of running down the Dead Sea water midline (west of Lisan through the Lynch Strait).
5. **Horizontal Mount Carmel seam & rigid Perea east border:** `phoenicia` and `judea` meet along a flat horizontal line at `lat = 32.78` slicing across the Carmel headland, and `perea` has a vertical ruler-straight edge at `lon = 35.78`.
6. **Blocky Dead Sea southern basin & ruler-straight Arnon River:** `lake_dead_sea` has long straight facets in the south/NE and `river_arnon` is nearly horizontal and straight.

### Files to Create / Edit
* **Create:** `scripts/lib/geom.ts`
* **Edit:** `data/physical/levant-ancient-hydro.geojson`
* **Edit:** `data/eras/nt-palestine/regions.geojson`
* **Edit:** `data/eras/nt-palestine/roads.geojson`
* **Edit:** `scripts/build-bundles.ts`

### Step 2.1: Create `scripts/lib/geom.ts`
Create `scripts/lib/geom.ts` with these exact exported pure functions (extracted from `scripts/build-bundles.ts`, with `maxDist = 0.008` and 2-iteration Chaikin road smoothing):

```ts
export type Pos = [number, number];

export interface GeoGeom {
  type: string;
  coordinates: any;
}

export interface GeoFeat {
  type: "Feature";
  geometry: GeoGeom;
  properties: Record<string, any>;
}

export interface GeoFc {
  type: "FeatureCollection";
  features: GeoFeat[];
}

/**
 * Snap road vertices within `maxDist` degrees (default 0.008°, ~0.8 km) to the
 * nearest place marker and mark them pinned so smoothing preserves exact city stops
 * without hijacking nearby intermediate waypoints.
 */
export function snapLineToPlaces(
  coords: Pos[],
  places: Pos[],
  maxDist = 0.008,
): { pts: Pos[]; pinned: Set<number> } {
  const pinned = new Set<number>();
  const pts = coords.map(([lon, lat], idx): Pos => {
    let bestDist = maxDist;
    let best: Pos | undefined;
    for (const [plon, plat] of places) {
      const d = Math.hypot(lon - plon, lat - plat);
      if (d <= bestDist) {
        bestDist = d;
        best = [plon, plat];
      }
    }
    if (best) {
      pinned.add(idx);
      return best;
    }
    return [lon, lat];
  });
  return { pts, pinned };
}

/**
 * Chaikin corner-cutting subdivision on projected 2D road coordinates, keeping
 * endpoints and pinned city vertices fixed across `iterations` passes (default 2).
 */
export function smoothLine(pts: Pos[], pinned: Set<number>, iterations = 2): Pos[] {
  let curPts = pts;
  let curPinned = pinned;
  for (let iter = 0; iter < iterations; iter++) {
    if (curPts.length < 3) return curPts;
    const out: Pos[] = [curPts[0]!];
    const nextPinned = new Set<number>();
    if (curPinned.has(0)) nextPinned.add(0);
    for (let i = 1; i < curPts.length - 1; i++) {
      const cur = curPts[i]!;
      if (curPinned.has(i)) {
        nextPinned.add(out.length);
        out.push(cur);
        continue;
      }
      const prev = curPts[i - 1]!;
      const next = curPts[i + 1]!;
      out.push([0.25 * prev[0] + 0.75 * cur[0], 0.25 * prev[1] + 0.75 * cur[1]]);
      out.push([0.75 * cur[0] + 0.25 * next[0], 0.75 * cur[1] + 0.25 * next[1]]);
    }
    if (curPinned.has(curPts.length - 1)) nextPinned.add(out.length);
    out.push(curPts[curPts.length - 1]!);
    curPts = out;
    curPinned = nextPinned;
  }
  return curPts;
}

export function cleanAndSmoothRing(ring: Pos[]): Pos[] {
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

export function smoothLandFc<T extends GeoFc>(fc: T): T {
  return {
    ...fc,
    features: fc.features.map((f) => {
      if (f.geometry.type === "Polygon") {
        return {
          ...f,
          geometry: {
            type: "Polygon",
            coordinates: (f.geometry.coordinates as Pos[][]).map(cleanAndSmoothRing),
          },
        };
      }
      if (f.geometry.type === "MultiPolygon") {
        return {
          ...f,
          geometry: {
            type: "MultiPolygon",
            coordinates: (f.geometry.coordinates as Pos[][][]).map((poly) =>
              poly.map(cleanAndSmoothRing),
            ),
          },
        };
      }
      return f;
    }),
  };
}
```

### Step 2.2: Update `scripts/build-bundles.ts` to import from `./lib/geom.js`
1. Add import at top of `scripts/build-bundles.ts`:
   ```ts
   import { smoothLandFc, smoothLine, snapLineToPlaces, type Pos } from "./lib/geom.js";
   ```
2. Delete the local `type Pos`, `snapLineToPlaces`, `smoothLine`, `cleanAndSmoothRing`, and `smoothLandFc` declarations from `scripts/build-bundles.ts` (avoid duplicates).
3. **Important:** When building `placeSnapCoords` in `scripts/build-bundles.ts`, filter out inactive variant places so roads never accidentally snap to hidden candidate sites:
   ```ts
   const placeSnapCoords: Pos[] = activePointItems
     .filter((it) => ["city", "town", "site"].includes(it.f.properties.category))
     .map((it) => it.f.geometry.coordinates as Pos);
   ```

### Step 2.3: Smooth `lake_dead_sea` and `river_arnon` in `data/physical/levant-ancient-hydro.geojson`
Update ONLY the `coordinates` of `lake_dead_sea` and `river_arnon` in `data/physical/levant-ancient-hydro.geojson` (leave all other features unchanged):

1. **`lake_dead_sea` coordinates:**
   ```json
   [[
     [35.559, 31.765], [35.535, 31.764], [35.507, 31.755], [35.482, 31.737],
     [35.462, 31.710], [35.446, 31.678], [35.432, 31.648], [35.414, 31.622],
     [35.408, 31.602], [35.414, 31.572], [35.407, 31.546], [35.394, 31.516],
     [35.400, 31.474], [35.394, 31.436], [35.402, 31.394], [35.405, 31.348],
     [35.400, 31.304], [35.390, 31.268], [35.371, 31.236], [35.360, 31.208],
     [35.365, 31.174], [35.383, 31.142], [35.394, 31.113], [35.412, 31.095],
     [35.442, 31.087], [35.474, 31.086], [35.500, 31.096], [35.518, 31.114],
     [35.526, 31.142], [35.529, 31.170], [35.522, 31.192], [35.502, 31.205],
     [35.474, 31.214], [35.451, 31.235], [35.439, 31.270], [35.442, 31.312],
     [35.462, 31.345], [35.490, 31.367], [35.510, 31.366], [35.512, 31.348],
     [35.502, 31.318], [35.508, 31.304], [35.525, 31.310], [35.544, 31.326],
     [35.546, 31.356], [35.556, 31.394], [35.565, 31.432], [35.571, 31.468],
     [35.567, 31.500], [35.556, 31.538], [35.562, 31.584], [35.569, 31.632],
     [35.576, 31.680], [35.585, 31.720], [35.584, 31.748], [35.573, 31.761],
     [35.559, 31.765]
   ]]
   ```

2. **`river_arnon` coordinates:**
   ```json
   [
     [36.04, 31.425], [35.96, 31.455], [35.88, 31.472],
     [35.80, 31.458], [35.72, 31.474], [35.64, 31.460],
     [35.568, 31.468]
   ]
   ```

### Step 2.4: Replace `data/eras/nt-palestine/regions.geojson`
Every shared boundary (Jordan River, Dead Sea water midline west of Lisan, Kishon/Carmel seam, and gently curved Perea–Nabatea/Decapolis border) uses identical shared vertices with zero gaps or overlaps. Replace the entire file with:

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
              [35.032, 32.830],
              [34.95, 32.85],
              [33.4, 32.85],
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
        "notes": "Territory of Tyre, Sidon, and Ptolemais down to Haifa Bay / Kishon River; schematic."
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
              [35.06, 32.75],
              [35.032, 32.830],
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
              [33.4, 32.85],
              [34.95, 32.85],
              [35.032, 32.830],
              [35.06, 32.75],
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
              [33.4, 32.85]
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
        "notes": "Judea including the Carmel, Sharon, and Philistine coastal plain; schematic."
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
              [35.485, 31.590],
              [35.475, 31.468],
              [35.420, 31.340],
              [35.412, 31.265],
              [35.425, 31.180],
              [35.450, 31.095],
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
        "notes": "Idumea (south of Judea to Beersheba and the western Dead Sea); schematic."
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
              [35.79, 32.12],
              [35.76, 31.96],
              [35.80, 31.82],
              [35.78, 31.64],
              [35.72, 31.474],
              [35.64, 31.460],
              [35.568, 31.468],
              [35.475, 31.468],
              [35.485, 31.590],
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
              [35.80, 31.82],
              [35.76, 31.96],
              [35.79, 32.12],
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
        "notes": "Nabatean kingdom south of Decapolis, Perea, and Idumea (including the Lisan peninsula); schematic."
      }
    }
  ]
}
```

### Step 2.5: Patch `data/eras/nt-palestine/roads.geojson`
Update ONLY the `coordinates` of these three features in `data/eras/nt-palestine/roads.geojson`:

1. **`via_maris_galilee`** (routes cleanly through the Megiddo pass and Jezreel Valley between Nazareth and Mount Tabor, instead of snapping into Nazareth):
   ```json
   "coordinates": [
     [34.9304, 32.105],
     [34.985, 32.28],
     [35.06, 32.45],
     [35.184, 32.585],
     [35.34, 32.66],
     [35.43, 32.75],
     [35.5075, 32.8392],
     [35.575, 32.8811],
     [35.61, 33.03],
     [35.6939, 33.2472],
     [35.95, 33.39],
     [36.2919, 33.5131]
   ]
   ```
2. **`coastal_road_north`** (adds 2 inland waypoints south of Tyre so the road never enters the Mediterranean Sea):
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
     [35.195, 33.17],
     [35.22, 33.225],
     [35.2, 33.2667],
     [35.29, 33.41],
     [35.3758, 33.5606]
   ]
   ```
3. **`jerusalem_joppa_road`** (smooth curve between Jerusalem and Emmaus Nicopolis, no sharp elbow):
   ```json
   "coordinates": [
     [35.2342, 31.7767],
     [35.10, 31.815],
     [34.9895, 31.8393],
     [34.9, 31.95],
     [34.7531, 32.0522]
   ]
   ```

### Done Check (WP-2)
Run `npm run fetch:physical` and then run this verification command (MUST exit `0` with all `OK` and `UNDERWATER: []`):
```sh
node -e '
const fs = require("fs");
const places = JSON.parse(fs.readFileSync("data/places.geojson", "utf8")).features;
const land = JSON.parse(fs.readFileSync("data/physical/land-10m.geojson", "utf8")).features;
const lakes = JSON.parse(fs.readFileSync("data/physical/lakes-ancient.geojson", "utf8")).features;
const regions = JSON.parse(fs.readFileSync("data/eras/nt-palestine/regions.geojson", "utf8")).features;
const roads = JSON.parse(fs.readFileSync("data/eras/nt-palestine/roads.geojson", "utf8")).features;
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

const checks = [
  ["Lisan peninsula", [35.48, 31.28], "nabatea"],
  ["Masada", [35.3539, 31.3156], "idumea"],
  ["Mount Carmel", [35.043, 32.743], "judea"],
  ["Bethany beyond Jordan", [35.5503, 31.8372], "perea"],
  ["Jericho", [35.4631, 31.8561], "judea"],
];
for (const [name, pt, exp] of checks) {
  const hits = regions.filter(r => pip(pt, rings(r.geometry))).map(r => r.properties.id);
  if (hits.length !== 1 || hits[0] !== exp) {
    console.error(`REGION FAIL: ${name} got=[${hits}] expected=[${exp}]`);
    process.exit(1);
  }
  console.log(`REGION OK: ${name} -> ${exp}`);
}

const coastal = roads.find(r => r.properties.id === "coastal_road_north").geometry.coordinates;
for (const pt of coastal) {
  if (!pip(pt, landR)) {
    console.error("COASTAL ROAD IN WATER:", pt);
    process.exit(1);
  }
}
console.log("COASTAL ROAD OK");
'
```

---

## 3. WP-3: `print-bw` Legibility, Legend River Entry, RTL Non-Italic, i18n Polish & SVG Precision

### Problems Being Fixed
1. In `print-bw`, rivers (`#222222`, `1.5px`) and roads (`#222222`, `1.4px`) are visually indistinguishable, and region borders (`3 3`) look too close to uncertain routes (`5 3.5`).
2. The Legend lacks a River entry and labels the `importance: 1` circle `"Major city"` even though Bethlehem, Nazareth, and Capernaum are `category: "town"`.
3. Arabic and Hebrew labels receive synthesized faux-italic slanting on water names and uncertain places.
4. Marker polygon paths emit unrounded floats like `627.1500000000001`.
5. `i18n/ar.json` uses modern names (`القدس`, `الخليل`) instead of NT biblical names (`أورشليم`, `حبرون`); `i18n/es.json` lacks `eras` on `sea_of_galilee`; `i18n/he.json` uses Textus Receptus `בית עברה` instead of `בית עניה מעבר לירדן`.

### Files to Edit
* `themes/print-bw.json`
* `i18n/en.json`
* `i18n/es.json`
* `i18n/he.json`
* `i18n/ar.json`
* `scripts/lib/render.ts`

### Step 3.1: Replace `themes/print-bw.json`
Replace `themes/print-bw.json` with this exact high-legibility grayscale specification (thick dark rivers vs. thinner mid-gray roads vs. fine dotted region borders):

```json
{
  "id": "print-bw",
  "name": "Print Black & White",
  "print": true,
  "fontFamily": "'Noto Serif', 'Noto Serif Hebrew', 'Noto Naskh Arabic', serif",
  "background": "#cfcfcf",
  "land": { "fill": "#ffffff", "stroke": "#111111", "strokeWidth": 1.0 },
  "lakes": { "fill": "#cfcfcf", "stroke": "#111111", "strokeWidth": 1.0 },
  "rivers": { "stroke": "#111111", "strokeWidth": 2.2, "tributaryWidth": 1.25 },
  "regions": {
    "fills": ["#ffffff", "#ebebeb", "#e0e0e0", "#f3f3f3", "#e5e5e5", "#ffffff", "#eaeaea", "#dedede", "#f0f0f0", "#e6e6e6"],
    "opacity": 1.0,
    "stroke": "#777777",
    "strokeWidth": 0.7,
    "strokeDash": "1.5 2.5"
  },
  "modernBorders": { "stroke": "#000000", "strokeWidth": 0.9, "dash": "1 3 6 3" },
  "roads": { "stroke": "#666666", "strokeWidth": 1.25, "dash": null, "uncertainDash": "5 3.5" },
  "routeColors": {
    "journey_1": "#000000",
    "journey_2": "#333333",
    "journey_3": "#1a1a1a",
    "voyage_rome": "#444444"
  },
  "marker": { "fill": "#000000", "stroke": "#ffffff", "strokeWidth": 1.2, "hollowFill": "#ffffff", "hollowStroke": "#000000" },
  "mountain": { "fill": "#444444", "stroke": "#000000" },
  "label": { "fill": "#000000", "halo": "#ffffff", "haloWidth": 3.0 },
  "regionLabel": { "fill": "#222222", "opacity": 0.85, "letterSpacing": 3.5, "uppercase": true },
  "waterLabel": { "fill": "#111111" },
  "ui": { "text": "#000000", "panel": "#ffffff", "panelStroke": "#222222", "panelOpacity": 1 },
  "frame": { "stroke": "#111111", "strokeWidth": 1.5, "inset": 8 }
}
```

### Step 3.2: Update `i18n/en.json`, `i18n/es.json`, `i18n/he.json`, `i18n/ar.json`
Apply these exact edits in each file:

1. **`i18n/en.json`** (`ui`):
   * `"legend_city": "Major city or town"`
   * `"legend_town": "City or town"`
   * Add `"legend_river": "River"` (immediately after `"legend_uncertain"`)

2. **`i18n/es.json`**:
   * Under `places`:
     ```json
     "sea_of_galilee": {
       "default": "Mar de Galilea",
       "eras": {
         "twelve-tribes": "Mar de Cineret",
         "nt-palestine": "Mar de Galilea"
       }
     }
     ```
   * Under `ui`:
     * `"legend_city": "Ciudad o pueblo principal"`
     * `"legend_town": "Ciudad o población"`
     * Add `"legend_river": "Río"` (immediately after `"legend_uncertain"`)

3. **`i18n/he.json`**:
   * Under `places`:
     * `"bethany_beyond_jordan": "בית עניה מעבר לירדן"`
   * Under `ui`:
     * `"legend_city": "עיר או עיירה מרכזית"`
     * `"legend_town": "עיר או עיירה"`
     * Add `"legend_river": "נהר"` (immediately after `"legend_uncertain"`)

4. **`i18n/ar.json`**:
   * Under `places` (era-specific biblical names for NT Palestine while keeping modern names as `default`):
     * `"jerusalem": { "default": "القدس", "eras": { "nt-palestine": "أورشليم" } }`
     * `"hebron": { "default": "الخليل", "eras": { "nt-palestine": "حبرون" } }`
   * Under `ui`:
     * `"legend_city": "مدينة أو بلدة رئيسية"`
     * `"legend_town": "مدينة أو بلدة"`
     * Add `"legend_river": "نهر"` (immediately after `"legend_uncertain"`)

### Step 3.3: Update `scripts/lib/render.ts`
Make these exact changes in `scripts/lib/render.ts`:

1. **Export pure helpers** for unit testing:
   * Export `qMark`, `uncertainTag`, `svgAnchor`, and `routeArrows`.
2. **Add a 1-decimal coordinate formatter** at module scope:
   ```ts
   const r1 = (n: number): string => {
     const s = (Math.round(n * 10) / 10).toFixed(1);
     return s.endsWith(".0") ? s.slice(0, -2) : s;
   };
   ```
3. **Update `splitTwoLines`** so bare `"(?)"` / `"(؟)"` is never orphaned onto line 2:
   ```ts
   export function splitTwoLines(raw: string): [string] | [string, string] {
     const text = raw.trim();
     if (!text.includes(" ")) return [text];
     const parenIdx = text.indexOf(" (");
     if (parenIdx > 0) {
       const tail = text.slice(parenIdx + 1).trim();
       if (tail === "(?)" || tail === "(؟)") {
         const head = text.slice(0, parenIdx).trim();
         if (!head.includes(" ")) return [text];
       } else {
         return [text.slice(0, parenIdx).trim(), tail];
       }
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
4. **Disable faux-italic on RTL scripts:**
   * In `layer.kind === "label"` (water labels):
     ```ts
     rows.push(
       text(
         label,
         f.label.x,
         f.label.y,
         f.label.anchor,
         size,
         ` data-id="${esc(f.id)}"${rtl ? "" : ' font-style="italic"'}${haloAttrs(theme.waterLabel.fill)}`,
         f.label.rotation,
         f.label.twoLine,
       ),
     );
     ```
   * In `layer.kind === "point"` (uncertain place labels):
     Replace `${hollow ? ' font-style="italic"' : ""}` with `${hollow && !rtl ? ' font-style="italic"' : ""}`.
5. **Round mountain and site marker path coordinates with `r1(...)`:**
   ```ts
   if (f.category === "mountain") {
     const mt = theme.mountain;
     const h = r * 1.5;
     shape = `<path d="M${r1(f.x)},${r1(f.y - h)} L${r1(f.x + h)},${r1(f.y + r * 0.8)} L${r1(f.x - h)},${r1(f.y + r * 0.8)} Z" fill="${hollow ? m.hollowFill : mt.fill}" stroke="${hollow ? m.hollowStroke : mt.stroke}" stroke-width="${hollow ? 1.8 : 1.2}" stroke-linejoin="round"/>`;
   } else if (f.category === "site") {
     const h = r * 1.15;
     shape = `<path d="M${r1(f.x)},${r1(f.y - h)} L${r1(f.x + h)},${r1(f.y)} L${r1(f.x)},${r1(f.y + h)} L${r1(f.x - h)},${r1(f.y)} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
   } else {
     shape = `<circle cx="${r1(f.x)}" cy="${r1(f.y)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
   }
   ```
   Also round `legend_site` diamond path coordinates in `furniture()` using `r1(...)`.
6. **Add `legend_river` to `furniture()` legend & tighten vertical spacing to fit 8 rows cleanly:**
   * Insert this item immediately after `legend_uncertain` (and before `legend_road`):
     ```ts
     {
       key: "legend_river",
       sym: (cx, cy) =>
         `<path d="M${cx - 14},${cy} Q${cx - 5},${cy - 3} ${cx},${cy} T${cx + 14},${cy}" fill="none" stroke="${theme.rivers.stroke}" stroke-width="${theme.rivers.strokeWidth}" stroke-linecap="round"/>`,
     },
     ```
   * Update the loop vertical position from `const cy = lg.y + 50 + i * 21;` to:
     ```ts
     const cy = lg.y + 46 + i * 20;
     ```

### Done Check (WP-3)
* `npm run typecheck && npm run validate` MUST exit `0`.

---

## 4. WP-4: Collision-Free `labelOverrides`, `"Show all"` Variant Audit, & Hard Build Gates

### Problems Being Fixed
1. Region labels `GALILEE`, `SAMARIA`, `PHOENICIA`, `GAULANITIS`, and `NABATEA` cross borders/roads or crowd the legend.
2. `Bethany beyond the Jordan`, `Mount Carmel`, `Magdala`/`Tiberias`, and `Cana` crowd adjacent roads or labels.
3. Switching `"Site of Emmaus"` or `"Site of Cana"` to `"Show all"` causes `emmaus_qubeibeh`, `emmaus_motza`, `jerusalem`, `cana_kafr_kanna`, and `cana_khirbet_qana` to collide because `build-bundles.ts` never audits `"Show all"` mode.
4. `build-bundles.ts` only logs underwater points and collisions as warnings instead of failing the build.

### Files to Edit
* `maps/nt-palestine.map.json`
* `scripts/build-bundles.ts`

### Step 4.1: Update `maps/nt-palestine.map.json`
1. Update `furniture.legend` (tall enough for 8 rows inside the `inset: 8` frame):
   ```json
   "legend": { "x": 702, "y": 1008, "width": 272, "height": 214 }
   ```
2. Replace the entire `labelOverrides` object with these mathematically verified, zero-collision coordinates (verified for BOTH default mode AND `"Show all"` mode across `en`, `es`, `he`, `ar`):
   ```json
   "labelOverrides": {
     "jordan_river": { "anchor": "center", "dx": -14, "dy": 4, "rotation": -86 },
     "dead_sea": { "anchor": "center", "dx": 0, "dy": 0, "twoLine": true },
     "sea_of_galilee": { "anchor": "left", "dx": 10, "dy": -4, "twoLine": true },
     "galilee": { "anchor": "center", "dx": 4, "dy": -28 },
     "phoenicia": { "anchor": "center", "dx": 62, "dy": 20 },
     "gaulanitis": { "anchor": "center", "dx": -30, "dy": -2 },
     "samaria": { "anchor": "center", "dx": -24, "dy": 29 },
     "judea": { "anchor": "center", "dx": -80, "dy": 28 },
     "syria": { "anchor": "center", "dx": -32, "dy": -4 },
     "nabatea": { "anchor": "center", "dx": 16, "dy": -55 },
     "damascus": { "anchor": "right", "dx": -10, "dy": 4 },
     "tyre": { "anchor": "right", "dx": -8, "dy": 4 },
     "joppa": { "anchor": "right", "dx": -9, "dy": 4 },
     "caesarea": { "anchor": "right", "dx": -10, "dy": 4 },
     "mount_carmel": { "anchor": "right", "dx": -10, "dy": 4 },
     "chorazin": { "anchor": "center", "dx": -4, "dy": -9 },
     "capernaum": { "anchor": "right", "dx": -9, "dy": -1 },
     "magdala": { "anchor": "right", "dx": -8, "dy": 0 },
     "tiberias": { "anchor": "right", "dx": -8, "dy": 3 },
     "hippos": { "anchor": "left", "dx": 8, "dy": 6 },
     "cana_kafr_kanna": { "anchor": "left", "dx": 7, "dy": 5, "twoLine": true },
     "cana_khirbet_qana": { "anchor": "right", "dx": -9, "dy": -12, "twoLine": true },
     "sepphoris": { "anchor": "right", "dx": -8, "dy": 3 },
     "nazareth": { "anchor": "right", "dx": -9, "dy": 5 },
     "mount_tabor": { "anchor": "left", "dx": 7, "dy": 8 },
     "scythopolis": { "anchor": "right", "dx": -9, "dy": 4 },
     "sebaste": { "anchor": "right", "dx": -8, "dy": -2 },
     "sychar": { "anchor": "left", "dx": 8, "dy": -2 },
     "mount_gerizim": { "anchor": "left", "dx": 8, "dy": 10 },
     "jericho": { "anchor": "right", "dx": -8, "dy": -6 },
     "bethany_beyond_jordan": { "anchor": "left", "dx": 8, "dy": -6, "twoLine": true },
     "emmaus_nicopolis": { "anchor": "right", "dx": -8, "dy": 4, "twoLine": true },
     "emmaus_qubeibeh": { "anchor": "center", "dx": -16, "dy": -24, "twoLine": true },
     "emmaus_motza": { "anchor": "left", "dx": 8, "dy": -13, "twoLine": true },
     "jerusalem": { "anchor": "right", "dx": -9, "dy": 10 },
     "bethlehem": { "anchor": "right", "dx": -9, "dy": 8 },
     "bethany": { "anchor": "left", "dx": 8, "dy": 2 }
   }
   ```

### Step 4.2: Upgrade `scripts/build-bundles.ts` with Exact Multi-Line Height, `"Show all"` Variant Audit, and Hard Failure Gate
Make these exact updates in `scripts/build-bundles.ts`:

1. **Add helper `isMultiLine`** right below `textWidth`:
   ```ts
   function isMultiLine(texts: string[], twoLine: boolean): boolean {
     return twoLine && texts.some((t) => splitTwoLines(t).length === 2);
   }
   ```
   Use `const multi = isMultiLine(names, twoLine);` when calling `boxFor(x, y, w, fs, anchor, multi)` and when computing the baseline adjustment for fixed labels (`(multi ? 0 : fs * 0.35)`). This prevents single-line short labels like `"Cana (?)"` from being falsely measured as two lines tall in default mode.
2. **Track `underwaterCount`** during the settlement-in-water sanity check:
   ```ts
   let underwaterCount = 0;
   for (const it of pointItems) {
     const id = it.f.properties.id as string;
     const cat = it.f.properties.category as string;
     if (["city", "town", "site"].includes(cat) && isWater(it.x, it.y)) {
       underwaterCount++;
       warnings.push(`point ${id} falls inside water`);
     }
   }
   ```
3. **Add a `"Show all"` variant collision audit** immediately after step 3 (place label placement finishes), before assembling layers:
   ```ts
   // 4) Audit "Show all" variant mode: every variant point rendered simultaneously with full default names.
   let allVariantCollisions = 0;
   const allMarkerBoxes = pointItems.map(markerBox);
   const allBoxes: PlacedBox[] = [];
   for (const it of [...fixedLabels, ...pointItems]) {
     const id = it.f.properties.id as string;
     const lp = labelOf.get(`${it.layerId}:${id}`);
     if (!lp) continue;
     const isLabel = it.layerType === "label";
     const isRegion = it.f.properties.category === "region_label";
     const fs = isLabel
       ? isRegion
         ? cfg.typography.region
         : cfg.typography.water
       : cfg.typography.place[String(it.importance) as "1" | "2" | "3"];
     const ls = isRegion ? 3.5 : 0;
     const ns = isRegion ? "regions" : "places";
     const names = namesFor(i18n, ns, id, cfg.era, false, isRegion ? "high" : it.confidence);
     const twoLine = lp.twoLine ?? false;
     const multi = isMultiLine(names, twoLine);
     const w = textWidth(names, fs, ls, twoLine);
     const box = boxFor(lp.x, lp.y, w, fs, lp.anchor, multi);
     if (outside(box)) {
       allVariantCollisions++;
       warnings.push(`[all-variants] label ${id} outside viewport`);
     }
     for (const fb of fixedBoxes) {
       if (overlaps(box, fb, 0)) {
         allVariantCollisions++;
         warnings.push(`[all-variants] label ${id} overlaps map furniture`);
       }
     }
     for (const pb of allBoxes) {
       if (overlaps(box, pb.box, 0)) {
         allVariantCollisions++;
         warnings.push(`[all-variants] label ${id} overlaps ${pb.id}`);
       }
     }
     allMarkerBoxes.forEach((mb, mi) => {
       if (pointItems[mi] !== it && overlaps(box, mb, 0.5)) {
         allVariantCollisions++;
         warnings.push(`[all-variants] label ${id} overlaps marker ${pointItems[mi]!.f.properties.id}`);
       }
     });
     allBoxes.push({ id, box });
   }
   ```
4. **Update summary log & fail non-zero on regressions** (unless `--allow-warnings` is explicitly passed):
   * Update the log line at the end of `buildMap`:
     ```ts
     console.log(
       `  scale: ${scaleMetersPerUnit.toFixed(1)} m/unit; labels placed: ${order.length}; collisions: ${collisions}; all-variant collisions: ${allVariantCollisions}; underwater: ${underwaterCount}`,
     );
     for (const w of warnings) console.warn(`  warning: ${w}`);
     if (!process.argv.includes("--allow-warnings") && (collisions > 0 || allVariantCollisions > 0 || underwaterCount > 0)) {
       throw new Error(
         `${cfg.id} failed layout audit (collisions=${collisions}, allVariantCollisions=${allVariantCollisions}, underwater=${underwaterCount})`,
       );
     }
     ```
   * Also ignore flags starting with `--` when reading `only` in `main()`:
     ```ts
     const only = process.argv.slice(2).find((a) => !a.startsWith("--"));
     ```

### Done Check (WP-4)
Run:
```sh
npm run build
```
Output MUST show `collisions: 0; all-variant collisions: 0; underwater: 0` and exit `0`.

---

## 5. WP-5: Print Exporter RTL Font Verification & Web Demo Noto Font Embedding

### Problems Being Fixed
1. `scripts/export-print.ts` only checks `document.fonts.check` for `"Noto Sans"` / `"Noto Serif"`, so a broken Hebrew or Arabic font would pass silently.
2. `web-demo/src/main.ts` does not import `@fontsource/*` fonts, and `exportPng()` draws an unstyled SVG blob onto `<canvas>`, causing downloaded PNGs to fall back to OS system fonts instead of Noto.

### Files to Edit
* `scripts/export-print.ts`
* `web-demo/src/main.ts`

### Step 5.1: Verify Script-Specific Fonts in `scripts/export-print.ts`
Replace lines 121–128 (`const expectedFamily = ...` through `if (!loaded) ...`) with:
```ts
      const isPrint = themeId.startsWith("print-");
      const expectedFamilies: string[] = [isPrint ? "Noto Serif" : "Noto Sans"];
      if (lang === "he") expectedFamilies.push(isPrint ? "Noto Serif Hebrew" : "Noto Sans Hebrew");
      if (lang === "ar") expectedFamilies.push(isPrint ? "Noto Naskh Arabic" : "Noto Sans Arabic");
      for (const fam of expectedFamilies) {
        const loaded = await page.evaluate(
          (name) => document.fonts.check(`16px "${name}"`),
          fam,
        );
        if (!loaded) {
          throw new Error(`Expected embedded font "${fam}" failed to load for ${mapId}/${themeId}.${lang}`);
        }
      }
```

### Step 5.2: Import `@fontsource/*` & Inline `@font-face` Data URIs for PNG Export in `web-demo/src/main.ts`
1. At the very top of `web-demo/src/main.ts` (before existing imports), add:
   ```ts
   import "@fontsource/noto-sans/400.css";
   import "@fontsource/noto-sans/600.css";
   import "@fontsource/noto-sans/700.css";
   import "@fontsource/noto-sans/400-italic.css";
   import "@fontsource/noto-sans-hebrew/400.css";
   import "@fontsource/noto-sans-hebrew/600.css";
   import "@fontsource/noto-sans-hebrew/700.css";
   import "@fontsource/noto-sans-arabic/400.css";
   import "@fontsource/noto-sans-arabic/600.css";
   import "@fontsource/noto-sans-arabic/700.css";
   import "@fontsource/noto-serif/400.css";
   import "@fontsource/noto-serif/600.css";
   import "@fontsource/noto-serif/700.css";
   import "@fontsource/noto-serif/400-italic.css";
   import "@fontsource/noto-serif-hebrew/400.css";
   import "@fontsource/noto-serif-hebrew/600.css";
   import "@fontsource/noto-serif-hebrew/700.css";
   import "@fontsource/noto-naskh-arabic/400.css";
   import "@fontsource/noto-naskh-arabic/600.css";
   import "@fontsource/noto-naskh-arabic/700.css";
   ```
2. Add a cached helper `buildEmbeddedFontCss(theme: Theme, lang: string): Promise<string>` directly above `exportPng()` in `web-demo/src/main.ts`:
   ```ts
   const fontCssCache = new Map<string, string>();

   async function blobToDataUrl(blob: Blob): Promise<string> {
     return new Promise((resolve, reject) => {
       const reader = new FileReader();
       reader.onload = () => resolve(String(reader.result));
       reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
       reader.readAsDataURL(blob);
     });
   }

   async function buildEmbeddedFontCss(theme: Theme, lang: string): Promise<string> {
     const key = `${theme.print ? "serif" : "sans"}:${lang}`;
     const cached = fontCssCache.get(key);
     if (cached !== undefined) return cached;

     const wanted = new Set<string>([theme.print ? "Noto Serif" : "Noto Sans"]);
     if (lang === "he") wanted.add(theme.print ? "Noto Serif Hebrew" : "Noto Sans Hebrew");
     if (lang === "ar") wanted.add(theme.print ? "Noto Naskh Arabic" : "Noto Sans Arabic");

     const rules: string[] = [];
     const urlDataCache = new Map<string, string>();
     const urlRe = /url\((['"]?)([^'")]+)\1\)/g;

     for (const sheet of Array.from(document.styleSheets)) {
       let cssRules: CSSRuleList;
       try {
         cssRules = sheet.cssRules;
       } catch {
         continue;
       }
       for (const rule of Array.from(cssRules)) {
         if (!(rule instanceof CSSFontFaceRule)) continue;
         const fam = rule.style.getPropertyValue("font-family").replace(/['"]/g, "").trim();
         if (!wanted.has(fam)) continue;
         let text = rule.cssText;
         const matches = [...text.matchAll(urlRe)];
         for (const m of matches) {
           const rawUrl = m[2]!;
           if (rawUrl.startsWith("data:")) continue;
           const absUrl = new URL(rawUrl, sheet.href ?? window.location.href).href;
           if (!urlDataCache.has(absUrl)) {
             const res = await fetch(absUrl);
             if (!res.ok) continue;
             urlDataCache.set(absUrl, await blobToDataUrl(await res.blob()));
           }
           const dataUrl = urlDataCache.get(absUrl);
           if (dataUrl) text = text.replace(rawUrl, dataUrl);
         }
         rules.push(text);
       }
     }
     const combined = rules.join("\n");
     fontCssCache.set(key, combined);
     return combined;
   }
   ```
3. In `exportPng()`, inject `<style>${fontCss}</style>` right after the opening `<svg ...>` tag before creating `svgBlob`:
   ```ts
   async function exportPng(): Promise<void> {
     const bundle = cache.bundles.get(currentMapId)!;
     const theme = cache.themes.get(currentThemeId)!;
     const rawSvg = currentSvg();
     const fontCss = await buildEmbeddedFontCss(theme, currentLang);
     const svg = fontCss
       ? rawSvg.replace(/(<svg[^>]*>)/, `$1<style>${fontCss}</style>`)
       : rawSvg;
     const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
     ...
   ```

### Done Check (WP-5)
Run:
```sh
npm run typecheck && npm run build:web && npm run export:print -- --map nt-palestine --theme print-bw --lang ar --format png
```
All three commands MUST exit `0`.

---

## 6. WP-6: Flutter Package Parity & Painter Smoke Test

### Problems Being Fixed
1. `models.dart` still carries unused `regionPatterns` and the old `splitTwoLines` rule that splits `"Cana (?)"`.
2. `bible_map_painter.dart` still renders faux-italic on RTL scripts, uses `strokeWidth = 3` (2× too thick) on the north arrow halo, and lacks the `legend_river` row.
3. No test exercises `BibleMapPainter.paint(...)` end-to-end on real bundle data.

### Files to Edit
* `packages/flutter_bible_maps/lib/src/models.dart`
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `packages/flutter_bible_maps/test/models_test.dart`

### Step 6.1: Update `packages/flutter_bible_maps/lib/src/models.dart`
1. Update `splitTwoLines`:
   ```dart
   List<String> splitTwoLines(String raw) {
     final text = raw.trim();
     if (!text.contains(' ')) return [text];
     final parenIdx = text.indexOf(' (');
     if (parenIdx > 0) {
       final tail = text.substring(parenIdx + 1).trim();
       if (tail == '(?)' || tail == '(؟)') {
         final head = text.substring(0, parenIdx).trim();
         if (!head.contains(' ')) return [text];
       } else {
         return [text.substring(0, parenIdx).trim(), tail];
       }
     }
     final mid = text.length / 2;
     var bestIdx = -1;
     var bestDist = double.infinity;
     for (var i = 0; i < text.length; i++) {
       if (text[i] == ' ') {
         final dist = (i - mid).abs();
         if (dist < bestDist) {
           bestDist = dist;
           bestIdx = i;
         }
       }
     }
     if (bestIdx == -1) return [text];
     return [
       text.substring(0, bestIdx).trim(),
       text.substring(bestIdx + 1).trim(),
     ];
   }
   ```
2. Remove `regionPatterns` from `BibleMapTheme` (constructor parameter, field declaration, and `fromJson` parsing).

### Step 6.2: Update `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
1. **Disable italic for RTL** in `BibleMapTextCache.build`:
   * On water labels: change `fontStyle: FontStyle.italic,` to `fontStyle: rtl ? FontStyle.normal : FontStyle.italic,`.
   * On point labels: change `fontStyle: hollow ? FontStyle.italic : FontStyle.normal,` to `fontStyle: (hollow && !rtl) ? FontStyle.italic : FontStyle.normal,`.
2. **Add `legend_river`** to `BibleMapTextCache.build`:
   * Insert `'legend_river'` immediately after `'legend_uncertain'` in the legend keys loop.
3. **Fix north arrow halo stroke width** in `_paintFurniture`:
   * Change `..strokeWidth = 3` on the north arrow halo `Paint()` to `..strokeWidth = 1.5`.
4. **Add `legend_river` symbol & match 8-row vertical spacing** in `_paintFurniture`:
   * Insert immediately after `('legend_uncertain', ...)`:
     ```dart
     (
       'legend_river',
       (cx, cy) {
         final wave = Path()
           ..moveTo(cx - 14, cy)
           ..quadraticBezierTo(cx - 5, cy - 3, cx, cy)
           ..quadraticBezierTo(cx + 5, cy + 3, cx + 14, cy);
         canvas.drawPath(
           wave,
           Paint()
             ..color = theme.riverStroke
             ..strokeWidth = theme.riverStrokeWidth
             ..strokeCap = StrokeCap.round
             ..style = PaintingStyle.stroke,
         );
       },
     ),
     ```
   * Update legend row spacing from `final cy = lg.top + 50 + i * 21;` to:
     ```dart
     final cy = lg.top + 46 + i * 20;
     ```

### Step 6.3: Expand `packages/flutter_bible_maps/test/models_test.dart`
1. Add assertions to the `splitTwoLines` test:
   ```dart
   expect(splitTwoLines('Cana (?)'), ['Cana (?)']);
   expect(splitTwoLines('قانا (؟)'), ['قانا (؟)']);
   expect(splitTwoLines('Emmaus (Nicopolis)?'), ['Emmaus', '(Nicopolis)?']);
   ```
2. Add a `BibleMapPainter` smoke test using `PictureRecorder` + `Canvas` (importing `dart:io` and `dart:ui` as needed) that loads `../../dist/bundles/nt-palestine.bundle.json`, `../../i18n/en.json`, `../../i18n/ar.json`, `../../themes/app-light.json`, and `../../themes/print-bw.json`, constructs `CompiledBibleMap`, `BibleMapTextCache.build(...)`, and `BibleMapPainter`, and calls `painter.paint(canvas, bundle.viewport)` in both `(en, app-light, default)` and `(ar, print-bw, all-variants)` without throwing.

### Done Check (WP-6)
Run inside `packages/flutter_bible_maps/`:
```sh
flutter analyze && flutter test
```
MUST exit `0`.

---

## 7. WP-7: Automated TypeScript Unit Tests (`npm test`)

### Problems Being Fixed
The TypeScript pipeline (`scripts/lib/geom.ts`, `scripts/lib/render.ts`) currently has zero automated unit tests.

### Files to Create / Edit
* **Edit:** `package.json`
* **Create:** `scripts/lib/geom.test.ts`
* **Create:** `scripts/lib/render.test.ts`

### Step 7.1: Add `"test"` script to `package.json`
Under `"scripts"` in `package.json`, add:
```json
"test": "tsx --test scripts/**/*.test.ts",
```

### Step 7.2: Create `scripts/lib/geom.test.ts`
```ts
import assert from "node:assert/strict";
import test from "node:test";
import { smoothLine, snapLineToPlaces, type Pos } from "./geom.js";

test("snapLineToPlaces snaps exact city stops but ignores waypoints > 0.008 deg away", () => {
  const places: Pos[] = [
    [35.2978, 32.7021], // Nazareth
    [35.5075, 32.8392], // Magdala
    [35.1369, 31.8399], // Emmaus Qubeibeh
  ];
  const coords: Pos[] = [
    [35.34, 32.66],     // Jezreel Valley waypoint (~0.06 deg from Nazareth)
    [35.5075, 32.8392], // Exact Magdala
    [35.10, 31.815],    // Waypoint (~0.044 deg from Emmaus Qubeibeh)
  ];
  const { pts, pinned } = snapLineToPlaces(coords, places);
  assert.deepEqual(pts[0], [35.34, 32.66]);
  assert.equal(pinned.has(0), false);
  assert.deepEqual(pts[1], [35.5075, 32.8392]);
  assert.equal(pinned.has(1), true);
  assert.deepEqual(pts[2], [35.10, 31.815]);
  assert.equal(pinned.has(2), false);
});

test("smoothLine preserves endpoints and pinned city vertices across 2 Chaikin passes", () => {
  const pts: Pos[] = [
    [0, 0],
    [100, 0],
    [100, 100],
    [200, 100],
  ];
  const pinned = new Set([0, 2, 3]);
  const out = smoothLine(pts, pinned, 2);
  assert.deepEqual(out[0], [0, 0]);
  assert.deepEqual(out[out.length - 1], [200, 100]);
  assert.ok(
    out.some(([x, y]) => x === 100 && y === 100),
    "pinned interior vertex [100, 100] must stay exact",
  );
  assert.ok(out.length > pts.length, "unpinned bend should be subdivided");
});
```

### Step 7.3: Create `scripts/lib/render.test.ts`
```ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { qMark, renderSvg, routeArrows, splitTwoLines, svgAnchor, uncertainTag } from "./render.js";
import { Bundle, I18n, Theme } from "./schemas.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const loadJson = (rel: string) => JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));

test("splitTwoLines preserves bare (?) and (؟) on one line while wrapping qualifiers", () => {
  assert.deepEqual(splitTwoLines("Cana (?)"), ["Cana (?)"]);
  assert.deepEqual(splitTwoLines("قانا (؟)"), ["قانا (؟)"]);
  assert.deepEqual(splitTwoLines("Cana (Kafr Kanna)?"), ["Cana", "(Kafr Kanna)?"]);
  assert.deepEqual(splitTwoLines("Emmaus (Nicopolis)?"), ["Emmaus", "(Nicopolis)?"]);
  assert.deepEqual(splitTwoLines("Bethany beyond the Jordan"), [
    "Bethany beyond",
    "the Jordan",
  ]);
  assert.deepEqual(splitTwoLines("Dead Sea"), ["Dead", "Sea"]);
  assert.deepEqual(splitTwoLines("Jerusalem"), ["Jerusalem"]);
});

test("uncertainTag and qMark localize Arabic punctuation and avoid double parentheses", () => {
  assert.equal(qMark("en"), "?");
  assert.equal(qMark("ar"), "؟");
  assert.equal(uncertainTag("Cana", "en"), "Cana (?)");
  assert.equal(uncertainTag("Cana (Kafr Kanna)", "en"), "Cana (Kafr Kanna)?");
  assert.equal(uncertainTag("قانا", "ar"), "قانا (؟)");
});

test("svgAnchor maps physical anchors cleanly for LTR and RTL", () => {
  assert.equal(svgAnchor("left", false), "start");
  assert.equal(svgAnchor("right", false), "end");
  assert.equal(svgAnchor("center", false), "middle");
  assert.equal(svgAnchor("left", true), "end");
  assert.equal(svgAnchor("right", true), "start");
  assert.equal(svgAnchor("center", true), "middle");
});

test("routeArrows emits chevron paths for forward, backward, and both directions", () => {
  assert.equal(routeArrows("M0,0 L120,0", "forward", "#000", 2).length, 2);
  assert.equal(routeArrows("M0,0 L40,0", "backward", "#000", 2).length, 1);
  assert.equal(routeArrows("M0,0 L40,0", "both", "#000", 2).length, 2);
  assert.equal(routeArrows("M0,0 L10,0", "forward", "#000", 2).length, 0);
});

test("renderSvg disables faux-italic on RTL, includes legend river, rounds floats, and honors short vs all variants", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const light = Theme.parse(loadJson("themes/app-light.json"));

  const svgEn = renderSvg(bundle, en, light);
  assert.ok(svgEn.includes('font-style="italic"'), "LTR should use italic for water/uncertain labels");
  assert.ok(svgEn.includes(">River</text>"), "legend should include River entry");
  assert.ok(svgEn.includes(">Cana (?)</text>"), "default mode uses short variant name");
  assert.ok(!/\d+\.\d{5,}/.test(svgEn), "SVG must not contain unrounded floating-point noise");

  const svgAll = renderSvg(bundle, en, light, { variants: { cana: "all", emmaus: "all" } });
  assert.ok(svgAll.includes("(Kafr Kanna)?"), "Show all mode renders full disambiguated variant name");
  assert.ok(svgAll.includes("(Khirbet Qana)?"), "Show all mode renders alternate variant");

  const svgAr = renderSvg(bundle, ar, light, {}, en);
  assert.ok(!svgAr.includes('font-style="italic"'), "RTL must not apply faux-italic");
  assert.ok(svgAr.includes("أورشليم"), "Arabic NT Palestine uses biblical name أورشليم");
  assert.ok(svgAr.includes("حبرون"), "Arabic NT Palestine uses biblical name حبرون");
  assert.ok(svgAr.includes(">نهر</text>"), "Arabic legend includes River entry");
});
```

### Done Check (WP-7)
Run:
```sh
npm test && npm run typecheck
```
MUST exit `0` with all tests passing.

---

## 8. Final End-to-End Verification Matrix

Run every command below in exact order — **every command MUST exit `0`**:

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

### Mandatory Visual Inspection Checklist
Open and inspect `app-light.en.png`, `app-dark.en.png`, `print-color.en.png`, `print-bw.en.png`, `app-light.es.png`, `app-light.he.png`, and `app-light.ar.png` under `dist/png/nt-palestine/`:

* [ ] **Via Maris & Nazareth:** `via_maris_galilee` passes smoothly SE of Nazareth through the Jezreel Valley (no longer bends sharply into Nazareth's dot).
* [ ] **Dead Sea & Lisan Peninsula:** Southern Dead Sea basin is smooth; the **Lisan peninsula** on the east side is colored **Nabatea tan** (NOT Idumea peach); **Arnon River** meanders gently without crowding `NABATEA`.
* [ ] **Mount Carmel & Coastal Road:** No horizontal color seam slices across the Mount Carmel headland; `coastal_road_north` stays strictly on land south of Tyre.
* [ ] **Smooth Roads:** `jerusalem_joppa_road`, `jericho_perea_road`, and `ridge_route` curve smoothly with zero polygonal elbows.
* [ ] **`print-bw.en.png` Legibility:** Rivers (`2.2px` `#111111`) are unmistakably bolder/darker than roads (`1.25px` `#666666`); fine dotted region borders (`1.5 2.5`) are clearly distinct from dashed uncertain routes (`5 3.5`); adjacent region grays separate visually.
* [ ] **Region Labels:** `GALILEE` sits inside Upper Galilee (clear of the coastal road); `SAMARIA` sits inside purple Samaria (clear of Via Maris and Mount Gerizim); `PHOENICIA` sits cleanly north of Tyre; `GAULANITIS` sits west of the dashed Decapolis road; `NABATEA` has clean breathing room above the Legend and below the Arnon.
* [ ] **Place Labels:** `Bethany beyond the Jordan` clears `jericho_perea_road`; `Mount Carmel` clears the coastal road; `Magdala` and `Tiberias` have comfortable vertical separation; `Cana (?)` clears roads and markers.
* [ ] **Legend:** Contains all 8 entries (`Major city or town`, `City or town`, `Fortress or site`, `Mountain`, `Uncertain or traditional location`, `River`, `Ancient road`, `Uncertain route`) comfortably inside the box in all 4 languages.
* [ ] **RTL (`ar` & `he`):** Zero faux-italic slant on water or uncertain labels; Arabic shows `أورشليم` and `حبرون` with `؟` on `قانا (؟)` and `عمواس (؟)`; Hebrew shows `בית עניה מעבר לירדן`.
* [ ] **Web Demo & `"Show all"` Mode:** Launch `npm run dev`, switch `Site of Emmaus` and `Site of Cana` to `Show all` — verify zero overlapping labels, crisp Noto typography, and click `Download PNG` to verify the exported PNG retains Noto fonts.
* [ ] **Budgets:** `dist/bundles/nt-palestine.bundle.json < 40 KB` and all `dist/svg/nt-palestine/*.svg < 50 KB`.
