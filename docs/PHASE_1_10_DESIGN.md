# Phase 1.10 Final Publish-Quality Polish & Hardened QC Specification (`nt-palestine` v1 Freeze)

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-6** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every coordinate array, color hex, formula, label override, QC check, and verification command is specified verbatim below.  
**Scope freeze:** Phase 1.10 is the **final** v1 polish pass for `nt-palestine`. Once all Done Checks and the Visual Verification Gate pass, freeze `nt-palestine` as publish-ready v1 and proceed to Phase 2 maps (`pauls-journeys`, etc.) — do **not** open a Phase 1.11 for additional `nt-palestine` tweaks.

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`). Every edited GeoJSON feature keeps its existing allowlisted `"source"` value (`"original-cc0"`, `"pd-pre1930"`, `"nasadem-30m"`, `"wikidata-cc0"`).
2. **Zero New Dependencies:** Do not add any new packages to `package.json` or `pubspec.yaml`.
3. **File Size Budgets:** `dist/bundles/nt-palestine.bundle.json` MUST remain `< 150 KB` (target `< 60 KB`), and every `dist/svg/nt-palestine/*.svg` MUST remain `< 200 KB` (target `< 80 KB`).
4. **Cross-Platform Parity:** The compact legend layout formula (`lgHeight = 52 + items.length * 18`, title baseline `lgY + 23`, row center `lgY + 42 + i * 18`) MUST be mirrored identically in `scripts/lib/render.ts`, `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`, and `docs/BUNDLE_FORMAT.md`.
5. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Organic Region Boundaries, Road Clearance & Hydrology Refinements

### Problems Being Fixed
1. **Ruler-straight regional borders & border-on-river / border-on-label clutter:**
   - In `data/eras/nt-palestine/regions.geojson`, the `phoenicia`–`syria` border is a dead-straight vertical line, `syria`–`gaulanitis` has a sharp tent peak right over `Mount Hermon`'s label followed by a flat horizontal line, `gaulanitis`–`decapolis` runs parallel to (and slightly north of) the Yarmuk River creating an ugly double-track in `print-bw`, `perea`–`decapolis` cuts straight through the `Jabbok R.` label, and `decapolis`–`nabatea` / `phoenicia`–`judea` are ruler-straight horizontal segments.
2. **Upper Jordan road fusion & Cana road crossing:**
   - `via_maris_galilee` hugs `river_jordan_upper` within ~2.8 px south of Caesarea Philippi (merging into a dark smudge in `print-bw`), and both `via_maris_galilee` and `galilee_cross_road` converge right behind the `Cana (?)` label.
3. **Minor hydrography kinks:**
   - `lake_dead_sea`'s eastern Lisan peninsula has a slight sharp downward hook, and `river_jabbok` / `river_arnon` have abrupt eastern elbows.

### Files to Edit
* `data/eras/nt-palestine/regions.geojson`
* `data/eras/nt-palestine/roads.geojson`
* `data/physical/levant-ancient-hydro.geojson` (then regenerate `data/physical/lakes-ancient.geojson` and `data/physical/rivers-10m.geojson` offline via `npm run fetch:physical`)

### Step 1.1: Organic, River-Aligned Region Boundaries (`data/eras/nt-palestine/regions.geojson`)
Replace `geometry.coordinates[0][0]` of ONLY these 7 features (`phoenicia`, `gaulanitis`, `syria`, `judea`, `perea`, `decapolis`, `nabatea`) with the exact verbatim rings below. Leave `galilee`, `samaria`, and `idumea` **unchanged**.

Every shared border between adjacent regions is vertex-identical (in reverse order on the neighbor), mathematically verified to yield **`regionGaps = 0`** and **`regionOverlaps = 0`**:
- `gaulanitis` ↔ `decapolis` follows `river_yarmuk` exactly (`[35.566, 32.636]` → `[36.18, 32.735]`) so the river stroke cleanly covers the dotted border in `print-bw` instead of creating a parallel track.
- `syria` ↔ `gaulanitis` sweeps smoothly north of `Mount Hermon` (`33.47°N`), leaving `Mount Hermon` and its label cleanly clear of the border.
- `perea` ↔ `decapolis` curves smoothly east of the `Jabbok R.` label while staying west of `Gerasa` and `Philadelphia`.
- `perea` ↔ `nabatea` aligns exactly to `river_arnon` (`[35.72, 31.472]` → `[35.568, 31.468]`).

1. **`phoenicia`**:
   ```json
   [
     [33.4, 34.1],
     [35.64, 34.1],
     [35.62, 33.90],
     [35.59, 33.72],
     [35.56, 33.58],
     [35.55, 33.46],
     [35.57, 33.37],
     [35.54, 33.24],
     [35.42, 33.14],
     [35.24, 33.08],
     [35.16, 32.98],
     [35.14, 32.85],
     [35.08, 32.83],
     [35.032, 32.830],
     [35.06, 32.75],
     [35.12, 32.66],
     [35.03, 32.645],
     [34.93, 32.64],
     [33.4, 32.64],
     [33.4, 34.1]
   ]
   ```

2. **`gaulanitis`**:
   ```json
   [
     [35.614, 33.125],
     [35.54, 33.24],
     [35.57, 33.37],
     [35.66, 33.43],
     [35.78, 33.47],
     [35.92, 33.47],
     [36.06, 33.42],
     [36.22, 33.35],
     [36.38, 33.30],
     [36.56, 33.27],
     [36.78, 33.26],
     [37.0, 33.25],
     [37.0, 32.81],
     [36.75, 32.80],
     [36.52, 32.78],
     [36.34, 32.75],
     [36.18, 32.735],
     [36.07, 32.742],
     [35.96, 32.732],
     [35.86, 32.725],
     [35.77, 32.705],
     [35.70, 32.688],
     [35.63, 32.668],
     [35.566, 32.636],
     [35.568, 32.655],
     [35.565, 32.680],
     [35.574, 32.705],
     [35.578, 32.724],
     [35.605, 32.888],
     [35.610, 32.915],
     [35.616, 32.945],
     [35.621, 32.980],
     [35.618, 33.015],
     [35.610, 33.050],
     [35.610, 33.088],
     [35.614, 33.125]
   ]
   ```

3. **`syria`**:
   ```json
   [
     [35.64, 34.1],
     [37.0, 34.1],
     [37.0, 33.25],
     [36.78, 33.26],
     [36.56, 33.27],
     [36.38, 33.30],
     [36.22, 33.35],
     [36.06, 33.42],
     [35.92, 33.47],
     [35.78, 33.47],
     [35.66, 33.43],
     [35.57, 33.37],
     [35.55, 33.46],
     [35.56, 33.58],
     [35.59, 33.72],
     [35.62, 33.90],
     [35.64, 34.1]
   ]
   ```

4. **`judea`**:
   ```json
   [
     [33.4, 32.64],
     [34.93, 32.64],
     [35.03, 32.645],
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
     [33.4, 32.64]
   ]
   ```

5. **`perea`**:
   ```json
   [
     [35.558, 32.405],
     [35.68, 32.38],
     [35.77, 32.31],
     [35.83, 32.22],
     [35.85, 32.12],
     [35.83, 32.00],
     [35.82, 31.90],
     [35.80, 31.82],
     [35.78, 31.64],
     [35.72, 31.472],
     [35.64, 31.462],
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
   ```

6. **`decapolis`**:
   ```json
   [
     [35.566, 32.636],
     [35.63, 32.668],
     [35.70, 32.688],
     [35.77, 32.705],
     [35.86, 32.725],
     [35.96, 32.732],
     [36.07, 32.742],
     [36.18, 32.735],
     [36.34, 32.75],
     [36.52, 32.78],
     [36.75, 32.80],
     [37.0, 32.81],
     [37.0, 31.86],
     [36.68, 31.88],
     [36.42, 31.89],
     [36.22, 31.87],
     [36.06, 31.84],
     [35.92, 31.85],
     [35.80, 31.82],
     [35.82, 31.90],
     [35.83, 32.00],
     [35.85, 32.12],
     [35.83, 32.22],
     [35.77, 32.31],
     [35.68, 32.38],
     [35.558, 32.405],
     [35.47, 32.42],
     [35.44, 32.49],
     [35.37, 32.56],
     [35.47, 32.59],
     [35.566, 32.636]
   ]
   ```

7. **`nabatea`**:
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
     [35.64, 31.462],
     [35.72, 31.472],
     [35.78, 31.64],
     [35.80, 31.82],
     [35.92, 31.85],
     [36.06, 31.84],
     [36.22, 31.87],
     [36.42, 31.89],
     [36.68, 31.88],
     [37.0, 31.86],
     [37.0, 30.4],
     [33.4, 30.4],
     [33.4, 31.26]
   ]
   ```

### Step 1.2: Road Waypoint Clearance (`data/eras/nt-palestine/roads.geojson`)
Update ONLY these 2 features in `data/eras/nt-palestine/roads.geojson` (both mathematically verified to produce **0 road-in-water hits** after 2 Chaikin smoothing passes):

1. **`via_maris_galilee`** (nudged ~`0.02°` west of the Upper Jordan south of Caesarea Philippi so river and road remain visually distinct, and curved slightly southeast past `[35.455, 32.735]` so it clears `Cana (?)`):
   ```json
   "coordinates": [
     [34.9304, 32.105],
     [34.985, 32.28],
     [35.06, 32.45],
     [35.184, 32.585],
     [35.34, 32.66],
     [35.455, 32.735],
     [35.5075, 32.8392],
     [35.530, 32.872],
     [35.575, 32.8811],
     [35.578, 32.955],
     [35.570, 33.045],
     [35.574, 33.125],
     [35.605, 33.195],
     [35.650, 33.232],
     [35.6939, 33.2472],
     [35.95, 33.39],
     [36.2919, 33.5131]
   ]
   ```

2. **`galilee_cross_road`** (lifts the mid-segment slightly north between Cana and Tiberias to open space for `Cana (?)`):
   ```json
   "coordinates": [
     [35.0839, 32.9261],
     [35.155, 32.845],
     [35.225, 32.790],
     [35.2838, 32.7541],
     [35.3444, 32.7469],
     [35.435, 32.782],
     [35.5247, 32.7897]
   ]
   ```

### Step 1.3: Hydrology Polish (`data/physical/levant-ancient-hydro.geojson`)
Update ONLY these 3 features in `data/physical/levant-ancient-hydro.geojson` (leave all other features intact):

1. **`lake_dead_sea`** (smoother, less hooked Lisan peninsula):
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
     [35.508, 31.142], [35.504, 31.172], [35.494, 31.198], [35.476, 31.218],
     [35.456, 31.230], [35.444, 31.248], [35.440, 31.274], [35.444, 31.302],
     [35.454, 31.328], [35.472, 31.346], [35.494, 31.352], [35.518, 31.348],
     [35.534, 31.342], [35.546, 31.348], [35.554, 31.368], [35.559, 31.398],
     [35.565, 31.432], [35.571, 31.468], [35.567, 31.500], [35.556, 31.538],
     [35.562, 31.584], [35.569, 31.632], [35.576, 31.680], [35.585, 31.720],
     [35.584, 31.748], [35.573, 31.761], [35.559, 31.765]
   ]
   ```

2. **`river_jabbok`** (softer eastern curve):
   ```json
   "coordinates": [
     [36.03, 32.095],
     [35.97, 32.135],
     [35.90, 32.178],
     [35.82, 32.198],
     [35.74, 32.194],
     [35.67, 32.178],
     [35.61, 32.156],
     [35.548, 32.128]
   ]
   ```

3. **`river_arnon`** (softer eastern bend, exact match to `perea`–`nabatea` border `[35.72, 31.472]` → `[35.568, 31.468]`):
   ```json
   "coordinates": [
     [36.05, 31.418],
     [35.97, 31.448],
     [35.89, 31.468],
     [35.80, 31.462],
     [35.72, 31.472],
     [35.64, 31.462],
     [35.568, 31.468]
   ]
   ```

Then immediately run `npm run fetch:physical` (uses cached Natural Earth data in `.cache/natural-earth/`, zero network required) to regenerate `data/physical/lakes-ancient.geojson` and `data/physical/rivers-10m.geojson`.

### Done Check (WP-1)
Run:
```bash
npm run fetch:physical && npm run validate
```
Expected: `Validation passed` with exit code `0`.

---

## 2. WP-2: Theme Hierarchy Polish (`print-bw` & `app-dark`)

### Problems Being Fixed
1. In `themes/print-bw.json`, the dash-dot region boundary (`#555555`, `0.9px`, `"6 2.5 1.5 2.5"`) is visually too heavy and competes directly with the dashed uncertain route (`"4.5 3"`). Changing region boundaries to a lighter, finer **dotted** line (`#7a7a7a`, `0.7px`, `"1.5 3"`) establishes a clear 4-level grayscale hierarchy:
   - Rivers: solid black (`#1a1a1a`, `2.0px` / `1.25px`)
   - Ancient roads: cased double-line (`#444444` outer `2.3px`, `#ffffff` core `0.9px`)
   - Uncertain routes: dark dashed (`#444444`, `1.2px`, `"4.5 3"`)
   - Region boundaries: soft dotted (`#7a7a7a`, `0.7px`, `"1.5 3"`) + subtle light-gray fill variation
2. In `themes/app-dark.json`, `mountain.stroke` (`#3a2e1f`) blends into dark land (`#2a333f`) and the dark legend panel (`#10171f`).

### Files to Edit
* `themes/print-bw.json`
* `themes/app-dark.json`

### Step 2.1: Update `themes/print-bw.json`
Update ONLY the `"regions"` block in `themes/print-bw.json` to:
```json
  "regions": {
    "fills": ["#e9e9e9", "#fcfcfc", "#e3e3e3", "#f6f6f6", "#e7e7e7", "#f9f9f9", "#e5e5e5", "#f3f3f3", "#e1e1e1", "#f1f1f1"],
    "opacity": 1.0,
    "stroke": "#7a7a7a",
    "strokeWidth": 0.7,
    "strokeDash": "1.5 3"
  },
```
Leave every other property in `themes/print-bw.json` unchanged.

### Step 2.2: Update `themes/app-dark.json`
Update ONLY the `"mountain"` line in `themes/app-dark.json` to:
```json
  "mountain": { "fill": "#c2a278", "stroke": "#8c7355" },
```
Leave every other property in `themes/app-dark.json` unchanged.

### Done Check (WP-2)
Run:
```bash
npm run validate
```
Expected: `Validation passed` with exit code `0`.

---

## 3. WP-3: Compact Legend Layout & Hardened Cartographic QC Gates

### Problems Being Fixed
1. **Showstopper `print-bw` regression:** When `print-bw` appends the 9th `legend_region_border` row, `lgHeight = 46 + 9 * 20 + 8 = 234` expands the legend box 20 px upward (`lgY = 978`), completely covering `NABATEA` in all 4 languages.
2. **QC blind spots in `scripts/build-bundles.ts`:**
   - `fixedBoxes` only checked the 8-row legend box (`fur.legend.y`), not the worst-case 9-row `print-bw` height, and did not reflect the `#title-cartouche` box.
   - `outside(box)` checked `4px` instead of the `22px` print frame inset (`FRAME_INSET = 22`).
   - Furniture overlaps and viewport overflows only emitted warnings instead of incrementing `collisions` and failing the build.
   - `boxFor` / `lineBoxesFor` ignored `rotation` (giving wrong bounding boxes for rotated labels like `phoenicia` and `jordan_river`).
   - There was no check ensuring every `region_label` actually sits inside its own region polygon (which let `PHOENICIA` spill into Syria/Gaulanitis and `SAMARIA` spill across its western border).

### Files to Edit
* `scripts/lib/render.ts`
* `scripts/build-bundles.ts`

### Step 3.1: Compact Legend Geometry (`scripts/lib/render.ts`)
In `scripts/lib/render.ts` inside `innerFurniture()` (lines ~501–516), replace the legend height and row layout block:

**Target:**
```ts
    const lgHeight = 46 + items.length * 20 + 8;
    const lgY = lg.y + lg.height - lgHeight;
    rows.push(
      `<g id="legend"><rect x="${lg.x}" y="${lgY}" width="${lg.width}" height="${lgHeight}" rx="6" fill="${ui.panel}" fill-opacity="${ui.panelOpacity}" stroke="${ui.panelStroke}" stroke-width="1"/>`,
    );
    const symX = rtl ? lg.x + lg.width - 26 : lg.x + 26;
    const txtX = rtl ? lg.x + lg.width - 52 : lg.x + 52;
    const titleX = rtl ? lg.x + lg.width - 14 : lg.x + 14;
    const lgAnchor: LabelPos["anchor"] = rtl ? "right" : "left";
    rows.push(text(names.ui("legend_title"), titleX, lgY + 24, lgAnchor, 14, ` font-weight="700" fill="${ui.text}"`));
    items.forEach((it, i) => {
      const cy = lgY + 46 + i * 20;
      rows.push(it.sym(symX, cy));
      rows.push(text(names.ui(it.key), txtX, cy + 4, lgAnchor, 12, ` fill="${ui.text}"`));
    });
```

**Replacement:**
```ts
    const lgRowPitch = 18;
    const lgHeight = 52 + items.length * lgRowPitch;
    const lgY = lg.y + lg.height - lgHeight;
    rows.push(
      `<g id="legend"><rect x="${lg.x}" y="${lgY}" width="${lg.width}" height="${lgHeight}" rx="6" fill="${ui.panel}" fill-opacity="${ui.panelOpacity}" stroke="${ui.panelStroke}" stroke-width="1"/>`,
    );
    const symX = rtl ? lg.x + lg.width - 26 : lg.x + 26;
    const txtX = rtl ? lg.x + lg.width - 52 : lg.x + 52;
    const titleX = rtl ? lg.x + lg.width - 14 : lg.x + 14;
    const lgAnchor: LabelPos["anchor"] = rtl ? "right" : "left";
    rows.push(text(names.ui("legend_title"), titleX, lgY + 23, lgAnchor, 14, ` font-weight="700" fill="${ui.text}"`));
    items.forEach((it, i) => {
      const cy = lgY + 42 + i * lgRowPitch;
      rows.push(it.sym(symX, cy));
      rows.push(text(names.ui(it.key), txtX, cy + 4, lgAnchor, 12, ` fill="${ui.text}"`));
    });
```

Result with `legend: { x: 694, y: 1002, width: 270, height: 214 }` (bottom `1216`, 12 px above the `1228` print neatline):
- 8-row themes (`print-color`, `app-light`, `app-dark`): `lgHeight = 196`, `lgY = 1020`.
- 9-row theme (`print-bw`): `lgHeight = 214`, `lgY = 1002`.

### Step 3.2: Harden Layout & Cartographic QC (`scripts/build-bundles.ts`)
Make these exact 5 upgrades in `scripts/build-bundles.ts`:

1. **Rotation-aware `boxFor` and `lineBoxesFor`:**
   Update `boxFor` to accept an optional `rotation = 0` parameter and compute the axis-aligned envelope of the 4 rotated corners around `(x, y)`:
   ```ts
   function boxFor(
     x: number,
     y: number,
     w: number,
     fs: number,
     anchor: Anchor,
     twoLine = false,
     rotation = 0,
   ): Box {
     const x0 = anchor === "left" ? x : anchor === "right" ? x - w : x - w / 2;
     const base: Box = twoLine
       ? { x0, x1: x0 + w, y0: y - (fs * 2.15) / 2, y1: y + (fs * 2.15) / 2 }
       : { x0, x1: x0 + w, y0: y - ASCENT * fs, y1: y + DESCENT * fs };
     if (!rotation) return base;
     const rad = (rotation * Math.PI) / 180;
     const cos = Math.cos(rad);
     const sin = Math.sin(rad);
     const corners = [
       [base.x0 - x, base.y0 - y],
       [base.x1 - x, base.y0 - y],
       [base.x1 - x, base.y1 - y],
       [base.x0 - x, base.y1 - y],
     ].map(([dx, dy]) => [x + dx! * cos - dy! * sin, y + dx! * sin + dy! * cos] as const);
     return {
       x0: Math.min(...corners.map((c) => c[0])),
       x1: Math.max(...corners.map((c) => c[0])),
       y0: Math.min(...corners.map((c) => c[1])),
       y1: Math.max(...corners.map((c) => c[1])),
     };
   }
   ```
   Update `lineBoxesFor` to accept optional `rotation = 0`: when `rotation !== 0`, return `[boxFor(x, y, textWidth(texts, fs, ls, twoLine), fs, anchor, isMultiLine(texts, twoLine), rotation)]`. Pass `ov?.rotation ?? 0` / `lp.rotation ?? 0` in all call sites (`fixedLabels`, point overrides, and `all-variants` audit).

2. **Worst-case 9-row legend + title cartouche in `fixedBoxes`:**
   Replace the `fixedBoxes` definition (~line 371) with:
   ```ts
   const MAX_LEGEND_HEIGHT = 52 + 9 * 18; // worst-case 9-row print-bw legend (214px)
   const legendBottom = fur.legend.y + fur.legend.height;
   const legendTop = Math.min(fur.legend.y, legendBottom - MAX_LEGEND_HEIGHT);
   const fixedBoxes: Box[] = [
     { x0: Math.min(fur.title.x - 6, 34), y0: Math.min(fur.title.y - 32, 34), x1: Math.max(fur.title.x + 450, 484), y1: Math.max(fur.title.y + 10, 78) },
     { x0: fur.northArrow.x - 30, y0: fur.northArrow.y - 40, x1: fur.northArrow.x + 30, y1: fur.northArrow.y + 40 },
     { x0: fur.scaleBar.x - 8, y0: fur.scaleBar.y - 26, x1: fur.scaleBar.x + 260, y1: fur.scaleBar.y + 36 },
     { x0: fur.legend.x, y0: legendTop, x1: fur.legend.x + fur.legend.width, y1: legendBottom },
   ];
   ```

3. **Print-frame `outside(box)` inset & fatal furniture/viewport checks:**
   - Replace `const outside = (box: Box) => box.x0 < 4 || box.x1 > W - 4 || box.y0 < 4 || box.y1 > H - 4;` with:
     ```ts
     const FRAME_INSET = 22;
     const outside = (box: Box) =>
       box.x0 < FRAME_INSET || box.x1 > W - FRAME_INSET || box.y0 < FRAME_INSET || box.y1 > H - FRAME_INSET;
     ```
   - In BOTH the `fixedLabels` audit block (~lines 553–554) AND the point override audit block (~lines 599–602), increment `collisions++` whenever `outside(box)` or `overlaps(box, fb, 0)` triggers so furniture overlaps (such as `NABATEA` under the `print-bw` legend) and neatline overflows **fail the build** rather than logging a silent warning.

4. **QC Gate #4: Region-label containment check (`regionOutside`):**
   Right after the existing `regionGaps` / `regionOverlaps` QC check (~line 898), build `regionMaskById = new Map<string, Mask>()` from `clippedRegions.features` (keyed by `String(f.properties?.id)`) and check every placed `region_label` feature:
   ```ts
   // 4) Region-label containment check: center and +/-42% English label span must lie inside own region polygon.
   let regionOutside = 0;
   if (clippedRegions && clippedRegions.features.length > 0) {
     const regionMaskById = new Map<string, Mask>(
       clippedRegions.features.map((f) => [String(f.properties?.id ?? ""), new Mask(polyRings(f.geometry, project))]),
     );
     const enTr = i18n.get("en");
     for (const it of fixedLabels) {
       if (it.f.properties.category !== "region_label") continue;
       const id = String(it.f.properties.id);
       const mask = regionMaskById.get(id);
       const lp = labelOf.get(`${it.layerId}:${id}`);
       if (!mask || !lp) continue;
       const fs = cfg.typography.region;
       const cy = lp.y - fs * 0.35;
       const rawEn = resolveName(enTr?.regions[id], cfg.era, false) ?? id;
       const estW = [...rawEn.toUpperCase()].length * (CHAR_W * fs + 3.5);
       const rad = ((lp.rotation ?? 0) * Math.PI) / 180;
       const dx = Math.cos(rad) * (estW * 0.42);
       const dy = Math.sin(rad) * (estW * 0.42);
       const samples: Pos[] = [
         [lp.x - dx, cy - dy],
         [lp.x, cy],
         [lp.x + dx, cy + dy],
       ];
       if (samples.some(([sx, sy]) => !mask.contains(sx, sy))) {
         regionOutside++;
         warnings.push(`region label ${id} extends outside its own region polygon`);
       }
     }
   }
   ```
   Include `regionOutside=${regionOutside}` in the `geometry QC:` log line and add `regionOutside > 0` to the fatal error condition at the end of `buildMap`.

### Done Check (WP-3)
Run:
```bash
npm run typecheck
```
Expected: exit code `0` (note: do not expect `npm run build` to pass until WP-4 updates `maps/nt-palestine.map.json` — the new QC gates *should* catch the old `nabatea`, `phoenicia`, and `samaria` positions!).

---

## 4. WP-4: `nt-palestine` Furniture & Label Placement Polish (`maps/nt-palestine.map.json`)

### Problems Being Fixed
- **`nabatea`:** Lifted cleanly above the 9-row `print-bw` legend (`baseline y ≈ 987.3`, bottom `~991.4`, clearing the `y = 1002` legend top by `> 10 px` while remaining `> 30 px` below `Arnon R.`).
- **`phoenicia`:** Rotated `-68°` along the Phoenician coastal strip (`dx: 40, dy: 24`) so 100% of `PHOENICIA` (and Arabic/Hebrew/Spanish equivalents) stays strictly inside Phoenicia and clear of the `phoenicia`–`syria` border.
- **`galilee`:** Shifted east/south (`dx: 18, dy: -20`) so `G` clears the `galilee`–`phoenicia` border cleanly in `print-bw`.
- **`samaria`:** Shifted to the wide east-central heart of Samaria (`dx: 38, dy: 64`, centered at `x = 531, y = 690.6`), 100% inside Samaria and clear of both `Mount Gerizim` (above) and `Antipatris` (west).
- **`lake_hula`:** Moved east of Lake Hula (`anchor: "left", dx: 10, dy: 4`) into open Gaulanitis space so `via_maris_galilee` no longer slices through the text.
- **`river_jabbok`:** Shifted slightly west (`dx: -26, dy: -8, rotation: -8`) into Perea, cleanly clear of the `perea`–`decapolis` border.
- **`mount_tabor` & `nain`:** Fixed the inverted association! `nain` moves left/west of its dot (`anchor: "right", dx: -8, dy: 4`) and `mount_tabor` moves right beside/below-right of its triangle (`anchor: "left", dx: 10, dy: 12, twoLine: true`), so each label sits unambiguously next to its own symbol.
- **`mount_carmel`:** Moved directly left of its triangle (`anchor: "right", dx: -9, dy: 6, twoLine: true`), restoring immediate symbol association and lifting it completely off the `phoenicia`–`judea` border in `print-bw`.
- **`cana_kafr_kanna`:** `dx: 7, dy: 7` (paired with WP-1's road adjustments) clears the roads while maintaining 0 collisions in both default and `"Show all"` variant modes.
- **`scythopolis`:** Nudged `dy: 4` (`anchor: "right", dx: -9, dy: 4`) for cleaner balance relative to the junction and border.
- **`bethany` & `qumran`:** Separated vertically (`bethany`: `dx: 7, dy: 4`; `qumran`: `dx: -7, dy: 18`) so they no longer read like a single stacked two-line label.

### File to Edit
* `maps/nt-palestine.map.json`

### Step 4.1: Replace `labelOverrides` and `furniture` in `maps/nt-palestine.map.json`
Replace the `"labelOverrides"` and `"furniture"` sections of `maps/nt-palestine.map.json` verbatim with:

```json
  "labelOverrides": {
    "jordan_river": { "anchor": "center", "dx": -14, "dy": 4, "rotation": -86 },
    "dead_sea": { "anchor": "center", "dx": 0, "dy": 0, "twoLine": true },
    "sea_of_galilee": { "anchor": "center", "dx": 22, "dy": -6, "twoLine": true },
    "river_yarmuk": { "anchor": "center", "dx": 42, "dy": -16, "rotation": -3 },
    "river_jabbok": { "anchor": "center", "dx": -26, "dy": -8, "rotation": -8 },
    "river_arnon": { "anchor": "center", "dx": 4, "dy": -14 },
    "lake_hula": { "anchor": "left", "dx": 10, "dy": 4 },
    "galilee": { "anchor": "center", "dx": 18, "dy": -20 },
    "phoenicia": { "anchor": "center", "dx": 40, "dy": 24, "rotation": -68 },
    "gaulanitis": { "anchor": "center", "dx": -14, "dy": -24 },
    "samaria": { "anchor": "center", "dx": 38, "dy": 64 },
    "judea": { "anchor": "center", "dx": -80, "dy": 28 },
    "syria": { "anchor": "center", "dx": -46, "dy": -14 },
    "nabatea": { "anchor": "center", "dx": 14, "dy": -60 },
    "tyre": { "anchor": "right", "dx": -8, "dy": 4 },
    "joppa": { "anchor": "right", "dx": -9, "dy": 4 },
    "azotus": { "anchor": "right", "dx": -8, "dy": 4 },
    "caesarea": { "anchor": "right", "dx": -10, "dy": 4 },
    "mount_carmel": { "anchor": "right", "dx": -9, "dy": 6, "twoLine": true },
    "chorazin": { "anchor": "right", "dx": -8, "dy": -10 },
    "capernaum": { "anchor": "right", "dx": -9, "dy": -1 },
    "magdala": { "anchor": "right", "dx": -8, "dy": 0 },
    "tiberias": { "anchor": "right", "dx": -8, "dy": 3 },
    "hippos": { "anchor": "left", "dx": 8, "dy": 6 },
    "cana_kafr_kanna": { "anchor": "left", "dx": 7, "dy": 7, "twoLine": true },
    "cana_khirbet_qana": { "anchor": "right", "dx": -9, "dy": -12, "twoLine": true },
    "sepphoris": { "anchor": "right", "dx": -8, "dy": 3 },
    "nazareth": { "anchor": "right", "dx": -9, "dy": 5 },
    "mount_tabor": { "anchor": "left", "dx": 10, "dy": 12, "twoLine": true },
    "scythopolis": { "anchor": "right", "dx": -9, "dy": 4 },
    "nain": { "anchor": "right", "dx": -8, "dy": 4 },
    "sychar": { "anchor": "left", "dx": 8, "dy": -2 },
    "mount_gerizim": { "anchor": "left", "dx": 10, "dy": 12, "twoLine": true },
    "jericho": { "anchor": "right", "dx": -8, "dy": -6 },
    "bethany_beyond_jordan": { "anchor": "left", "dx": 8, "dy": -16, "twoLine": true },
    "emmaus_nicopolis": { "anchor": "right", "dx": -8, "dy": 4, "twoLine": true },
    "emmaus_qubeibeh": { "anchor": "center", "dx": -12, "dy": -24, "twoLine": true },
    "emmaus_motza": { "anchor": "left", "dx": 8, "dy": -13, "twoLine": true },
    "jerusalem": { "anchor": "right", "dx": -9, "dy": 10 },
    "bethlehem": { "anchor": "right", "dx": -9, "dy": 8 },
    "bethany": { "anchor": "left", "dx": 7, "dy": 4 },
    "qumran": { "anchor": "right", "dx": -7, "dy": 18 }
  },
  "furniture": {
    "title": { "x": 38, "y": 54 },
    "northArrow": { "x": 936, "y": 86 },
    "scaleBar": { "x": 42, "y": 1178, "kmChoices": [10, 20, 25, 50, 100] },
    "legend": { "x": 694, "y": 1002, "width": 270, "height": 214 }
  }
```

### Done Check (WP-4)
Run:
```bash
npm run build:bundles
```
Expected output MUST show:
- `collisions: 0; all-variant collisions: 0; underwater: 0`
- `roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0; regionOutside=0`
- Bundle size `< 60 KB` (`~33–38 KB`).

---

## 5. WP-5: Flutter Package & Documentation Parity

### Files to Edit
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `docs/BUNDLE_FORMAT.md`

### Step 5.1: Mirror Compact Legend Layout in Flutter (`packages/flutter_bible_maps/lib/src/bible_map_painter.dart`)
In `_paintFurniture()` (~lines 1030–1076 of `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`), update the legend height, title `y`, and row pitch to match `scripts/lib/render.ts` identically:

**Target:**
```dart
    final lgHeight = 46.0 + entries.length * 20.0 + 8.0;
    final lgY = lg.bottom - lgHeight;
```
**Replacement:**
```dart
    const lgRowPitch = 18.0;
    final lgHeight = 52.0 + entries.length * lgRowPitch;
    final lgY = lg.bottom - lgHeight;
```

**Target:**
```dart
    final lgTitle = textCache._get('ui:legend_title');
    if (lgTitle != null) {
      _paintCachedLabel(
        canvas,
        lgTitle,
        BibleMapLabelPos(x: titleX, y: lgY + 24, anchor: anchor),
      );
    }

    for (var i = 0; i < entries.length; i++) {
      final (key, drawSymbol) = entries[i];
      final cy = lgY + 46 + i * 20;
```
**Replacement:**
```dart
    final lgTitle = textCache._get('ui:legend_title');
    if (lgTitle != null) {
      _paintCachedLabel(
        canvas,
        lgTitle,
        BibleMapLabelPos(x: titleX, y: lgY + 23, anchor: anchor),
      );
    }

    for (var i = 0; i < entries.length; i++) {
      final (key, drawSymbol) = entries[i];
      final cy = lgY + 42 + i * lgRowPitch;
```

### Step 5.2: Update `docs/BUNDLE_FORMAT.md`
1. Under **Layer Kinds → 2. `polygon`**, update the `innerBorders` note to mention soft dotted boundaries (`"1.5 3"`) in `print-bw` rather than dash-dot.
2. Add a brief subsection under **Theme Styling Extensions** (right before `## Variant Filtering`) documenting the exact **Legend Panel Sizing Contract** shared by SVG and Flutter:
   ```markdown
   ### Legend Panel Sizing Contract

   Both SVG (`scripts/lib/render.ts`) and Flutter (`BibleMapPainter`) anchor the legend panel to `furniture.legend.y + furniture.legend.height` (its bottom edge) using a row pitch of `18` viewport units:
   - `legendHeight = 52 + itemCount * 18` (`196` for 8 items; `214` for 9 items when `theme.regions.stroke != null` adds `legend_region_border`).
   - `legendTop = legendBottom - legendHeight`.
   - Legend title baseline sits at `legendTop + 23`; row `i` symbol center sits at `legendTop + 42 + i * 18` with text baseline at `cy + 4`.
   - `scripts/build-bundles.ts` reserves the worst-case 9-row legend envelope (`214` units tall) during label placement so optional legend rows can never cover map labels.
   ```

### Done Check (WP-5)
If Flutter SDK is installed in the environment, run:
```bash
cd packages/flutter_bible_maps && flutter analyze && flutter test
```
Expected: zero analyzer warnings/errors and all Dart unit tests pass.

---

## 6. WP-6: Unit Tests, Full Export & Mandatory Visual Verification Gate

### Step 6.1: Expand `scripts/lib/render.test.ts`
Add the following test at the end of `scripts/lib/render.test.ts` to lock in the Phase 1.10 fixes and prevent regressions across all 4 languages:

```ts
test("Phase 1.10: print-bw legend clears NABATEA in all languages, uses dotted region borders, and fixes Galilee labels", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  for (const tr of [en, es, he, ar]) {
    const svg = renderSvg(bundle, tr, printBw, {}, en);
    const lgMatch = svg.match(/<g id="legend"><rect x="[^"]+" y="([^"]+)" width="[^"]+" height="([^"]+)"/);
    assert.ok(lgMatch, `${tr._meta.lang}: missing legend rect`);
    const lgY = Number(lgMatch[1]);
    const lgH = Number(lgMatch[2]);
    assert.equal(lgH, 214, `${tr._meta.lang}: 9-row print-bw legend height should be 214`);

    const nabMatch = svg.match(/<text x="[^"]+" y="([^"]+)"[^>]*data-id="nabatea"/);
    assert.ok(nabMatch, `${tr._meta.lang}: missing nabatea label`);
    const nabY = Number(nabMatch[1]);
    assert.ok(
      lgY - nabY >= 10,
      `${tr._meta.lang}: print-bw legend top (${lgY}) must clear nabatea baseline (${nabY}) by >= 10px`,
    );
  }

  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(
    bwEn.includes('data-id="region-inner-borders"') &&
      bwEn.includes('stroke="#7a7a7a"') &&
      bwEn.includes('stroke-dasharray="1.5 3"'),
    "print-bw should render soft dotted interior region borders",
  );
  assert.ok(bwEn.includes('rotate(-68 '), "PHOENICIA should be rotated -68 degrees along the coast");

  const major = bundle.layers.find((l) => l.id === "major_places");
  const minor = bundle.layers.find((l) => l.id === "minor_places");
  const waterLabels = bundle.layers.find((l) => l.id === "water_labels");
  assert.ok(major && major.kind === "point" && minor && minor.kind === "point" && waterLabels && waterLabels.kind === "label");

  const tabor = major.features.find((f) => f.id === "mount_tabor");
  const nain = minor.features.find((f) => f.id === "nain");
  const hula = waterLabels.features.find((f) => f.id === "lake_hula");
  assert.ok(tabor && nain && hula);
  assert.ok(tabor.label.y < nain.label.y, "Mount Tabor label must sit above Nain label, attached to its mountain triangle");
  assert.equal(hula.label.anchor, "left", "Lake Hula label should sit east of Lake Hula, clear of Via Maris");
});
```

### Step 6.2: Full End-to-End Build & Verification Matrix
Run every command below and confirm all exit `0`:
```bash
npm run typecheck
npm run build
npm run export:print
npm run validate
npm test
npm run build:web
```
Confirm:
- `dist/bundles/nt-palestine.bundle.json` `< 60 KB`
- Every `dist/svg/nt-palestine/*.svg` `< 80 KB`
- All 16 PNGs in `dist/png/nt-palestine/` are `2400 × 3000` at 300 DPI and all 16 PDFs in `dist/pdf/nt-palestine/` regenerated cleanly.

### Step 6.3: Mandatory Visual Inspection Gate (Open Full PNGs + Zoomed Crops!)
Before marking Phase 1.10 complete, render zoomed crops (e.g., into a temporary scratch folder outside the repo) and **visually inspect** every item below:

1. **South / Legend (`print-bw.en.png`, `print-bw.he.png`, `print-bw.ar.png`, `print-color.en.png` — crop `(100, 2100, 2380, 2980)`):**
   - `NABATEA` / `נבטיה` / `الأنباط` is **100% visible** with clean breathing room above the 9-row `print-bw` legend and below `Arnon R.`.
   - Legend rows look balanced and uncrowded at `18px` pitch; the 9th `Region boundary` sample in `print-bw` shows a subtle dotted line.
   - Dead Sea Lisan peninsula looks smooth and natural (no sharp hook).
2. **North (`print-bw.en.png`, `print-color.en.png`, `print-color.ar.png`, `print-color.he.png` — crop `(950, 0, 2350, 800)`):**
   - `PHOENICIA` / `فينيقية` / `פניקיה` is rotated cleanly along the coast and stays 100% inside Phoenicia (never crossing into Syria/Gaulanitis).
   - `Mount Hermon` sits cleanly south of the curved `syria`–`gaulanitis` border (no dotted line slicing through the label).
   - `Lake Hula` sits east of Lake Hula in open Gaulanitis space (no road crossing the text), and `via_maris_galilee` stays clearly separated west of `river_jordan_upper`.
   - `GALILEE` sits cleanly inside Galilee without its `G` touching the border.
3. **Galilee (`print-color.en.png`, `print-bw.en.png`, `print-color.ar.png`, `print-color.he.png`, `print-color.es.png` — crop `(950, 750, 1850, 1450)`):**
   - `Mount Tabor` sits directly beside/below-right of its triangle, and `Nain` sits left of its dot — unambiguous symbol association in all 4 languages!
   - `Mount Carmel` sits directly left of its triangle, clear of the `phoenicia`–`judea` border.
   - `Cana (?)` is readable and clear of the road intersection; `Yarmuk R.` has no duplicate parallel region border beside it in `print-bw`.
4. **Central / Samaria & Jerusalem (`print-color.en.png`, `print-bw.en.png`, `print-color.ar.png` — crop `(750, 1450, 1850, 2350)`):**
   - `SAMARIA` sits comfortably inside Samaria, clear of both `Mount Gerizim` and `Antipatris`.
   - `Jabbok R.` sits cleanly inside Perea without the `perea`–`decapolis` border slicing through it.
   - `Bethany` and `Qumran` are visually distinct (no longer stacked like a single two-line label).
5. **Dark Theme (`app-dark.en.png` — Galilee + Legend crop):**
   - Mountain triangles in both map and legend have crisp, readable edges against dark backgrounds.
6. **Clean Git Status:**
   - Ensure no scratch/temporary files were created inside the repository, and `git status` shows only the intended Phase 1.10 edits and regenerated `dist/` artifacts.
