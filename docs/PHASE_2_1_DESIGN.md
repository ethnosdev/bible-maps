# Phase 2.0 + 2.1 Implementation Specification: Multi-Map Engine Generalization & `pauls-journeys`

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-7** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every coordinate array, polygon ring, route polyline, color hex, dash pattern, translation entry, label override, QC check, and verification command is specified verbatim below.  
**Scope boundary:** This specification covers **Phase 2.0 (multi-map engine generalization)** and **Phase 2.1 (`pauls-journeys`)**. Once WP-7 and the Visual Verification Gate pass, commit cleanly and **stop** for user review before starting Phase 2.2 (`exodus`).

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`). Every GeoJSON feature MUST carry an allowlisted `"source"` value (`"natural-earth-10m"`, `"nasadem-30m"`, `"wikidata-cc0"`, `"pd-pre1930"`, `"original-cc0"`).
2. **Zero New Dependencies:** Do not add any new packages to `package.json` or `packages/flutter_bible_maps/pubspec.yaml`.
3. **`nt-palestine` v1 Freeze:** Do NOT modify `maps/nt-palestine.map.json` or regress any `nt-palestine` layout, legend, or test. All Phase 2.0 schema additions MUST be optional with backwards-compatible defaults so `nt-palestine` renders identically.
4. **File Size Budgets:** Every compiled `dist/bundles/<id>.bundle.json` MUST be `< 150 KB` (target `< 100 KB` for `pauls-journeys`), and every `dist/svg/<id>/*.svg` MUST be `< 200 KB`.
5. **Cross-Platform Parity:** Every schema, theme, and rendering addition (`legendItems`, `role`, `routeDashes`, `empireColors`) MUST be mirrored identically in `scripts/lib/render.ts`, `packages/flutter_bible_maps/`, and `docs/BUNDLE_FORMAT.md`.
6. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Expand Physical BBOX Westward for Mediterranean Coverage

### Why This Is Needed
`pauls-journeys` frames `10.6°E–38.2°E, 30.6°N–43.6°N` in a Lambert Conformal Conic projection. Because conic projections curve outward at the top-left corner, the top-left pixel of the viewport reaches `~8.0°E`, which is west of the Phase 0 Natural Earth clip boundary (`10°E`), creating a vertical cut through Corsica/Sardinia/NW Italy. Raw Natural Earth 1:10m GeoJSON files are already cached in `.cache/natural-earth/`, so re-clipping to `[6, 22, 56, 46]` runs offline in ~2 seconds and also ensures full eastern margin for `ot-empires` later.

### Files to Edit
* `scripts/fetch-physical.ts`
* `SOURCES.md`

### Step 1.1: Update `BBOX` in `scripts/fetch-physical.ts`
In `scripts/fetch-physical.ts` (~line 27), change:
```ts
/** Biblical-world bounding box: west, south, east, north. */
const BBOX: [number, number, number, number] = [10, 22, 55, 46];
```
to:
```ts
/** Biblical-world bounding box: west, south, east, north. */
const BBOX: [number, number, number, number] = [6, 22, 56, 46];
```

### Step 1.2: Update BBOX Note in `SOURCES.md`
In `SOURCES.md` (~line 12), change:
```markdown
- **Processing:** Clipped to the Biblical-world bounding box (west 10°E, south 22°N, east 55°E, north 46°N) with `mapshaper`.
```
to:
```markdown
- **Processing:** Clipped to the Biblical-world bounding box (west 6°E, south 22°N, east 56°E, north 46°N) with `mapshaper`.
```

### Done Check (WP-1)
Run:
```bash
npm run fetch:physical && npm run validate
```
Expected: runs offline from `.cache/natural-earth/`, updates `data/physical/*.geojson` and `data/physical/provenance.json`, and prints `Validation passed` with exit code `0`.

---

## 2. WP-2: Multi-Map Engine Generalization — Schemas, Themes, Build Pipeline & Validation

### Files to Edit
* `scripts/lib/schemas.ts`
* `themes/print-bw.json`
* `themes/print-color.json`
* `themes/app-light.json`
* `themes/app-dark.json`
* `scripts/build-bundles.ts`
* `scripts/validate.ts`

### Step 2.1: Extend Schemas (`scripts/lib/schemas.ts`)
Make these exact additions in `scripts/lib/schemas.ts`:

1. **Add `includeIds` to `LayerFilter`:**
   ```ts
   const LayerFilter = z
     .object({
       categories: z.array(z.string()).optional(),
       minImportance: z.number().int().optional(),
       maxImportance: z.number().int().optional(),
       includeIds: z.array(z.string()).optional(),
       excludeIds: z.array(z.string()).optional(),
     })
     .strict();
   ```

2. **Add `LayerRole` and `LegendItem` right above `MapConfig`:**
   ```ts
   export const LayerRole = z.enum(["regions", "empire", "route"]);
   export type LayerRole = z.infer<typeof LayerRole>;

   export const LegendItem = z
     .object({
       key: z.string(),
       symbol: z.enum([
         "city",
         "town",
         "site",
         "mountain",
         "uncertain",
         "river",
         "road",
         "road_uncertain",
         "region_border",
         "route",
         "empire",
       ]),
       group: z.string().optional(),
       direction: z.enum(["forward", "backward", "both"]).optional(),
     })
     .strict();
   export type LegendItem = z.infer<typeof LegendItem>;
   ```

3. **Extend `MapConfig.layers` item schema** (add optional `role`, `smooth`, `snapToPlaces`, `noInnerBorders`):
   ```ts
       layers: z.array(
         z.object({
           id: z.string(),
           type: z.enum(["background", "polygon", "line", "point", "label"]),
           role: LayerRole.optional(),
           source: z.string().nullable().optional(),
           filter: LayerFilter.optional(),
           transform: z.enum(["innerlines"]).optional(),
           clipToLand: z.boolean().optional(),
           smooth: z.boolean().optional(),
           snapToPlaces: z.boolean().optional(),
           noInnerBorders: z.boolean().optional(),
           defaultVisible: z.boolean(),
           future: z.boolean().optional(),
         }),
       ),
   ```

4. **Add optional `qc` and `legendItems` to `MapConfig`:**
   ```ts
       qc: z
         .object({
           requireFullRegionCoverage: z.boolean().default(true),
           checkRegionOverlaps: z.boolean().default(true),
           checkRegionLabelContainment: z.boolean().default(true),
           regionLabelAllowOffshoreIds: z.array(z.string()).default([]),
           checkOffshoreRiverEnds: z.boolean().default(true),
           clipRiversToLand: z.boolean().default(false),
         })
         .strict()
         .optional(),
       legendItems: z.array(LegendItem).optional(),
   ```

5. **Add optional `routeDashes` and `empireColors` to `Theme`:**
   Right after `routeColors: z.record(z.string(), z.string()).optional(),`, add:
   ```ts
       routeDashes: z.record(z.string(), z.string()).optional(),
       empireColors: z
         .record(
           z.string(),
           z.object({
             fill: z.string(),
             stroke: z.string(),
             opacity: z.number().min(0).max(1),
             dash: z.string().optional(),
           }),
         )
         .optional(),
   ```

6. **Extend `Bundle` schema:**
   - Add `legendItems: z.array(LegendItem).optional(),` to the root `Bundle` object (right before `layers:`).
   - Add `role: LayerRole.optional(),` to the `"polygon"` and `"line"` variants of `Bundle.shape.layers`.

### Step 2.2: Add `routeDashes` & `empireColors` to Themes (`themes/*.json`)

1. **`themes/print-bw.json`**: Update `"routeColors"` and add `"routeDashes"` and `"empireColors"` right after `"roads"`:
   ```json
     "routeColors": {
       "journey_1": "#000000",
       "journey_2": "#1a1a1a",
       "journey_3": "#1a1a1a",
       "voyage_rome": "#000000",
       "exodus_south": "#000000",
       "exodus_north": "#1a1a1a",
       "exodus_midian": "#333333"
     },
     "routeDashes": {
       "journey_1": "",
       "journey_2": "8 4",
       "journey_3": "2.5 3",
       "voyage_rome": "8 3 1.5 3",
       "exodus_south": "6 3",
       "exodus_north": "2.5 3",
       "exodus_midian": "8 3 1.5 3"
     },
     "empireColors": {
       "empire_assyria": { "fill": "#dcdcdc", "stroke": "#1a1a1a", "opacity": 0.45, "dash": "" },
       "empire_babylon": { "fill": "#c8c8c8", "stroke": "#222222", "opacity": 0.42, "dash": "7 3.5" },
       "empire_persia": { "fill": "#ececec", "stroke": "#111111", "opacity": 0.35, "dash": "2.5 3" }
     },
   ```

2. **`themes/print-color.json`**: Add `"exodus_midian"` to `"routeColors"` and add `"empireColors"` right after `"routeColors"`:
   ```json
     "routeColors": {
       "journey_1": "#a83318",
       "journey_2": "#1d5c85",
       "journey_3": "#2d6a36",
       "voyage_rome": "#68337a",
       "exodus_south": "#a83318",
       "exodus_north": "#1d5c85",
       "exodus_midian": "#2d6a36"
     },
     "empireColors": {
       "empire_assyria": { "fill": "#d99b7c", "stroke": "#8f3d1e", "opacity": 0.34 },
       "empire_babylon": { "fill": "#8bb5d4", "stroke": "#1d5c85", "opacity": 0.32, "dash": "7 3.5" },
       "empire_persia": { "fill": "#9fc497", "stroke": "#2d6a36", "opacity": 0.28, "dash": "2.5 3" }
     },
   ```

3. **`themes/app-light.json`**: Add `"exodus_midian"` to `"routeColors"` and add `"empireColors"` right after `"routeColors"`:
   ```json
     "routeColors": {
       "journey_1": "#b8472a",
       "journey_2": "#2a6f97",
       "journey_3": "#3d7a47",
       "voyage_rome": "#7a448c",
       "exodus_south": "#b8472a",
       "exodus_north": "#2a6f97",
       "exodus_midian": "#3d7a47"
     },
     "empireColors": {
       "empire_assyria": { "fill": "#dfaa8e", "stroke": "#9c4828", "opacity": 0.34 },
       "empire_babylon": { "fill": "#94bedb", "stroke": "#2a6f97", "opacity": 0.32, "dash": "7 3.5" },
       "empire_persia": { "fill": "#a8cc9f", "stroke": "#3d7a47", "opacity": 0.28, "dash": "2.5 3" }
     },
   ```

4. **`themes/app-dark.json`**: Add `"exodus_midian"` to `"routeColors"` and add `"empireColors"` right after `"routeColors"`:
   ```json
     "routeColors": {
       "journey_1": "#e07a5f",
       "journey_2": "#6db1d8",
       "journey_3": "#7ec487",
       "voyage_rome": "#b98ad1",
       "exodus_south": "#e07a5f",
       "exodus_north": "#6db1d8",
       "exodus_midian": "#7ec487"
     },
     "empireColors": {
       "empire_assyria": { "fill": "#b5644b", "stroke": "#e07a5f", "opacity": 0.30 },
       "empire_babylon": { "fill": "#4b82a8", "stroke": "#6db1d8", "opacity": 0.28, "dash": "7 3.5" },
       "empire_persia": { "fill": "#548a5b", "stroke": "#7ec487", "opacity": 0.25, "dash": "2.5 3" }
     },
   ```

### Step 2.3: Generalize `scripts/build-bundles.ts`
Make these exact 8 upgrades in `scripts/build-bundles.ts` (preserving 100% of `nt-palestine` behavior):

1. **Proportional `clipPad` (~line 301):**
   Replace:
   ```ts
   const clipBox = [vw - CLIP_PAD_DEG, vs - CLIP_PAD_DEG, ve + CLIP_PAD_DEG, vn + CLIP_PAD_DEG];
   ```
   with:
   ```ts
   const clipPad = Math.max(CLIP_PAD_DEG, Math.max(ve - vw, vn - vs) * 0.04);
   const clipBox = [vw - clipPad, vs - clipPad, ve + clipPad, vn + clipPad];
   ```

2. **Dynamic legend height & title width in `fixedBoxes` (~line 371):**
   Replace the `MAX_LEGEND_HEIGHT` + `fixedBoxes` block with:
   ```ts
   const hasRegionsWithBorders = cfg.layers.some(
     (l) => (l.id === "regions" || l.role === "regions") && !l.noInnerBorders,
   );
   const maxLegendRows = cfg.legendItems
     ? cfg.legendItems.length +
       (hasRegionsWithBorders && !cfg.legendItems.some((i) => i.symbol === "region_border") ? 1 : 0)
     : 9;
   const MAX_LEGEND_HEIGHT = 52 + maxLegendRows * 18;
   const legendBottom = fur.legend.y + fur.legend.height;
   const legendTop = Math.min(fur.legend.y, legendBottom - MAX_LEGEND_HEIGHT);
   const titleWidths = [...i18n.values()].map((t) => {
     const s = t.maps[cfg.id]?.title ?? cfg.id;
     return Math.round(Math.max(220, Math.min(W - 150, [...s].length * (t._meta.dir === "rtl" ? 10.5 : 11.6) + 36)));
   });
   const titleBoxW = titleWidths.length ? Math.max(...titleWidths) : 450;
   const fixedBoxes: Box[] = [
     {
       x0: Math.min(fur.title.x - 6, 34),
       y0: Math.min(fur.title.y - 32, 34),
       x1: Math.max(fur.title.x + titleBoxW, 34 + titleBoxW),
       y1: Math.max(fur.title.y + 10, 78),
     },
     { x0: fur.northArrow.x - 30, y0: fur.northArrow.y - 40, x1: fur.northArrow.x + 30, y1: fur.northArrow.y + 40 },
     { x0: fur.scaleBar.x - 8, y0: fur.scaleBar.y - 26, x1: fur.scaleBar.x + 260, y1: fur.scaleBar.y + 36 },
     { x0: fur.legend.x, y0: legendTop, x1: fur.legend.x + fur.legend.width, y1: legendBottom },
   ];
   ```
   *(Note: for `nt-palestine`, `maxLegendRows` is `9` and `titleBoxW` is `477`, matching the exact Phase 1.10 envelope!)*

3. **Collect route segments (`routeSegs`) as soft obstacles (without polluting `roadWaterHits`):**
   Right after the `roadSegs` loop (~line 446), add:
   ```ts
   const routeSegs: Seg[] = [];
   for (const routeLayer of cfg.layers.filter((l) => l.type === "line" && (l.role === "route" || l.id === "routes") && l.source)) {
     for (const f of (await loadSource(routeLayer.source!)).features) {
       const pushRoute = (rawLine: Pos[]) => {
         const { pts, pinned } = routeLayer.snapToPlaces
           ? snapLineToPlaces(rawLine, placeSnapCoords)
           : { pts: rawLine, pinned: new Set<number>() };
         const line = routeLayer.smooth ? smoothLine(pts.map(project), pinned) : pts.map(project);
         for (let i = 1; i < line.length; i++) {
           routeSegs.push([line[i - 1]![0], line[i - 1]![1], line[i]![0], line[i]![1]]);
         }
       };
       if (f.geometry.type === "LineString") pushRoute(f.geometry.coordinates as Pos[]);
       else if (f.geometry.type === "MultiLineString") (f.geometry.coordinates as Pos[][]).forEach(pushRoute);
     }
   }
   ```
   Add `const routeHits = (box: Box): number => countSegHits(routeSegs, box);` right after `roadHits`, and add `+ routeHits(box) * 120` in the point auto-placer score (~line 631) and `+ routeHits(box) * (isRegion ? 120 : 50)` in the fixed-label auto-placer score (~line 530).

4. **Generalize `filterByExcludeIds` to support both `includeIds` and `excludeIds`:**
   Replace `filterByExcludeIds` (~line 465) with:
   ```ts
   const filterByIds = (fc: Fc, filter?: { includeIds?: string[]; excludeIds?: string[] }): Fc => {
     let features = fc.features;
     if (filter?.includeIds?.length) {
       const keep = new Set(filter.includeIds);
       features = features.filter((f) => keep.has(String(f.properties?.id ?? "")));
     }
     if (filter?.excludeIds?.length) {
       const drop = new Set(filter.excludeIds);
       features = features.filter((f) => !drop.has(String(f.properties?.id ?? "")));
     }
     return { ...fc, features };
   };
   ```
   Update all call sites of `filterByExcludeIds(fc, layer.filter?.excludeIds)` to `filterByIds(fc, layer.filter)`.

5. **Support `qc.clipRiversToLand` when loading `rivers` (~line 475):**
   Right after `riversFc = filterByIds(...)`, add:
   ```ts
   if (cfg.qc?.clipRiversToLand && landFc.features.length > 0 && riversFc.features.length > 0) {
     riversFc = await clipToLand(riversFc, landFc);
   }
   ```
   *(Make `let riversFc = ...` mutable so this assignment typechecks.)*

6. **Support `layer.role`, `layer.smooth`, `layer.snapToPlaces`, and `layer.noInnerBorders` during layer assembly (~lines 774–823):**
   - For `innerBorders`:
     ```ts
     const isRegionsLayer = layer.id === "regions" || layer.role === "regions";
     if (isRegionsLayer && !layer.noInnerBorders && fc.features.length > 1) {
     ```
   - For line smoothing & snapping:
     ```ts
     const shouldSmooth = layer.id === "roads" || layer.smooth === true;
     const shouldSnap = layer.id === "roads" || layer.snapToPlaces === true;
     if (shouldSmooth && f.geometry.type === "LineString") {
       const { pts, pinned } = shouldSnap
         ? snapLineToPlaces(f.geometry.coordinates as Pos[], placeSnapCoords)
         : { pts: f.geometry.coordinates as Pos[], pinned: new Set<number>() };
       d = ringPath(smoothLine(pts.map(project), pinned), false);
     } else if (shouldSmooth && f.geometry.type === "MultiLineString") {
       d = (f.geometry.coordinates as Pos[][])
         .map((seg) => {
           const { pts, pinned } = shouldSnap
             ? snapLineToPlaces(seg, placeSnapCoords)
             : { pts: seg, pinned: new Set<number>() };
           return ringPath(smoothLine(pts.map(project), pinned), false);
         })
         .join("");
     } else if (layer.id === "rivers" && f.geometry.type === "LineString") {
     ```
   - On `layerObj`:
     ```ts
     const layerObj: any = { id: layer.id, kind: layer.type, defaultVisible: layer.defaultVisible, features };
     if (layer.role) layerObj.role = layer.role;
     if (innerBorders) layerObj.innerBorders = innerBorders;
     bundleLayers.push(layerObj);
     ```

7. **Honor `cfg.qc` flags & boundary-safe shore check in QC Gates #2–#4 (~lines 880–970):**
   - Set `const qc = cfg.qc ?? { requireFullRegionCoverage: true, checkRegionOverlaps: true, checkRegionLabelContainment: true, regionLabelAllowOffshoreIds: [], checkOffshoreRiverEnds: true, clipRiversToLand: false };`
   - In **QC Gate #2 (offshore river-endpoint check)**: wrap in `if (qc.checkOffshoreRiverEnds && clippedRivers)` and use a 1px shore-boundary check so endpoints clipped cleanly to the coastline polygon edge don't false-positive on ray-casting edge parity:
     ```ts
     const onOrAtShore = (x: number, y: number): boolean =>
       landMask.contains(x, y) ||
       landMask.contains(x + 1, y) ||
       landMask.contains(x - 1, y) ||
       landMask.contains(x, y + 1) ||
       landMask.contains(x, y - 1);
     ```
     Check `!onOrAtShore(x, y)` instead of `!landMask.contains(x, y)`.
   - In **QC Gate #3 (region gap/overlap check)**:
     ```ts
     if (count === 0 && qc.requireFullRegionCoverage) regionGaps++;
     else if (count > 1 && qc.checkRegionOverlaps) regionOverlaps++;
     ```
   - In **QC Gate #4 (region-label containment check)**:
     Wrap in `if (qc.checkRegionLabelContainment && clippedRegions && clippedRegions.features.length > 0)` and skip any ID in `const allowOffshore = new Set(qc.regionLabelAllowOffshoreIds);` (`if (allowOffshore.has(id)) continue;`).

8. **Extend mile scale bar choices & emit optional `legendItems` in `Bundle` (~lines 988 & 1037):**
   - Replace:
     ```ts
     const mi = pick([5, 10, 20, 30, 50, 100], 1609.344);
     ```
     with:
     ```ts
     const mi = pick([5, 10, 20, 30, 50, 100, 200, 250, 300, 500, 1000], 1609.344);
     ```
   - In `Bundle.parse({...})`: include `...(cfg.legendItems ? { legendItems: cfg.legendItems } : {}),` right before `layers: bundleLayers`.

### Step 2.4: Extend `scripts/validate.ts`
Inside `checkMapRefsAndI18n()` in `scripts/validate.ts` (inside `if (en) { ... }` around line 237), add checks for UI layer labels and legend item keys so missing translations are caught automatically:
```ts
      for (const layer of cfg.layers) {
        if (layer.id === "water_bg" || layer.future) continue;
        const key = `layer_${layer.id}`;
        if (!(key in en.ui)) fail(`i18n/en.json: missing ui.${key} used by ${cfg.id}`);
      }
      for (const item of cfg.legendItems ?? []) {
        if (!(item.key in en.ui)) fail(`i18n/en.json: missing ui.${item.key} used by ${cfg.id} legendItems`);
      }
```

### Done Check (WP-2)
Run:
```bash
npm run typecheck && npm run build && npm run validate && npm test
```
Expected: `nt-palestine` compiles with `collisions: 0; all-variant collisions: 0; underwater: 0; roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0; regionOutside=0`, `Validation passed`, and all 16 existing tests pass.

---

## 3. WP-3: Multi-Map Renderer, Web Demo, Flutter Parity & Docs

### Files to Edit
* `scripts/lib/render.ts`
* `web-demo/src/main.ts`
* `packages/flutter_bible_maps/lib/src/models.dart`
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `packages/flutter_bible_maps/example/lib/main.dart`
* `packages/flutter_bible_maps/test/models_test.dart`
* `docs/BUNDLE_FORMAT.md`

### Step 3.1: Upgrade `scripts/lib/render.ts`
Make these exact 4 updates in `scripts/lib/render.ts`:

1. **Empire & region polygon rendering (~line 253):**
   Inside `else if (layer.kind === "polygon")`:
   - Change `else if (layer.id === "regions")` to `else if (layer.id === "regions" || layer.role === "regions")`.
   - Add an `else if (layer.role === "empire")` branch right after it:
     ```ts
        } else if (layer.role === "empire") {
          const emp = theme.empireColors?.[layer.id];
          const fill = emp?.fill ?? theme.regions.fills[(f.fillIndex ?? 0) % theme.regions.fills.length];
          const op = emp?.opacity ?? theme.regions.opacity;
          const stroke = emp?.stroke ?? theme.regions.stroke ?? "#555";
          const dash = emp?.dash ? ` stroke-dasharray="${emp.dash}"` : "";
          rows.push(
            `<path data-id="${esc(f.id)}" d="${f.d}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"${dash}/>`,
          );
        }
     ```
   - Change `if (layer.id === "regions" && theme.regions.stroke && layer.innerBorders)` to `if ((layer.id === "regions" || layer.role === "regions") && theme.regions.stroke && layer.innerBorders)`.

2. **Generalized route line rendering with `routeDashes` (~line 312):**
   Replace the `else if (layer.id === "roads" || layer.id === "routes" || (f.group && theme.routeColors?.[f.group]))` branch with:
   ```ts
          } else if (
            layer.id === "roads" ||
            layer.id === "routes" ||
            layer.role === "route" ||
            (f.group && theme.routeColors?.[f.group])
          ) {
            const ro = theme.roads;
            const isRoute =
              layer.id === "routes" ||
              layer.role === "route" ||
              Boolean(f.group && theme.routeColors?.[f.group]);
            const routeKey = f.group ?? layer.id;
            const stroke = isRoute ? (theme.routeColors?.[routeKey] ?? ro.stroke) : ro.stroke;
            const sw = isRoute ? Math.max(ro.strokeWidth, 2) : ro.strokeWidth;
            let dash: string | null;
            if (isUncertain(f.confidence) || f.confidence === "disputed") {
              dash = ro.uncertainDash;
            } else if (isRoute && theme.routeDashes && routeKey in theme.routeDashes) {
              dash = theme.routeDashes[routeKey] || null;
            } else {
              dash = ro.dash;
            }
            rows.push(
              `<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`,
            );
            if (f.direction) rows.push(...routeArrows(f.d, f.direction, stroke, sw));
          }
   ```

3. **Dynamic `legendItems` rendering in `innerFurniture()` (~line 466):**
   Replace the hardcoded `const items = [...]` + `if (theme.regions.stroke)` block with:
   ```ts
    const lg = f.legend;
    const roadDash = theme.roads.dash ? ` stroke-dasharray="${theme.roads.dash}"` : "";
    const drawLegendSym = (
      symbol: string,
      group?: string,
      direction?: "forward" | "backward" | "both",
    ): ((cx: number, cy: number) => string) => {
      switch (symbol) {
        case "city":
          return (cx, cy) =>
            `<circle cx="${cx}" cy="${cy}" r="${ty.marker["1"]}" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>`;
        case "town":
          return (cx, cy) =>
            `<circle cx="${cx}" cy="${cy}" r="${ty.marker["3"]}" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>`;
        case "site":
          return (cx, cy) => {
            const h = ty.marker["3"] * 1.15;
            return `<path d="M${r1(cx)},${r1(cy - h)} L${r1(cx + h)},${r1(cy)} L${r1(cx)},${r1(cy + h)} L${r1(cx - h)},${r1(cy)} Z" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>`;
          };
        case "mountain":
          return (cx, cy) =>
            `<path d="M${cx},${cy - 7} L${cx + 7},${cy + 4} L${cx - 7},${cy + 4} Z" fill="${theme.mountain.fill}" stroke="${theme.mountain.stroke}" stroke-width="1.2" stroke-linejoin="round"/>`;
        case "uncertain":
          return (cx, cy) =>
            `<circle cx="${cx}" cy="${cy}" r="${ty.marker["2"]}" fill="${theme.marker.hollowFill}" stroke="${theme.marker.hollowStroke}" stroke-width="1.8"/>`;
        case "river":
          return (cx, cy) =>
            `<path d="M${cx - 14},${cy} Q${cx - 5},${cy - 3} ${cx},${cy} T${cx + 14},${cy}" fill="none" stroke="${theme.rivers.stroke}" stroke-width="${theme.rivers.strokeWidth}" stroke-linecap="round"/>`;
        case "road":
          return (cx, cy) =>
            theme.roads.casing && theme.roads.casingWidth
              ? `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" stroke="${theme.roads.casing}" stroke-width="${theme.roads.casingWidth}" stroke-linecap="round"/>` +
                `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" stroke="${theme.roads.stroke}" stroke-width="${theme.roads.strokeWidth}" stroke-linecap="round"${roadDash}/>`
              : `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" stroke="${theme.roads.stroke}" stroke-width="${theme.roads.strokeWidth}" stroke-linecap="round"${roadDash}/>`;
        case "road_uncertain":
          return (cx, cy) =>
            `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" stroke="${theme.roads.casing ?? theme.roads.stroke}" stroke-width="${theme.roads.casing ? Math.max(1.1, theme.roads.strokeWidth + 0.3) : theme.roads.strokeWidth}" stroke-linecap="round" stroke-dasharray="${theme.roads.uncertainDash}"/>`;
        case "region_border":
          return (cx, cy) =>
            `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" fill="none" stroke="${theme.regions.stroke ?? "#7a7a7a"}" stroke-width="${theme.regions.strokeWidth || 0.7}"${theme.regions.strokeDash ? ` stroke-dasharray="${theme.regions.strokeDash}"` : ""} stroke-linecap="round"/>`;
        case "route": {
          const key = group ?? "";
          const stroke = theme.routeColors?.[key] ?? theme.roads.stroke;
          const sw = Math.max(theme.roads.strokeWidth, 2);
          const dashVal = theme.routeDashes && key in theme.routeDashes ? theme.routeDashes[key] : "";
          const dashAttr = dashVal ? ` stroke-dasharray="${dashVal}"` : "";
          return (cx, cy) => {
            const line = `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dashAttr}/>`;
            if (!direction) return line;
            const arrow =
              direction === "backward"
                ? `<path d="M${cx + 2},${cy - 3} L${cx - 3},${cy} L${cx + 2},${cy + 3}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`
                : `<path d="M${cx - 2},${cy - 3} L${cx + 3},${cy} L${cx - 2},${cy + 3}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
            return line + arrow;
          };
        }
        case "empire": {
          const emp = theme.empireColors?.[group ?? ""];
          const fill = emp?.fill ?? theme.regions.fills[0];
          const op = emp?.opacity ?? theme.regions.opacity;
          const stroke = emp?.stroke ?? theme.regions.stroke ?? "#555";
          const dashAttr = emp?.dash ? ` stroke-dasharray="${emp.dash}"` : "";
          return (cx, cy) =>
            `<rect x="${cx - 12}" y="${cy - 5}" width="24" height="10" rx="1.5" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="1.3"${dashAttr}/>`;
        }
        default:
          return (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="3" fill="${theme.marker.fill}"/>`;
      }
    };
    const defaultLegendDefs: { key: string; symbol: string; group?: string; direction?: "forward" | "backward" | "both" }[] = [
      { key: "legend_city", symbol: "city" },
      { key: "legend_town", symbol: "town" },
      { key: "legend_site", symbol: "site" },
      { key: "legend_mountain", symbol: "mountain" },
      { key: "legend_uncertain", symbol: "uncertain" },
      { key: "legend_river", symbol: "river" },
      { key: "legend_road", symbol: "road" },
      { key: "legend_road_uncertain", symbol: "road_uncertain" },
    ];
    const legendDefs = bundle.legendItems?.length ? [...bundle.legendItems] : defaultLegendDefs;
    const hasInnerBorders = bundle.layers.some((l) => l.kind === "polygon" && Boolean(l.innerBorders));
    if (
      theme.regions.stroke &&
      hasInnerBorders &&
      !legendDefs.some((d) => d.symbol === "region_border")
    ) {
      legendDefs.push({ key: "legend_region_border", symbol: "region_border" });
    }
    const items = legendDefs.map((d) => ({
      key: d.key,
      sym: drawLegendSym(d.symbol, d.group, d.direction),
    }));
   ```

### Step 3.2: Hide Empty Variant List in `web-demo/src/main.ts`
In `web-demo/src/main.ts` inside `rebuildVariantControls(bundle)` (~line 185):
Right after `variantList.innerHTML = "";`, add:
```ts
  const entries = Object.entries(bundle.variants);
  variantList.hidden = entries.length === 0;
  for (const [group, cfg] of entries) {
```
(replacing `for (const [group, cfg] of Object.entries(bundle.variants)) {`).

### Step 3.3: Mirror All Phase 2.0 Additions in Flutter (`packages/flutter_bible_maps/`)

1. **`packages/flutter_bible_maps/lib/src/models.dart`**:
   - Add `BibleMapLegendItem` class:
     ```dart
     class BibleMapLegendItem {
       const BibleMapLegendItem({
         required this.key,
         required this.symbol,
         this.group,
         this.direction,
       });

       final String key;
       final String symbol;
       final String? group;
       final String? direction;

       factory BibleMapLegendItem.fromJson(Map<String, dynamic> json) {
         return BibleMapLegendItem(
           key: json['key'] as String,
           symbol: json['symbol'] as String,
           group: json['group'] as String?,
           direction: json['direction'] as String?,
         );
       }
     }
     ```
   - Add `BibleMapEmpireStyle` class:
     ```dart
     class BibleMapEmpireStyle {
       const BibleMapEmpireStyle({
         required this.fill,
         required this.stroke,
         required this.opacity,
         this.dash = const [],
       });

       final Color fill;
       final Color stroke;
       final double opacity;
       final List<double> dash;

       factory BibleMapEmpireStyle.fromJson(Map<String, dynamic> json) {
         return BibleMapEmpireStyle(
           fill: _parseHexColor(json['fill'] as String),
           stroke: _parseHexColor(json['stroke'] as String),
           opacity: (json['opacity'] as num).toDouble(),
           dash: _parseDash(json['dash'] as String?),
         );
       }
     }
     ```
   - On `BibleMapLayer`: add `final String? role;` (optional constructor param `this.role`, parsed from `role: json['role'] as String?`).
   - On `BibleMapBundle`: add `final List<BibleMapLegendItem> legendItems;` (optional constructor param `this.legendItems = const []`, parsed from `((json['legendItems'] as List<dynamic>?) ?? const []).map((e) => BibleMapLegendItem.fromJson(e as Map<String, dynamic>)).toList(growable: false)`).
   - On `BibleMapTheme`: add:
     - `final Map<String, List<double>> routeDashes;` (default `const {}`, parsed from `((json['routeDashes'] as Map<String, dynamic>?) ?? const {}).map((k, v) => MapEntry(k, _parseDash(v as String?)))`)
     - `final Map<String, BibleMapEmpireStyle> empireColors;` (default `const {}`, parsed from `((json['empireColors'] as Map<String, dynamic>?) ?? const {}).map((k, v) => MapEntry(k, BibleMapEmpireStyle.fromJson(v as Map<String, dynamic>)))`)

2. **`packages/flutter_bible_maps/lib/src/bible_map_painter.dart`**:
   - Add helper `_effectiveLegendItems(BibleMapBundle bundle, BibleMapTheme theme)` returning `List<BibleMapLegendItem>`:
     - Uses `bundle.legendItems` if non-empty, else the exact 8 default `BibleMapLegendItem` items (`legend_city`..`legend_road_uncertain`).
     - Appends `const BibleMapLegendItem(key: 'legend_region_border', symbol: 'region_border')` when `theme.regionStroke != null && bundle.layers.any((l) => l.kind == BibleMapLayerKind.polygon && l.innerBorders != null) && !items.any((i) => i.symbol == 'region_border')`.
   - In `BibleMapTextCache.build`: lay out `'ui:${item.key}'` for every `item` in `_effectiveLegendItems(bundle, theme)` instead of the hardcoded 9 keys.
   - In `_paintPolygons`:
     - Handle `layer.id == 'regions' || layer.role == 'regions'`.
     - Add `else if (layer.role == 'empire')` using `theme.empireColors[layer.id]` (fill + opacity + dashed/solid stroke `strokeWidth = 1.5`).
     - Update the `innerBorders` check to `(layer.id == 'regions' || layer.role == 'regions') && theme.regionStroke != null`.
   - In `_paintLines`:
     - Treat `layer.role == 'route' || layer.id == 'routes' || (f.group != null && theme.routeColors.containsKey(f.group))` as a route.
     - Use `final routeKey = f.group ?? layer.id;`
     - Color: `theme.routeColors[routeKey] ?? theme.roadStroke`.
     - Width: `math.max(theme.roadStrokeWidth, 2.0)`.
     - Dash: `f.confidence.isUncertain ? theme.roadUncertainDash : (theme.routeDashes.containsKey(routeKey) ? theme.routeDashes[routeKey]! : theme.roadDash)`.
   - In `_paintFurniture`: build legend entries dynamically from `_effectiveLegendItems(bundle, theme)` mirroring `render.ts` symbol drawers identically (including `'route'` with `routeColors`/`routeDashes` + optional mini-chevron, and `'empire'` `24×10` rounded rect). Keep the exact sizing formula (`lgRowPitch = 18.0`, `lgHeight = 52.0 + entries.length * lgRowPitch`, `lgY = lg.bottom - lgHeight`, title `lgY + 23`, row `lgY + 42 + i * lgRowPitch`).

3. **`packages/flutter_bible_maps/example/lib/main.dart`** (~line 172):
   Change:
   ```dart
   items: _mapIds
       .map((id) => DropdownMenuItem(value: id, child: Text(id)))
       .toList(),
   ```
   to:
   ```dart
   items: _mapIds
       .map((id) => DropdownMenuItem(value: id, child: Text(tr.mapTitle(id))))
       .toList(),
   ```

4. **`packages/flutter_bible_maps/test/models_test.dart`**:
   Add unit tests verifying parsing of `legendItems`, `layer.role`, `theme.routeDashes`, and `theme.empireColors`.

### Step 3.4: Document New Bundle & Theme Fields in `docs/BUNDLE_FORMAT.md`
Update `docs/BUNDLE_FORMAT.md` to document:
- Optional root field `legendItems` (`{ key, symbol, group?, direction? }[]`) and its fallback behavior when omitted.
- Optional `role` (`"regions" | "empire" | "route"`) on `polygon` and `line` layers.
- Optional `routeDashes` and `empireColors` on `Theme`.
- Update the **Legend Panel Sizing Contract** note to say `legendHeight = 52 + itemCount * 18` works dynamically for any map's `legendItems` count.

### Done Check (WP-3)
Run:
```bash
npm run typecheck && npm run build && npm run validate && npm test && npm run build:web
```
If Flutter SDK is available, also run:
```bash
cd packages/flutter_bible_maps && flutter analyze && flutter test
```
Expected: all checks pass with exit code `0`.

---

## 4. WP-4: Canonical `pauls-journeys` Data (`data/places.geojson` & `data/eras/pauls-journeys/*.geojson`)

### Step 4.1: Reuse 8 Existing Places in `data/places.geojson`
Add `"pauls-journeys"` to the `"eras"` array of ONLY these 8 existing features in `data/places.geojson` (do NOT change their coordinates or other properties):
1. `jerusalem`
2. `caesarea`
3. `damascus`
4. `tyre`
5. `sidon`
6. `mediterranean_sea`
7. `judea`
8. `syria`

### Step 4.2: Append 53 New Features to `data/places.geojson`
Append these exact 53 features (35 settlements + 4 seas + 14 Roman provinces) to the `"features"` array of `data/places.geojson`. Every settlement coordinate has been mathematically verified to sit cleanly on land against `land-10m.geojson` at 20% simplification (`underwater = 0`):

```json
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [12.4964, 41.9028] },
      "properties": { "id": "rome", "wikidata_qid": "Q220", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Capital of the Roman Empire; destination of Paul (Acts 28:14)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [14.15, 40.86] },
      "properties": { "id": "puteoli", "wikidata_qid": "Q72426", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Italian port where Paul landed en route to Rome (Acts 28:13)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [15.6473, 38.1113] },
      "properties": { "id": "rhegium", "wikidata_qid": "Q8471", "category": "town", "importance": 3, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Port on the Strait of Messina (Acts 28:13)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [15.2866, 37.0755] },
      "properties": { "id": "syracuse", "wikidata_qid": "Q13670", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Sicilian port where Paul stayed three days (Acts 28:12)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [14.43, 35.91] },
      "properties": { "id": "malta", "wikidata_qid": "Q233", "category": "site", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Island of Paul's shipwreck (Acts 28:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [20.7336, 39.0094] },
      "properties": { "id": "nicopolis", "wikidata_qid": "Q956058", "category": "town", "importance": 3, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "City in Epirus where Paul planned to winter (Titus 3:12)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [24.2842, 41.0131] },
      "properties": { "id": "philippi", "wikidata_qid": "Q276511", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Roman colony in Macedonia; first European church (Acts 16:12)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [22.9444, 40.6401] },
      "properties": { "id": "thessalonica", "wikidata_qid": "Q17151", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Capital of Macedonia; visited on 2nd and 3rd journeys (Acts 17:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [22.2024, 40.5244] },
      "properties": { "id": "berea", "wikidata_qid": "Q204964", "category": "town", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Macedonian town visited by Paul and Silas (Acts 17:10)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [23.7275, 37.9838] },
      "properties": { "id": "athens", "wikidata_qid": "Q1524", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Site of Paul's Areopagus speech (Acts 17:15–34)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [22.8806, 37.9061] },
      "properties": { "id": "corinth", "wikidata_qid": "Q181506", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Capital of Achaia; major Pauline ministry center (Acts 18:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [24.805, 34.97] },
      "properties": { "id": "fair_havens", "wikidata_qid": "Q1722274", "category": "site", "importance": 3, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Harbor on southern Crete (Acts 27:8)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [25.57, 40.46] },
      "properties": { "id": "samothrace", "wikidata_qid": "Q207980", "category": "site", "importance": 3, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Aegean island stop on the crossing to Macedonia (Acts 16:11)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [26.1614, 39.7544] },
      "properties": { "id": "troas", "wikidata_qid": "Q574212", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Alexandria Troas; port of Paul's Macedonian vision (Acts 16:8; 20:6)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [26.5547, 39.11] },
      "properties": { "id": "mitylene", "wikidata_qid": "Q189059", "category": "town", "importance": 3, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Port on Lesbos visited on Paul's 3rd journey (Acts 20:14)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [27.1842, 39.1325] },
      "properties": { "id": "pergamum", "wikidata_qid": "Q18986", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Major Asian city; one of the seven churches (Rev 2:12)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [27.1428, 38.4192] },
      "properties": { "id": "smyrna", "wikidata_qid": "Q35997", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Major Asian port; one of the seven churches (Rev 2:8)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [28.0403, 38.4883] },
      "properties": { "id": "sardis", "wikidata_qid": "Q241122", "category": "city", "importance": 3, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Lydian city; one of the seven churches (Rev 3:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [27.3414, 37.9394] },
      "properties": { "id": "ephesus", "wikidata_qid": "Q47611", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Capital of Roman Asia; Paul's base on the 3rd journey (Acts 19)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [27.2783, 37.5308] },
      "properties": { "id": "miletus", "wikidata_qid": "Q169460", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Port where Paul addressed the Ephesian elders (Acts 20:17)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [29.2625, 37.7864] },
      "properties": { "id": "colossae", "wikidata_qid": "Q911675", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Lycus Valley city addressed in Colossians (Col 1:2)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [28.14, 36.36] },
      "properties": { "id": "rhodes", "wikidata_qid": "Q43048", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Island stop on Paul's return to Jerusalem (Acts 21:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [29.3142, 36.2606] },
      "properties": { "id": "patara", "wikidata_qid": "Q912334", "category": "town", "importance": 3, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Lycian port where Paul boarded a ship to Phoenicia (Acts 21:1–2)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [29.9853, 36.2592] },
      "properties": { "id": "myra", "wikidata_qid": "Q646421", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Lycian port where Paul boarded an Alexandrian grain ship (Acts 27:5–6)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [30.8533, 36.9608] },
      "properties": { "id": "perga", "wikidata_qid": "Q844577", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Pamphylian city visited on the 1st journey (Acts 13:13; 14:25)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [31.1894, 38.3036] },
      "properties": { "id": "pisidian_antioch", "wikidata_qid": "Q577500", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Antioch of Pisidia; major stop in Galatia (Acts 13:14)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.4846, 37.8714] },
      "properties": { "id": "iconium", "wikidata_qid": "Q79857", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Galatian city visited on all three missionary journeys (Acts 14:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.4533, 37.5758] },
      "properties": { "id": "lystra", "wikidata_qid": "Q1001431", "category": "town", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Lycaonian town; home of Timothy (Acts 14:6; 16:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.4283, 37.3506] },
      "properties": { "id": "derbe", "wikidata_qid": "Q1199974", "category": "town", "importance": 2, "eras": ["pauls-journeys"], "confidence": "moderate", "source": "wikidata-cc0", "notes": "Kerti Höyük; majority scholarly identification for NT Derbe (Acts 14:6)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.8597, 39.9334] },
      "properties": { "id": "ancyra", "wikidata_qid": "Q3640", "category": "city", "importance": 3, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Capital of the Roman province of Galatia." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.8956, 36.9165] },
      "properties": { "id": "tarsus", "wikidata_qid": "Q192964", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Capital of Cilicia and birthplace of Paul (Acts 21:39)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.1604, 36.2021] },
      "properties": { "id": "syrian_antioch", "wikidata_qid": "Q200441", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Antioch on the Orontes; sending church for Paul's journeys (Acts 11:26; 13:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.86, 35.1844] },
      "properties": { "id": "salamis", "wikidata_qid": "Q625221", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Eastern port of Cyprus (Acts 13:5)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.4218, 34.7754] },
      "properties": { "id": "paphos", "wikidata_qid": "Q180918", "category": "city", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Roman capital of Cyprus (Acts 13:6)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [29.9187, 31.2001] },
      "properties": { "id": "alexandria", "wikidata_qid": "Q87", "category": "city", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "wikidata-cc0", "notes": "Major Mediterranean port and home of Apollos (Acts 18:24)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [25.1, 38.8] },
      "properties": { "id": "aegean_sea", "wikidata_qid": "Q34575", "category": "water_label", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [16.8, 41.5] },
      "properties": { "id": "adriatic_sea", "wikidata_qid": "Q13924", "category": "water_label", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [18.6, 37.5] },
      "properties": { "id": "ionian_sea", "wikidata_qid": "Q37495", "category": "water_label", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.4, 42.3] },
      "properties": { "id": "black_sea", "wikidata_qid": "Q166", "category": "water_label", "importance": 2, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [14.2, 41.8] },
      "properties": { "id": "italia", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [18.8, 42.7] },
      "properties": { "id": "illyricum", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [21.8, 41.3] },
      "properties": { "id": "macedonia", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [25.8, 42.1] },
      "properties": { "id": "thracia", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [22.1, 38.6] },
      "properties": { "id": "achaia", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [28.6, 38.85] },
      "properties": { "id": "asia_province", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [31.5, 40.7] },
      "properties": { "id": "bithynia_pontus", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.0, 39.0] },
      "properties": { "id": "galatia", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.2, 38.9] },
      "properties": { "id": "cappadocia", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.85, 36.55] },
      "properties": { "id": "cilicia", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.2, 35.1] },
      "properties": { "id": "cyprus", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [24.9, 35.25] },
      "properties": { "id": "creta", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [29.6, 30.2] },
      "properties": { "id": "aegyptus", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [21.4, 31.8] },
      "properties": { "id": "cyrenaica", "category": "region_label", "importance": 1, "eras": ["pauls-journeys"], "confidence": "high", "source": "original-cc0" }
    }
```

### Step 4.3: Create `data/eras/pauls-journeys/provinces.geojson`
Create `data/eras/pauls-journeys/provinces.geojson` verbatim with these 18 mathematically verified, vertex-sharing Roman province polygons (`regionOverlaps = 0` when clipped to `land-10m.geojson`):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "id": "italia", "fill_index": 0, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[8.0, 45.5], [14.0, 45.5], [14.2, 43.0], [19.0, 40.0], [16.5, 37.8], [15.65, 38.05], [15.55, 38.35], [13.5, 39.8], [10.0, 42.5], [8.0, 44.0], [8.0, 45.5]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "sicilia", "fill_index": 1, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[11.8, 38.5], [15.55, 38.35], [15.65, 38.05], [15.8, 36.4], [11.8, 36.4], [11.8, 38.5]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "illyricum", "fill_index": 2, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[14.0, 45.5], [22.8, 45.5], [22.8, 42.1], [21.6, 41.9], [20.6, 41.5], [19.3, 41.2], [18.5, 40.6], [14.2, 43.0], [14.0, 45.5]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "macedonia", "fill_index": 3, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[19.3, 41.2], [20.6, 41.5], [21.6, 41.9], [22.8, 42.1], [23.6, 41.6], [24.6, 41.2], [25.6, 40.9], [25.6, 40.0], [23.4, 39.4], [22.4, 39.3], [21.2, 39.2], [20.0, 39.2], [19.0, 40.0], [18.5, 40.6], [19.3, 41.2]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "thracia", "fill_index": 4, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[22.8, 45.5], [29.5, 45.5], [29.5, 41.6], [29.05, 41.15], [28.2, 40.9], [27.0, 40.65], [26.2, 40.1], [25.6, 40.0], [25.6, 40.9], [24.6, 41.2], [23.6, 41.6], [22.8, 42.1], [22.8, 45.5]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "achaia", "fill_index": 5, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[20.0, 39.2], [21.2, 39.2], [22.4, 39.3], [23.4, 39.4], [25.2, 39.2], [25.8, 36.2], [21.5, 36.0], [19.5, 38.0], [20.0, 39.2]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "asia_province", "fill_index": 6, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[26.2, 40.1], [27.0, 40.65], [27.8, 40.25], [29.2, 40.0], [30.1, 39.8], [30.3, 39.0], [30.4, 38.2], [30.1, 37.5], [29.3, 37.1], [28.4, 36.8], [28.5, 35.8], [26.0, 36.2], [25.6, 39.5], [26.2, 40.1]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "bithynia_pontus", "fill_index": 7, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[27.0, 40.65], [28.2, 40.9], [29.05, 41.15], [29.5, 41.6], [32.0, 42.3], [37.0, 42.3], [41.5, 41.8], [41.5, 40.4], [36.4, 40.8], [35.0, 40.9], [33.2, 40.8], [31.5, 40.3], [30.1, 39.8], [29.2, 40.0], [27.8, 40.25], [27.0, 40.65]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "galatia", "fill_index": 8, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[30.1, 39.8], [31.5, 40.3], [33.2, 40.8], [35.0, 40.9], [36.4, 40.8], [36.0, 40.1], [35.1, 39.4], [34.5, 38.4], [34.4, 37.3], [33.4, 37.0], [32.3, 37.1], [31.2, 37.4], [30.1, 37.5], [30.4, 38.2], [30.3, 39.0], [30.1, 39.8]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "cappadocia", "fill_index": 9, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.4, 37.3], [34.5, 38.4], [35.1, 39.4], [36.0, 40.1], [36.4, 40.8], [41.5, 40.4], [41.5, 37.3], [38.5, 37.3], [37.4, 37.5], [36.4, 37.8], [35.4, 37.7], [34.4, 37.3]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "lycia_pamphylia", "fill_index": 0, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[28.4, 36.8], [29.3, 37.1], [30.1, 37.5], [31.2, 37.4], [32.3, 37.1], [32.3, 35.8], [28.5, 35.8], [28.4, 36.8]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "cilicia", "fill_index": 1, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[32.3, 37.1], [33.4, 37.0], [34.4, 37.3], [35.4, 37.7], [36.4, 37.8], [36.3, 37.1], [36.0, 36.5], [35.2, 36.0], [32.3, 35.8], [32.3, 37.1]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "cyprus", "fill_index": 2, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[32.0, 35.9], [34.8, 35.9], [34.8, 34.4], [32.0, 34.4], [32.0, 35.9]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "creta", "fill_index": 3, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[23.3, 35.8], [26.5, 35.8], [26.5, 34.7], [23.3, 34.7], [23.3, 35.8]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "syria", "fill_index": 4, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.2, 36.0], [36.0, 36.5], [36.3, 37.1], [36.4, 37.8], [37.4, 37.5], [38.5, 37.3], [41.5, 37.3], [41.5, 32.0], [37.6, 32.6], [36.8, 32.9], [36.0, 33.1], [35.3, 33.1], [34.6, 33.1], [34.6, 35.5], [35.2, 36.0]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "judea", "fill_index": 5, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.6, 33.1], [35.3, 33.1], [36.0, 33.1], [36.8, 32.9], [37.6, 32.6], [41.5, 32.0], [41.5, 28.0], [35.0, 28.0], [35.0, 29.5], [34.6, 30.8], [34.0, 31.3], [34.0, 33.1], [34.6, 33.1]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "aegyptus", "fill_index": 6, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[25.0, 32.0], [34.0, 32.0], [34.0, 31.3], [34.6, 30.8], [35.0, 29.5], [35.0, 28.0], [25.0, 28.0], [25.0, 32.0]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "cyrenaica", "fill_index": 7, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[18.5, 33.5], [25.0, 33.5], [25.0, 32.0], [25.0, 28.0], [18.5, 28.0], [18.5, 33.5]]]
      }
    }
  ]
}
```

### Step 4.4: Create the 4 Separate Journey Route Files under `data/eras/pauls-journeys/`

1. **`data/eras/pauls-journeys/journey-1.geojson`**:
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "paul_1_out", "group": "journey_1", "direction": "forward", "confidence": "high", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
           "coordinates": [
             [36.1604, 36.2021],
             [35.85, 36.08],
             [34.85, 35.62],
             [33.86, 35.1844],
             [33.12, 34.82],
             [32.4218, 34.7754],
             [31.55, 35.75],
             [30.92, 36.58],
             [30.8533, 36.9608],
             [30.92, 37.65],
             [31.1894, 38.3036],
             [31.88, 38.08],
             [32.4846, 37.8714],
             [32.4533, 37.5758],
             [33.4283, 37.3506]
           ]
         }
       },
       {
         "type": "Feature",
         "properties": { "id": "paul_1_return", "group": "journey_1", "direction": "forward", "confidence": "high", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
           "coordinates": [
             [33.4283, 37.3506],
             [32.85, 37.34],
             [32.4533, 37.5758],
             [31.82, 37.92],
             [31.1894, 38.3036],
             [30.72, 37.58],
             [30.8533, 36.9608],
             [30.72, 36.75],
             [31.65, 36.12],
             [33.45, 35.92],
             [35.05, 35.92],
             [36.1604, 36.2021]
           ]
         }
       }
     ]
   }
   ```

2. **`data/eras/pauls-journeys/journey-2.geojson`**:
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "paul_2_out", "group": "journey_2", "direction": "forward", "confidence": "high", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
           "coordinates": [
             [36.1604, 36.2021],
             [36.18, 36.78],
             [35.58, 37.02],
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
             [24.18, 38.92],
             [24.22, 37.82],
             [23.7275, 37.9838],
             [22.8806, 37.9061]
           ]
         }
       },
       {
         "type": "Feature",
         "properties": { "id": "paul_2_return", "group": "journey_2", "direction": "forward", "confidence": "high", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
           "coordinates": [
             [22.8806, 37.9061],
             [23.4, 37.65],
             [25.3, 37.62],
             [27.3414, 37.9394],
             [26.72, 37.1],
             [27.45, 36.05],
             [29.8, 35.15],
             [32.55, 34.15],
             [34.25, 33.35],
             [34.8923, 32.5011],
             [35.2342, 31.7767],
             [35.58, 33.15],
             [36.05, 34.75],
             [36.1604, 36.2021]
           ]
         }
       }
     ]
   }
   ```

3. **`data/eras/pauls-journeys/journey-3.geojson`**:
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "paul_3_out", "group": "journey_3", "direction": "forward", "confidence": "high", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
           "coordinates": [
             [36.1604, 36.2021],
             [36.32, 36.85],
             [35.65, 37.18],
             [34.8956, 36.9165],
             [33.8, 37.68],
             [32.4846, 37.8714],
             [31.1894, 38.3036],
             [29.8, 38.18],
             [28.5, 38.05],
             [27.3414, 37.9394],
             [26.92, 38.72],
             [26.42, 39.38],
             [26.1614, 39.7544],
             [25.75, 40.65],
             [24.2842, 41.0131],
             [23.58, 40.92],
             [22.9444, 40.6401],
             [22.2024, 40.5244],
             [22.28, 39.42],
             [22.58, 38.52],
             [22.8806, 37.9061]
           ]
         }
       },
       {
         "type": "Feature",
         "properties": { "id": "paul_3_return", "group": "journey_3", "direction": "forward", "confidence": "high", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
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
             [26.42, 38.32],
             [26.82, 37.62],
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
         }
       }
     ]
   }
   ```

4. **`data/eras/pauls-journeys/voyage-rome.geojson`**:
   ```json
   {
     "type": "FeatureCollection",
     "features": [
       {
         "type": "Feature",
         "properties": { "id": "paul_voyage_rome", "group": "voyage_rome", "direction": "forward", "confidence": "high", "source": "original-cc0" },
         "geometry": {
           "type": "LineString",
           "coordinates": [
             [34.8923, 32.5011],
             [35.02, 33.12],
             [35.3758, 33.5606],
             [35.1, 34.85],
             [34.95, 35.65],
             [33.9, 36.12],
             [31.7, 36.22],
             [29.9853, 36.2592],
             [28.55, 35.88],
             [26.65, 35.28],
             [26.05, 34.82],
             [24.805, 34.97],
             [23.45, 34.75],
             [21.15, 34.92],
             [18.5, 35.22],
             [16.2, 35.55],
             [14.43, 35.91],
             [15.05, 36.52],
             [15.2866, 37.0755],
             [15.6473, 38.1113],
             [15.18, 39.12],
             [14.45, 40.15],
             [14.15, 40.86],
             [13.45, 41.28],
             [12.95, 41.55],
             [12.4964, 41.9028]
           ]
         }
       }
     ]
   }
   ```

### Done Check (WP-4)
Verify every new/edited GeoJSON file parses cleanly and passes GeoJSON schema validation (before WP-5 adds i18n keys):
```bash
node -e 'for (const f of ["data/places.geojson","data/eras/pauls-journeys/provinces.geojson","data/eras/pauls-journeys/journey-1.geojson","data/eras/pauls-journeys/journey-2.geojson","data/eras/pauls-journeys/journey-3.geojson","data/eras/pauls-journeys/voyage-rome.geojson"]) { const j = JSON.parse(require("fs").readFileSync(f,"utf8")); console.log(f, j.features.length, "features"); }'
```
Expected: prints `data/places.geojson 121 features`, `provinces.geojson 18 features`, `journey-1.geojson 2 features`, `journey-2.geojson 2 features`, `journey-3.geojson 2 features`, `voyage-rome.geojson 1 features`.

---

## 5. WP-5: Decoupled 4-Language Translations (`i18n/{en,es,he,ar}.json`)

Add the exact keys below to each of the 4 translation files. Do NOT modify existing `nt-palestine` entries.

### Step 5.1: `i18n/en.json`
- **`maps`**:
  ```json
  "pauls-journeys": { "title": "Paul's Missionary Journeys" }
  ```
- **`places`** (39 new keys):
  ```json
  "rome": "Rome",
  "puteoli": "Puteoli",
  "rhegium": "Rhegium",
  "syracuse": "Syracuse",
  "malta": "Malta",
  "nicopolis": "Nicopolis",
  "philippi": "Philippi",
  "thessalonica": "Thessalonica",
  "berea": "Berea",
  "athens": "Athens",
  "corinth": "Corinth",
  "fair_havens": "Fair Havens",
  "samothrace": "Samothrace",
  "troas": "Troas",
  "mitylene": "Mitylene",
  "pergamum": "Pergamum",
  "smyrna": "Smyrna",
  "sardis": "Sardis",
  "ephesus": "Ephesus",
  "miletus": "Miletus",
  "colossae": "Colossae",
  "rhodes": "Rhodes",
  "patara": "Patara",
  "myra": "Myra",
  "perga": "Perga",
  "pisidian_antioch": "Antioch (Pisidia)",
  "iconium": "Iconium",
  "lystra": "Lystra",
  "derbe": "Derbe",
  "ancyra": "Ancyra",
  "tarsus": "Tarsus",
  "syrian_antioch": "Antioch (Syria)",
  "salamis": "Salamis",
  "paphos": "Paphos",
  "alexandria": "Alexandria",
  "aegean_sea": "Aegean Sea",
  "adriatic_sea": "Adriatic Sea",
  "ionian_sea": "Ionian Sea",
  "black_sea": "Black Sea"
  ```
- **`regions`** (14 new keys):
  ```json
  "italia": "Italy",
  "illyricum": "Illyricum",
  "macedonia": "Macedonia",
  "thracia": "Thrace",
  "achaia": "Achaia",
  "asia_province": "Asia",
  "bithynia_pontus": "Bithynia",
  "galatia": "Galatia",
  "cappadocia": "Cappadocia",
  "cilicia": "Cilicia",
  "cyprus": "Cyprus",
  "creta": "Crete",
  "aegyptus": "Egypt",
  "cyrenaica": "Cyrenaica"
  ```
- **`ui`** (8 new keys):
  ```json
  "layer_journey_1": "First Missionary Journey",
  "layer_journey_2": "Second Missionary Journey",
  "layer_journey_3": "Third Missionary Journey",
  "layer_voyage_rome": "Voyage to Rome",
  "legend_journey_1": "First Journey (Acts 13–14)",
  "legend_journey_2": "Second Journey (Acts 15–18)",
  "legend_journey_3": "Third Journey (Acts 18–21)",
  "legend_voyage_rome": "Voyage to Rome (Acts 27–28)"
  ```

### Step 5.2: `i18n/es.json`
- **`maps`**:
  ```json
  "pauls-journeys": { "title": "Viajes misioneros de Pablo" }
  ```
- **`places`**:
  ```json
  "rome": "Roma",
  "puteoli": "Puteoli",
  "rhegium": "Regio",
  "syracuse": "Siracusa",
  "malta": "Malta",
  "nicopolis": "Nicópolis",
  "philippi": "Filipos",
  "thessalonica": "Tesalónica",
  "berea": "Berea",
  "athens": "Atenas",
  "corinth": "Corinto",
  "fair_havens": "Buenos Puertos",
  "samothrace": "Samotracia",
  "troas": "Troas",
  "mitylene": "Mitilene",
  "pergamum": "Pérgamo",
  "smyrna": "Esmirna",
  "sardis": "Sardis",
  "ephesus": "Éfeso",
  "miletus": "Mileto",
  "colossae": "Colosas",
  "rhodes": "Rodas",
  "patara": "Pátara",
  "myra": "Mira",
  "perga": "Perge",
  "pisidian_antioch": "Antioquía (Pisidia)",
  "iconium": "Iconio",
  "lystra": "Listra",
  "derbe": "Derbe",
  "ancyra": "Ancira",
  "tarsus": "Tarso",
  "syrian_antioch": "Antioquía (Siria)",
  "salamis": "Salamina",
  "paphos": "Pafos",
  "alexandria": "Alejandría",
  "aegean_sea": "Mar Egeo",
  "adriatic_sea": "Mar Adriático",
  "ionian_sea": "Mar Jónico",
  "black_sea": "Mar Negro"
  ```
- **`regions`**:
  ```json
  "italia": "Italia",
  "illyricum": "Iliria",
  "macedonia": "Macedonia",
  "thracia": "Tracia",
  "achaia": "Acaya",
  "asia_province": "Asia",
  "bithynia_pontus": "Bitinia",
  "galatia": "Galacia",
  "cappadocia": "Capadocia",
  "cilicia": "Cilicia",
  "cyprus": "Chipre",
  "creta": "Creta",
  "aegyptus": "Egipto",
  "cyrenaica": "Cirenaica"
  ```
- **`ui`**:
  ```json
  "layer_journey_1": "Primer viaje misionero",
  "layer_journey_2": "Segundo viaje misionero",
  "layer_journey_3": "Tercer viaje misionero",
  "layer_voyage_rome": "Viaje a Roma",
  "legend_journey_1": "Primer viaje (Hch 13–14)",
  "legend_journey_2": "Segundo viaje (Hch 15–18)",
  "legend_journey_3": "Tercer viaje (Hch 18–21)",
  "legend_voyage_rome": "Viaje a Roma (Hch 27–28)"
  ```

### Step 5.3: `i18n/he.json`
- **`maps`**:
  ```json
  "pauls-journeys": { "title": "מסעות השליחות של שאול" }
  ```
- **`places`**:
  ```json
  "rome": "רומא",
  "puteoli": "פוטאולי",
  "rhegium": "רגיום",
  "syracuse": "סירקוזה",
  "malta": "מלטה",
  "nicopolis": "ניקופוליס",
  "philippi": "פיליפי",
  "thessalonica": "תסלוניקי",
  "berea": "בריאה",
  "athens": "אתונה",
  "corinth": "קורינתוס",
  "fair_havens": "נמלים יפים",
  "samothrace": "סמותראקה",
  "troas": "טרואס",
  "mitylene": "מיטילנה",
  "pergamum": "פרגמון",
  "smyrna": "סמירנה",
  "sardis": "סרדיס",
  "ephesus": "אפסוס",
  "miletus": "מילטוס",
  "colossae": "קולוסאי",
  "rhodes": "רודוס",
  "patara": "פטרה",
  "myra": "מירה",
  "perga": "פרגה",
  "pisidian_antioch": "אנטיוכיה (פיסידיה)",
  "iconium": "איקוניון",
  "lystra": "ליסטרה",
  "derbe": "דרבה",
  "ancyra": "אנקירה",
  "tarsus": "טרסוס",
  "syrian_antioch": "אנטיוכיה (סוריה)",
  "salamis": "סלמיס",
  "paphos": "פאפוס",
  "alexandria": "אלכסנדריה",
  "aegean_sea": "הים האגאי",
  "adriatic_sea": "הים האדריאטי",
  "ionian_sea": "הים היוני",
  "black_sea": "הים השחור"
  ```
- **`regions`**:
  ```json
  "italia": "איטליה",
  "illyricum": "איליריקום",
  "macedonia": "מקדוניה",
  "thracia": "תראקיה",
  "achaia": "אכאיה",
  "asia_province": "אסיה",
  "bithynia_pontus": "ביתיניה",
  "galatia": "גלטיה",
  "cappadocia": "קפדוקיה",
  "cilicia": "קיליקיה",
  "cyprus": "קפריסין",
  "creta": "כרתים",
  "aegyptus": "מצרים",
  "cyrenaica": "קירנאיקה"
  ```
- **`ui`**:
  ```json
  "layer_journey_1": "המסע הראשון",
  "layer_journey_2": "המסע השני",
  "layer_journey_3": "המסע השלישי",
  "layer_voyage_rome": "המסע לרומא",
  "legend_journey_1": "מסע ראשון (מעשי י״ג–י״ד)",
  "legend_journey_2": "מסע שני (מעשי ט״ו–י״ח)",
  "legend_journey_3": "מסע שלישי (מעשי י״ח–כ״א)",
  "legend_voyage_rome": "המסע לרומא (מעשי כ״ז–כ״ח)"
  ```

### Step 5.4: `i18n/ar.json`
- **`maps`**:
  ```json
  "pauls-journeys": { "title": "رحلات بولس التبشيرية" }
  ```
- **`places`**:
  ```json
  "rome": "روما",
  "puteoli": "بوطيولي",
  "rhegium": "ريغيون",
  "syracuse": "سراكوسا",
  "malta": "مالطا",
  "nicopolis": "نيكوبوليس",
  "philippi": "فيلبي",
  "thessalonica": "تسالونيكي",
  "berea": "بيرية",
  "athens": "أثينا",
  "corinth": "كورنثوس",
  "fair_havens": "المواني الحسنة",
  "samothrace": "ساموثراكي",
  "troas": "ترواس",
  "mitylene": "ميتيليني",
  "pergamum": "برغامس",
  "smyrna": "سميرنا",
  "sardis": "ساردس",
  "ephesus": "أفسس",
  "miletus": "ميليتس",
  "colossae": "كولوسي",
  "rhodes": "رودس",
  "patara": "باتارا",
  "myra": "ميرا",
  "perga": "برجة",
  "pisidian_antioch": "أنطاكية (بيسيدية)",
  "iconium": "أيقونية",
  "lystra": "لسترة",
  "derbe": "دربة",
  "ancyra": "أنقرة",
  "tarsus": "طرسوس",
  "syrian_antioch": "أنطاكية (سوريا)",
  "salamis": "سلاميس",
  "paphos": "بافوس",
  "alexandria": "الإسكندرية",
  "aegean_sea": "بحر إيجه",
  "adriatic_sea": "البحر الأدرياتيكي",
  "ionian_sea": "البحر الأيوني",
  "black_sea": "البحر الأسود"
  ```
- **`regions`**:
  ```json
  "italia": "إيطاليا",
  "illyricum": "إليريكوم",
  "macedonia": "مقدونية",
  "thracia": "تراقيا",
  "achaia": "أخائية",
  "asia_province": "آسيا",
  "bithynia_pontus": "بيثينية",
  "galatia": "غلاطية",
  "cappadocia": "كبادوكية",
  "cilicia": "كيليكية",
  "cyprus": "قبرص",
  "creta": "كريت",
  "aegyptus": "مصر",
  "cyrenaica": "القيروان"
  ```
- **`ui`**:
  ```json
  "layer_journey_1": "الرحلة التبشيرية الأولى",
  "layer_journey_2": "الرحلة التبشيرية الثانية",
  "layer_journey_3": "الرحلة التبشيرية الثالثة",
  "layer_voyage_rome": "الرحلة إلى روما",
  "legend_journey_1": "الرحلة الأولى (أع ١٣–١٤)",
  "legend_journey_2": "الرحلة الثانية (أع ١٥–١٨)",
  "legend_journey_3": "الرحلة الثالثة (أع ١٨–٢١)",
  "legend_voyage_rome": "الرحلة إلى روما (أع ٢٧–٢٨)"
  ```

### Done Check (WP-5)
Run:
```bash
npm run validate
```
Expected: `Validation passed` with exit code `0` (verifying 100% key parity across `en`, `es`, `he`, `ar`!).

---

## 6. WP-6: `maps/pauls-journeys.map.json`, Bundle Compilation & Print Exports

### Step 6.1: Create `maps/pauls-journeys.map.json`
Create `maps/pauls-journeys.map.json` verbatim. Every label override and furniture position has been mathematically verified across all 4 languages (`collisions = 0`, `underwater = 0`, `regionOverlaps = 0`, `regionOutside = 0`):

```json
{
  "id": "pauls-journeys",
  "era": "pauls-journeys",
  "viewport": {
    "width": 1250,
    "height": 800
  },
  "bounds": {
    "west": 10.6,
    "east": 38.2,
    "south": 30.6,
    "north": 43.6
  },
  "projection": {
    "type": "conicConformal",
    "parallels": [34, 41],
    "rotate": [-24.4, 0]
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
    "water": 13,
    "marker": {
      "1": 4.5,
      "2": 3.5,
      "3": 2.5
    }
  },
  "qc": {
    "requireFullRegionCoverage": false,
    "checkRegionOverlaps": true,
    "checkRegionLabelContainment": true,
    "regionLabelAllowOffshoreIds": ["cyprus"],
    "checkOffshoreRiverEnds": true,
    "clipRiversToLand": true
  },
  "legendItems": [
    { "key": "legend_city", "symbol": "city" },
    { "key": "legend_town", "symbol": "town" },
    { "key": "legend_site", "symbol": "site" },
    { "key": "legend_river", "symbol": "river" },
    { "key": "legend_journey_1", "symbol": "route", "group": "journey_1", "direction": "forward" },
    { "key": "legend_journey_2", "symbol": "route", "group": "journey_2", "direction": "forward" },
    { "key": "legend_journey_3", "symbol": "route", "group": "journey_3", "direction": "forward" },
    { "key": "legend_voyage_rome", "symbol": "route", "group": "voyage_rome", "direction": "forward" }
  ],
  "layers": [
    { "id": "water_bg", "type": "background", "defaultVisible": true },
    { "id": "land", "type": "polygon", "source": "physical/land-10m.geojson", "defaultVisible": true },
    { "id": "terrain", "type": "polygon", "source": null, "defaultVisible": false, "future": true },
    { "id": "regions", "type": "polygon", "role": "regions", "source": "eras/pauls-journeys/provinces.geojson", "clipToLand": true, "defaultVisible": true },
    {
      "id": "rivers",
      "type": "line",
      "source": "physical/rivers-10m.geojson",
      "filter": {
        "includeIds": [
          "river_tiber",
          "river_danube",
          "river_maritsa",
          "river_haliacmon",
          "river_sakarya",
          "river_kiz_lirmak",
          "river_byk_menderes",
          "river_ceyhan",
          "river_firat",
          "river_al_furat",
          "river_jordan",
          "river_rosetta_branch",
          "river_damietta_branch"
        ]
      },
      "defaultVisible": true
    },
    {
      "id": "water",
      "type": "polygon",
      "source": "physical/lakes-ancient.geojson",
      "filter": {
        "includeIds": ["lake_tuz", "lake_beysehir", "lake_egirdir", "lake_dead_sea", "lake_sea_of_galilee"]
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
      "id": "journey_1",
      "type": "line",
      "role": "route",
      "source": "eras/pauls-journeys/journey-1.geojson",
      "smooth": true,
      "snapToPlaces": true,
      "defaultVisible": true
    },
    {
      "id": "journey_2",
      "type": "line",
      "role": "route",
      "source": "eras/pauls-journeys/journey-2.geojson",
      "smooth": true,
      "snapToPlaces": true,
      "defaultVisible": true
    },
    {
      "id": "journey_3",
      "type": "line",
      "role": "route",
      "source": "eras/pauls-journeys/journey-3.geojson",
      "smooth": true,
      "snapToPlaces": true,
      "defaultVisible": true
    },
    {
      "id": "voyage_rome",
      "type": "line",
      "role": "route",
      "source": "eras/pauls-journeys/voyage-rome.geojson",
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
    "mediterranean_sea": { "anchor": "center", "dx": -320, "dy": -20 },
    "aegean_sea": { "anchor": "center", "dx": -14, "dy": 10, "twoLine": true },
    "adriatic_sea": { "anchor": "center", "dx": 4, "dy": 4, "rotation": 38 },
    "ionian_sea": { "anchor": "center", "dx": 0, "dy": 0, "twoLine": true },
    "black_sea": { "anchor": "center", "dx": 16, "dy": -18 },
    "italia": { "anchor": "center", "dx": -2, "dy": -16, "rotation": 40 },
    "illyricum": { "anchor": "center", "dx": 28, "dy": 8, "rotation": 24 },
    "macedonia": { "anchor": "center", "dx": 18, "dy": -22 },
    "thracia": { "anchor": "center", "dx": 0, "dy": -8 },
    "achaia": { "anchor": "center", "dx": -12, "dy": 6 },
    "asia_province": { "anchor": "center", "dx": 12, "dy": -6 },
    "bithynia_pontus": { "anchor": "center", "dx": -2, "dy": 2 },
    "galatia": { "anchor": "center", "dx": 8, "dy": 6 },
    "cappadocia": { "anchor": "center", "dx": 10, "dy": 0 },
    "cilicia": { "anchor": "center", "dx": -8, "dy": -10, "rotation": -12 },
    "cyprus": { "anchor": "center", "dx": 14, "dy": 36 },
    "creta": { "anchor": "center", "dx": 0, "dy": -2 },
    "syria": { "anchor": "center", "dx": 36, "dy": -90 },
    "judea": { "anchor": "center", "dx": 26, "dy": 30 },
    "aegyptus": { "anchor": "center", "dx": -40, "dy": -32 },
    "cyrenaica": { "anchor": "center", "dx": 8, "dy": -8 },
    "rome": { "anchor": "right", "dx": -8, "dy": 4 },
    "puteoli": { "anchor": "left", "dx": 7, "dy": 4 },
    "rhegium": { "anchor": "left", "dx": 6, "dy": 4 },
    "syracuse": { "anchor": "left", "dx": 7, "dy": 4 },
    "malta": { "anchor": "left", "dx": 7, "dy": 4 },
    "philippi": { "anchor": "left", "dx": 8, "dy": -6 },
    "thessalonica": { "anchor": "center", "dx": -6, "dy": -12 },
    "berea": { "anchor": "right", "dx": -7, "dy": 6 },
    "athens": { "anchor": "left", "dx": 8, "dy": 4 },
    "corinth": { "anchor": "right", "dx": -8, "dy": 5 },
    "troas": { "anchor": "right", "dx": -8, "dy": 3 },
    "mitylene": { "anchor": "right", "dx": -7, "dy": 3 },
    "pergamum": { "anchor": "left", "dx": 7, "dy": -4 },
    "smyrna": { "anchor": "right", "dx": -8, "dy": 4 },
    "sardis": { "anchor": "left", "dx": 6, "dy": 4 },
    "ephesus": { "anchor": "right", "dx": -8, "dy": 2 },
    "miletus": { "anchor": "right", "dx": -8, "dy": 7 },
    "colossae": { "anchor": "left", "dx": 7, "dy": 4 },
    "rhodes": { "anchor": "right", "dx": -8, "dy": 6 },
    "patara": { "anchor": "center", "dx": -4, "dy": -10 },
    "myra": { "anchor": "left", "dx": 7, "dy": 9 },
    "perga": { "anchor": "left", "dx": 7, "dy": -6 },
    "pisidian_antioch": { "anchor": "right", "dx": -8, "dy": -2, "twoLine": true },
    "iconium": { "anchor": "left", "dx": 8, "dy": -5 },
    "lystra": { "anchor": "right", "dx": -7, "dy": 6 },
    "derbe": { "anchor": "left", "dx": 7, "dy": -6 },
    "tarsus": { "anchor": "left", "dx": 8, "dy": -4 },
    "syrian_antioch": { "anchor": "left", "dx": 8, "dy": 4, "twoLine": true },
    "salamis": { "anchor": "left", "dx": 7, "dy": 3 },
    "paphos": { "anchor": "right", "dx": -7, "dy": 4 },
    "fair_havens": { "anchor": "center", "dx": 0, "dy": 16 },
    "sidon": { "anchor": "right", "dx": -7, "dy": -2 },
    "tyre": { "anchor": "right", "dx": -7, "dy": 6 },
    "damascus": { "anchor": "left", "dx": 8, "dy": 4 },
    "caesarea": { "anchor": "right", "dx": -8, "dy": 4 },
    "jerusalem": { "anchor": "right", "dx": -8, "dy": 5 },
    "alexandria": { "anchor": "left", "dx": 8, "dy": 4 },
    "samothrace": { "anchor": "left", "dx": 6, "dy": 4 },
    "nicopolis": { "anchor": "right", "dx": -7, "dy": 4 },
    "ancyra": { "anchor": "left", "dx": 7, "dy": -4 }
  },
  "furniture": {
    "title": { "x": 38, "y": 54 },
    "northArrow": { "x": 1188, "y": 86 },
    "scaleBar": { "x": 332, "y": 730, "kmChoices": [100, 200, 300, 400, 500] },
    "legend": { "x": 36, "y": 554, "width": 270, "height": 214 }
  }
}
```

### Done Check (WP-6)
Run:
```bash
npm run build && npm run validate && npm run export:print -- --map pauls-journeys
```
Expected:
- `pauls-journeys` build output reports:
  - `collisions: 0; all-variant collisions: 0; underwater: 0`
  - `roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0; regionOutside=0`
  - `dist/bundles/pauls-journeys.bundle.json` is `< 150 KB` (target `< 100 KB`).
- `nt-palestine` also builds cleanly with all QC metrics `0`.
- `npm run validate` passes with exit code `0`.
- `export:print` writes all 16 PNGs (`dist/png/pauls-journeys/*.png`, 300 DPI, `10 × 6.4 in`) and 16 PDFs (`dist/pdf/pauls-journeys/*.pdf`).

---

## 7. WP-7: Regression Tests, Web Build & Mandatory Visual Verification Gate

### Step 7.1: Add Unit Tests in `scripts/lib/render.test.ts`
Append the following test at the end of `scripts/lib/render.test.ts`:

```ts
test("Phase 2.1: pauls-journeys renders 4 toggleable directional routes, distinct B&W routeDashes, and dynamic legend across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/pauls-journeys.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1250);
  assert.equal(bundle.viewport.height, 800);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 8);
  assert.ok(bundle.furniture.scaleBar.km.value >= 200, "wide map scale bar should use >= 200 km");
  assert.ok(bundle.furniture.scaleBar.mi.value >= 100, "wide map scale bar should use >= 100 mi");

  for (const id of ["journey_1", "journey_2", "journey_3", "voyage_rome"]) {
    const layer = bundle.layers.find((l) => l.id === id);
    assert.ok(layer && layer.kind === "line" && layer.role === "route", `missing route layer ${id}`);
  }

  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('id="layer-journey_1"'));
  assert.ok(colorEn.includes('id="layer-voyage_rome"'));
  assert.ok(colorEn.includes('stroke="#a83318"'), "journey_1 should use print-color red");
  assert.ok(colorEn.includes('stroke="#1d5c85"'), "journey_2 should use print-color blue");
  assert.ok(colorEn.includes('stroke="#2d6a36"'), "journey_3 should use print-color green");
  assert.ok(colorEn.includes('stroke="#68337a"'), "voyage_rome should use print-color purple");
  assert.ok(colorEn.includes(">First Journey (Acts 13–14)</text>"));
  assert.ok(!colorEn.includes(">Ancient road</text>"), "pauls-journeys legend must not include Ancient road");

  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(bwEn.includes('stroke-dasharray="8 4"'), "print-bw journey_2 must use long dash");
  assert.ok(bwEn.includes('stroke-dasharray="2.5 3"'), "print-bw journey_3 must use short dash");
  assert.ok(bwEn.includes('stroke-dasharray="8 3 1.5 3"'), "print-bw voyage_rome must use dash-dot");

  for (const tr of [en, es, he, ar]) {
    const svg = renderSvg(bundle, tr, printBw, {}, en);
    const lgMatch = svg.match(/<g id="legend"><rect x="[^"]+" y="([^"]+)" width="[^"]+" height="([^"]+)"/);
    assert.ok(lgMatch, `${tr._meta.lang}: missing legend rect`);
    assert.equal(Number(lgMatch[2]), 214, `${tr._meta.lang}: 9-row print-bw legend height should be 214`);
  }

  // Verify individual journey layer toggling works cleanly
  const onlyJ1 = new Set(bundle.layers.filter((l) => l.defaultVisible && !["journey_2", "journey_3", "voyage_rome"].includes(l.id)).map((l) => l.id));
  const svgJ1 = renderSvg(bundle, en, printColor, { visibleLayers: onlyJ1 });
  assert.ok(svgJ1.includes('id="layer-journey_1"'));
  assert.ok(!svgJ1.includes('id="layer-journey_2"'));
});
```

### Step 7.2: Update Flutter Smoke Paint Test (`packages/flutter_bible_maps/test/models_test.dart`)
Add a smoke paint test in `packages/flutter_bible_maps/test/models_test.dart` loading `../../dist/bundles/pauls-journeys.bundle.json` and painting it with `en` + `printColor`, `en` + `printBw`, and `ar` + `printColor` to guarantee zero runtime exceptions in Dart.

### Step 7.3: Update `README.md` Status
Update the `## Status` section in `README.md` to note both `nt-palestine` (v1 frozen) and `pauls-journeys` (Phase 2.1).

### Step 7.4: Mandatory Visual Verification Gate (DO NOT SKIP)
Visually inspect **all 5** of these rendered 300-DPI PNG files using `read_file` before committing:
1. `dist/png/pauls-journeys/print-color.en.png`
2. `dist/png/pauls-journeys/print-bw.en.png`
3. `dist/png/pauls-journeys/app-dark.en.png`
4. `dist/png/pauls-journeys/print-color.he.png`
5. `dist/png/pauls-journeys/print-color.ar.png`

Verify every single item on this checklist:
- [ ] Zero overlapping city, region, or sea labels in any of the 5 PNGs.
- [ ] All 4 routes (`journey_1`, `journey_2`, `journey_3`, `voyage_rome`) are clearly distinguishable by color in `print-color` / `app-dark` and by dash pattern (solid / long-dash / short-dash / dash-dot) in `print-bw`, with legible directional chevrons.
- [ ] No sea route cuts awkwardly across land capes/islands (Cyprus, Crete, Sicily, Peloponnese), and no coastline clip edge appears on the western margin of Italy/Sardinia/Corsica.
- [ ] Title cartouche (top-left), North arrow (top-right in Black Sea), Legend (bottom-left in Libya), and Scale bar (bottom-center-left, showing km + mi with midpoints) all clear the neatline frame and all map labels.
- [ ] Hebrew (`he`) and Arabic (`ar`) labels render cleanly RTL with Noto fonts, zero faux-italic slanting, zero clipped legend text, and proper legend alignment.
- [ ] If ANY visual flaw is spotted, fix the specific coordinate/override, re-run `npm run build && npm run export:print -- --map pauls-journeys`, and re-inspect the affected PNG before committing.

### Final Verification Command Sequence
Run:
```bash
npm run build && npm run validate && npm run typecheck && npm test && npm run build:web
```
Confirm zero errors, check `git status` (verify no stray temporary files or `dist/png/` / `dist/pdf/` untracked clutter), and commit cleanly with:
```text
Phase 2.0–2.1: multi-map engine generalization and pauls-journeys map
```
Then **STOP** and report the completed artifacts and PNG paths to the user for visual review before proceeding to Phase 2.2 (`exodus`).
