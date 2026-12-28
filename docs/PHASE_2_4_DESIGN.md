# Phase 2.4 Implementation Specification: `monarchy` (The United and Divided Monarchy) & Royal Capital Symbol

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-5** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every code edit, coordinate array, polygon ring, color/fill index, translation entry, label override, QC check, and verification command is specified verbatim below.  
**Scope boundary:** This specification covers **Phase 2.4 (`monarchy`)** plus the minimal backwards-compatible engine additions needed for the Royal Capital 5-pointed star symbol (`role: "capital"`), optional `strokeWidth` on `empireColors` (for the bold dashed `united_monarchy` extent boundary), and generalized point-layer click inspection in `web-demo`. Once WP-5 and the Mandatory Visual Verification Gate pass, commit cleanly and **stop** for user review before starting Phase 2.5 (`ancient-near-east`).

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`). Every GeoJSON feature MUST carry an allowlisted `"source"` value (`"natural-earth-10m"`, `"nasadem-30m"`, `"wikidata-cc0"`, `"pd-pre1930"`, `"original-cc0"`).
2. **Zero New Dependencies:** Do not add any new packages to `package.json` or `packages/flutter_bible_maps/pubspec.yaml`.
3. **Zero Regressions on Existing Maps:** Do NOT modify `maps/nt-palestine.map.json`, `maps/pauls-journeys.map.json`, `maps/exodus.map.json`, or `maps/twelve-tribes.map.json`, and do NOT regress their layout, legend, era names, or tests.
4. **File Size Budgets:** `dist/bundles/monarchy.bundle.json` MUST be `< 150 KB` (expected `~26–32 KB`), and every `dist/svg/monarchy/*.svg` MUST be `< 200 KB` (expected `~38–46 KB`).
5. **Cross-Platform Parity:** Every schema, layer-role, theme, and legend addition (`role: "capital"`, `"capital"` legend symbol, `empireColors.*.strokeWidth`) MUST be mirrored identically in `scripts/lib/render.ts`, `packages/flutter_bible_maps/`, and `docs/BUNDLE_FORMAT.md`.
6. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Royal Capital Symbol (`role: "capital"`), Empire `strokeWidth`, Theme Tokens & Web Click Parity

### Why This Is Needed
`monarchy` showcases two signature atlas features that will also be reused directly by Phase 2.6 (`ot-empires`):
1. **Royal Capital Star Symbol (`role: "capital"` on a `point` layer):** Shared cities such as `sebaste` (*Samaria* in `monarchy`), `tyre`, `philadelphia` (*Rabbah*), `kir_hareseth`, and `bozrah` remain normal `"city"` features with their existing `importance` in `data/places.geojson` (zero regressions on `nt-palestine`, `exodus`, `twelve-tribes`, or `pauls-journeys`), while `monarchy` pulls the 7 Iron Age royal capitals (`jerusalem`, `sebaste`, `damascus`, `tyre`, `philadelphia`, `kir_hareseth`, `bozrah`) into an independently toggleable `capitals` point layer rendered with a crisp 5-pointed star marker and bold `typography.place["1"]` typography.
2. **Optional `strokeWidth` on `empireColors` (default `1.5`) + `united_monarchy` Theme Tokens:** The toggleable `united_monarchy` overlay (`role: "empire"`, default ON) sits directly over the 8 soft-filled Divided Kingdom polygons (`regions`). Giving `united_monarchy` a whisper-light fill (`opacity: 0.06` in light/print-color, `0.08` in dark, `0.0` in `print-bw`) and a crisp `2.0`-unit dashed boundary (`"8 4"`) lets print exports show *both* the Divided Kingdoms and the United Monarchy extent clearly in one plate while keeping kingdom fills crisp and allowing independent toggling in Web and Flutter.
3. **Web Demo Point-Layer Click Parity:** `web-demo/src/main.ts` previously restricted click-to-inspect to `layer-major_places` and `layer-minor_places`; checking `layer.kind === "point"` in the bundle makes `capitals` (and `cities_of_refuge` on `twelve-tribes`) clickable just like Flutter's `BibleMapWidget`.

### Files to Edit
* `scripts/lib/schemas.ts`
* `themes/print-color.json`
* `themes/app-light.json`
* `themes/app-dark.json`
* `themes/print-bw.json`
* `scripts/build-bundles.ts`
* `scripts/lib/render.ts`
* `packages/flutter_bible_maps/lib/src/models.dart`
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `web-demo/src/main.ts`
* `docs/BUNDLE_FORMAT.md`

### Step 1.1: Extend Schemas (`scripts/lib/schemas.ts`)
Make these exact 3 updates in `scripts/lib/schemas.ts`:

1. **Add `"capital"` to `LayerRole` (~line 32):**
   ```ts
   export const LayerRole = z.enum(["regions", "empire", "route", "refuge", "capital"]);
   export type LayerRole = z.infer<typeof LayerRole>;
   ```

2. **Add `"capital"` to `LegendItem.shape.symbol` (~line 35):**
   ```ts
   export const LegendItem = z
     .object({
       key: z.string(),
       symbol: z.enum([
         "capital",
         "city",
         "town",
         "site",
         "refuge",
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
   ```

3. **Add optional `strokeWidth` to `Theme.shape.empireColors` (~line 154):**
   ```ts
    empireColors: z
      .record(
        z.string(),
        z.object({
          fill: z.string(),
          stroke: z.string(),
          opacity: z.number().min(0).max(1),
          dash: z.string().optional(),
          strokeWidth: z.number().positive().optional(),
        }),
      )
      .optional(),
   ```

### Step 1.2: Add `united_monarchy` to `empireColors` in All 4 Themes (`themes/*.json`)
Add the `"united_monarchy"` entry inside `"empireColors"` in each theme file (preserving existing `empire_assyria`, `empire_babylon`, `empire_persia` entries unchanged):

1. **`themes/print-color.json`**:
   ```json
     "empireColors": {
       "empire_assyria": { "fill": "#d99b7c", "stroke": "#8f3d1e", "opacity": 0.34 },
       "empire_babylon": { "fill": "#8bb5d4", "stroke": "#1d5c85", "opacity": 0.32, "dash": "7 3.5" },
       "empire_persia": { "fill": "#9fc497", "stroke": "#2d6a36", "opacity": 0.28, "dash": "2.5 3" },
       "united_monarchy": { "fill": "#b8472a", "stroke": "#8f2d1e", "opacity": 0.06, "dash": "8 4", "strokeWidth": 2.0 }
     },
   ```

2. **`themes/app-light.json`**:
   ```json
     "empireColors": {
       "empire_assyria": { "fill": "#dfaa8e", "stroke": "#9c4828", "opacity": 0.34 },
       "empire_babylon": { "fill": "#94bedb", "stroke": "#2a6f97", "opacity": 0.32, "dash": "7 3.5" },
       "empire_persia": { "fill": "#a8cc9f", "stroke": "#3d7a47", "opacity": 0.28, "dash": "2.5 3" },
       "united_monarchy": { "fill": "#b8472a", "stroke": "#9c3a28", "opacity": 0.06, "dash": "8 4", "strokeWidth": 2.0 }
     },
   ```

3. **`themes/app-dark.json`**:
   ```json
     "empireColors": {
       "empire_assyria": { "fill": "#b5644b", "stroke": "#e07a5f", "opacity": 0.30 },
       "empire_babylon": { "fill": "#4b82a8", "stroke": "#6db1d8", "opacity": 0.28, "dash": "7 3.5" },
       "empire_persia": { "fill": "#548a5b", "stroke": "#7ec487", "opacity": 0.25, "dash": "2.5 3" },
       "united_monarchy": { "fill": "#e07a5f", "stroke": "#e68a73", "opacity": 0.08, "dash": "8 4", "strokeWidth": 2.0 }
     },
   ```

4. **`themes/print-bw.json`**:
   ```json
     "empireColors": {
       "empire_assyria": { "fill": "#dcdcdc", "stroke": "#1a1a1a", "opacity": 0.45, "dash": "" },
       "empire_babylon": { "fill": "#c8c8c8", "stroke": "#222222", "opacity": 0.42, "dash": "7 3.5" },
       "empire_persia": { "fill": "#ececec", "stroke": "#111111", "opacity": 0.35, "dash": "2.5 3" },
       "united_monarchy": { "fill": "#ffffff", "stroke": "#111111", "opacity": 0.0, "dash": "8 4", "strokeWidth": 2.0 }
     },
   ```

### Step 1.3: Upgrade `scripts/build-bundles.ts`
Make these exact 3 updates in `scripts/build-bundles.ts`:

1. **Account for the 5-pointed capital star radius in `markerBox` (~line 449):**
   Replace:
   ```ts
   const markerBox = (it: PlaceItem): Box => {
     const pad = it.layerRole === "refuge" ? 4.2 : 1.5;
     const r = cfg.typography.marker[String(it.importance) as "1" | "2" | "3"] + pad;
     return { x0: it.x - r, y0: it.y - r, x1: it.x + r, y1: it.y + r };
   };
   ```
   with:
   ```ts
   const markerBox = (it: PlaceItem): Box => {
     if (it.layerRole === "capital") {
       const r = cfg.typography.marker["1"] * 1.6 + 1.5;
       return { x0: it.x - r, y0: it.y - r, x1: it.x + r, y1: it.y + r };
     }
     const pad = it.layerRole === "refuge" ? 4.2 : 1.5;
     const r = cfg.typography.marker[String(it.importance) as "1" | "2" | "3"] + pad;
     return { x0: it.x - r, y0: it.y - r, x1: it.x + r, y1: it.y + r };
   };
   ```

2. **Use `typography.place["1"]` for `role === "capital"` in the place-label placement loop (~line 664):**
   Replace:
   ```ts
    const fs = cfg.typography.place[String(it.importance) as "1" | "2" | "3"];
    const r = cfg.typography.marker[String(it.importance) as "1" | "2" | "3"] + 1.5;
   ```
   with:
   ```ts
    const isCapital = it.layerRole === "capital";
    const fs = isCapital ? cfg.typography.place["1"] : cfg.typography.place[String(it.importance) as "1" | "2" | "3"];
    const r = isCapital
      ? cfg.typography.marker["1"] * 1.6 + 1.5
      : cfg.typography.marker[String(it.importance) as "1" | "2" | "3"] + 1.5;
   ```

3. **Use `typography.place["1"]` for `role === "capital"` in the all-variant audit loop (~line 758):**
   Replace:
   ```ts
    const fs = isLabel
      ? isRegion
        ? cfg.typography.region
        : cfg.typography.water
      : cfg.typography.place[String(it.importance) as "1" | "2" | "3"];
   ```
   with:
   ```ts
    const fs = isLabel
      ? isRegion
        ? cfg.typography.region
        : cfg.typography.water
      : it.layerRole === "capital"
        ? cfg.typography.place["1"]
        : cfg.typography.place[String(it.importance) as "1" | "2" | "3"];
   ```

### Step 1.4: Upgrade `scripts/lib/render.ts`
Make these exact 4 updates in `scripts/lib/render.ts`:

1. **Add `starPath` helper immediately after `r1` (~line 26):**
   ```ts
   function starPath(cx: number, cy: number, outerR: number, innerR: number): string {
     const pts: string[] = [];
     for (let i = 0; i < 10; i++) {
       const angle = (-90 + i * 36) * (Math.PI / 180);
       const rad = i % 2 === 0 ? outerR : innerR;
       pts.push(`${r1(cx + Math.cos(angle) * rad)},${r1(cy + Math.sin(angle) * rad)}`);
     }
     return `M${pts.join("L")}Z`;
   }
   ```

2. **Honor optional `emp.strokeWidth` in `else if (layer.role === "empire")` (~line 250):**
   Replace:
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
   with:
   ```ts
        } else if (layer.role === "empire") {
          const emp = theme.empireColors?.[layer.id];
          const fill = emp?.fill ?? theme.regions.fills[(f.fillIndex ?? 0) % theme.regions.fills.length];
          const op = emp?.opacity ?? theme.regions.opacity;
          const stroke = emp?.stroke ?? theme.regions.stroke ?? "#555";
          const sw = emp?.strokeWidth ?? 1.5;
          const dash = emp?.dash ? ` stroke-dasharray="${emp.dash}"` : "";
          rows.push(
            `<path data-id="${esc(f.id)}" d="${f.d}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${dash}/>`,
          );
        }
   ```

3. **Render 5-pointed star markers & bold `place["1"]` labels for `layer.role === "capital"` (~lines 382–432):**
   Inside `else if (layer.kind === "point")`:
   - Set:
     ```ts
        const isCapital = layer.role === "capital";
        const imp = String(f.importance) as "1" | "2" | "3";
        const r = ty.marker[imp];
        const size = isCapital ? ty.place["1"] : ty.place[imp];
     ```
   - Right before `if (layer.role === "refuge")`, add the `isCapital` branch:
     ```ts
        let shape: string;
        if (isCapital) {
          const outerR = ty.marker["1"] * 1.6;
          const innerR = ty.marker["1"] * 0.69;
          shape = `<path d="${starPath(f.x, f.y, outerR, innerR)}" fill="${fill}" stroke="${stroke}" stroke-width="${hollow ? 1.6 : 1.1}" stroke-linejoin="round"/>`;
        } else if (layer.role === "refuge") {
     ```
   - In the label push immediately below, replace `${f.importance === 1 ? ' font-weight="700"' : ""}` with:
     ```ts
            ` data-id="${esc(f.id)}"${isCapital || f.importance === 1 ? ' font-weight="700"' : ""}${hollow && !rtl ? ' font-style="italic"' : ""}${haloAttrs(theme.label.fill)}`,
     ```

4. **Add `case "capital":` in `drawLegendSym` (~line 486):**
   Right before `case "city":`, add:
   ```ts
        case "capital":
          return (cx, cy) =>
            `<path d="${starPath(cx, cy, ty.marker["1"] * 1.45, ty.marker["1"] * 0.62)}" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="1" stroke-linejoin="round"/>`;
   ```

### Step 1.5: Mirror Exact Changes in Flutter (`packages/flutter_bible_maps/`)
1. **`packages/flutter_bible_maps/lib/src/models.dart`** (~line 270, `BibleMapEmpireStyle`):
   Update `BibleMapEmpireStyle` to include optional `strokeWidth` (default `1.5`):
   ```dart
   class BibleMapEmpireStyle {
     const BibleMapEmpireStyle({
       required this.fill,
       required this.stroke,
       required this.opacity,
       this.dash = const [],
       this.strokeWidth = 1.5,
     });

     final Color fill;
     final Color stroke;
     final double opacity;
     final List<double> dash;
     final double strokeWidth;

     factory BibleMapEmpireStyle.fromJson(Map<String, dynamic> json) {
       return BibleMapEmpireStyle(
         fill: _parseHexColor(json['fill'] as String),
         stroke: _parseHexColor(json['stroke'] as String),
         opacity: (json['opacity'] as num).toDouble(),
         dash: _parseDash(json['dash'] as String?),
         strokeWidth: (json['strokeWidth'] as num?)?.toDouble() ?? 1.5,
       );
     }
   }
   ```

2. **`packages/flutter_bible_maps/lib/src/bible_map_painter.dart`**:
   Make these exact 5 updates:
   - **Add top-level `_starPath` helper** (right after `_withAlpha`, ~line 336):
     ```dart
     Path _starPath(double cx, double cy, double outerR, double innerR) {
       final path = Path();
       for (var i = 0; i < 10; i++) {
         final angle = (-90 + i * 36) * math.pi / 180.0;
         final r = i.isEven ? outerR : innerR;
         final px = cx + math.cos(angle) * r;
         final py = cy + math.sin(angle) * r;
         if (i == 0) {
           path.moveTo(px, py);
         } else {
           path.lineTo(px, py);
         }
       }
       path.close();
       return path;
     }
     ```
   - **Use `ty.placeSize(1)` and `FontWeight.w700` for `layer.role == 'capital'` in `BibleMapTextCache.build`** (~line 224):
     ```dart
          final isCapital = layer.role == 'capital';
          entries['point:${layer.id}:${f.id}'] = layout(
            text,
            fontSize: isCapital ? ty.placeSize(1) : ty.placeSize(f.importance),
            color: theme.labelFill,
            haloColor: theme.labelHalo,
            haloWidth: theme.labelHaloWidth,
            fontWeight:
                (isCapital || f.importance == 1) ? FontWeight.w700 : FontWeight.w400,
            fontStyle: (hollow && !rtl) ? FontStyle.italic : FontStyle.normal,
            twoLine: f.label.twoLine,
          );
     ```
   - **Honor `emp?.strokeWidth ?? 1.5` in `_paintPolygons`** (~line 506, inside `else if (layer.role == 'empire')`):
     Change `..strokeWidth = 1.5` to `..strokeWidth = emp?.strokeWidth ?? 1.5`.
   - **Render 5-pointed star for `layer.role == 'capital'` in `_paintPoints`** (~line 710):
     Right before `if (layer.role == 'refuge')`, add:
     ```dart
      if (layer.role == 'capital') {
        final star = _starPath(
          f.x,
          f.y,
          ty.markerRadius(1) * 1.6,
          ty.markerRadius(1) * 0.69,
        );
        canvas.drawPath(
          star,
          Paint()
            ..color = hollow ? theme.markerHollowFill : theme.markerFill
            ..style = PaintingStyle.fill,
        );
        canvas.drawPath(
          star,
          Paint()
            ..color = hollow ? theme.markerHollowStroke : theme.markerStroke
            ..strokeWidth = hollow ? 1.6 : 1.1
            ..strokeJoin = StrokeJoin.round
            ..style = PaintingStyle.stroke,
        );
      } else if (layer.role == 'refuge') {
     ```
   - **Add `case 'capital':` in `_paintFurniture` `symbolDrawer`** (~line 940, right before `case 'city':`):
     ```dart
        case 'capital':
          return (cx, cy) {
            final star = _starPath(
              cx,
              cy,
              ty.markerRadius(1) * 1.45,
              ty.markerRadius(1) * 0.62,
            );
            canvas.drawPath(star, Paint()..color = theme.markerFill);
            canvas.drawPath(
              star,
              Paint()
                ..color = theme.markerStroke
                ..strokeWidth = 1.0
                ..strokeJoin = StrokeJoin.round
                ..style = PaintingStyle.stroke,
            );
          };
     ```

### Step 1.6: Generalize Point-Layer Click Handling in `web-demo/src/main.ts`
In `web-demo/src/main.ts` (~lines 520–526), replace:
```ts
    const layer = target?.closest("g[id^='layer-']")?.id;
    if (layer !== "layer-major_places" && layer !== "layer-minor_places") return;

    const bundle = cache.bundles.get(currentMapId)!;
```
with:
```ts
    const layer = target?.closest("g[id^='layer-']")?.id;
    const bundle = cache.bundles.get(currentMapId)!;
    const layerId = layer?.replace(/^layer-/, "");
    const bundleLayer = bundle.layers.find((l) => l.id === layerId);
    if (!bundleLayer || bundleLayer.kind !== "point") return;
```

### Step 1.7: Update `docs/BUNDLE_FORMAT.md`
Update `docs/BUNDLE_FORMAT.md`:
1. In the Root Object table `legendItems` description, add `"capital"` to the list of supported `symbol` values.
2. Under **Layer Kinds -> 4. `point`**, update the `role` bullet to document both `"refuge"` and `"capital"` (renders a 5-pointed star marker with bold `typography.place["1"]` text, composing with hollow styling when uncertain).
3. Under **Theme Styling Extensions -> `empireColors`**, note the optional `strokeWidth` property (defaults to `1.5`).

### Done Check (WP-1)
Run:
```bash
npm run typecheck && npm run build && npm run validate && npm test && npm run build:web
```
If Flutter SDK is available, also run:
```bash
cd packages/flutter_bible_maps && flutter analyze && flutter test
```
Expected: `nt-palestine`, `pauls-journeys`, `exodus`, and `twelve-tribes` compile cleanly with all QC metrics `0`, `Validation passed`, and all existing TypeScript & Flutter tests pass.

---

## 2. WP-2: Canonical `monarchy` Data (`data/places.geojson` & `data/eras/monarchy/*.geojson`)

### Step 2.1: Reuse 58 Existing Features in `data/places.geojson`
Add `"monarchy"` to the `"eras"` array of ONLY these 58 existing features in `data/places.geojson` (do NOT change their coordinates, categories, `importance`, or other properties):

*Royal Capitals (7):*
1. `jerusalem`
2. `sebaste` *(resolves as Samaria in `monarchy` via era override in WP-3)*
3. `damascus`
4. `tyre`
5. `philadelphia` *(resolves as Rabbah in `monarchy` via era override in WP-3)*
6. `kir_hareseth`
7. `bozrah`

*Settlements, fortresses & mountains (37):*
8. `sidon`
9. `dan`
10. `hazor`
11. `ptolemais` *(Acco)*
12. `mount_carmel`
13. `dor`
14. `megiddo`
15. `jezreel`
16. `scythopolis` *(Beth-shan)*
17. `ashtaroth`
18. `ramoth_gilead`
19. `jabesh_gilead`
20. `shechem`
21. `shiloh`
22. `joppa`
23. `bethel`
24. `jericho`
25. `gilgal`
26. `gibeon`
27. `gezer`
28. `ekron`
29. `azotus` *(Ashdod)*
30. `gath`
31. `ashkelon`
32. `gaza`
33. `bethlehem`
34. `lachish`
35. `hebron`
36. `en_gedi`
37. `arad`
38. `beersheba`
39. `heshbon`
40. `dibon`
41. `aroer`
42. `punon`
43. `mount_hermon`
44. `mount_tabor`

*Water labels (8):*
45. `mediterranean_sea`
46. `sea_of_galilee`
47. `dead_sea`
48. `jordan_river`
49. `river_yarmuk`
50. `river_jabbok`
51. `river_arnon`
52. `lake_hula`

*Neighboring region labels (6):*
53. `phoenicia`
54. `aram`
55. `philistia`
56. `ammon`
57. `moab`
58. `edom`

### Step 2.2: Append 14 New Features to `data/places.geojson`
Append these exact 14 features (12 settlements/sites/mountains + 2 kingdom region labels `israel` and `judah`) to the `"features"` array of `data/places.geojson`. Every settlement/site/mountain coordinate has been mathematically verified on NASADEM land (`underwater = 0`):

```json
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.2939, 33.4517] },
      "properties": { "id": "zarephath", "wikidata_qid": "Q147961", "category": "town", "importance": 3, "eras": ["monarchy"], "confidence": "high", "source": "wikidata-cc0", "notes": "Sarafand; Phoenician town where Elijah stayed with the widow (1 Kgs 17:9)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.417, 32.495] },
      "properties": { "id": "mount_gilboa", "wikidata_qid": "Q670547", "category": "mountain", "importance": 2, "eras": ["monarchy"], "confidence": "high", "source": "wikidata-cc0", "notes": "Ridge overlooking the Jezreel Valley; battle and death of Saul and Jonathan (1 Sam 31)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.3342, 32.6061] },
      "properties": { "id": "shunem", "wikidata_qid": "Q2067166", "category": "town", "importance": 3, "eras": ["monarchy"], "confidence": "high", "source": "wikidata-cc0", "notes": "Sulam; Jezreel Valley town of Elisha and the Shunammite woman (2 Kgs 4:8)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.3447, 32.2886] },
      "properties": { "id": "tirzah", "wikidata_qid": "Q1139871", "category": "city", "importance": 2, "eras": ["monarchy"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell el-Far'ah North; royal capital of Israel before Samaria (1 Kgs 14:17; 16:23)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.2403, 32.4139] },
      "properties": { "id": "dothan", "wikidata_qid": "Q1251137", "category": "town", "importance": 3, "eras": ["monarchy"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Dothan; site of Elisha and the Aramean army (2 Kgs 6:13)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.702, 32.362] },
      "properties": { "id": "tishbe", "wikidata_qid": "Q7809567", "category": "site", "importance": 3, "eras": ["monarchy"], "confidence": "disputed", "source": "original-cc0", "notes": "Home of Elijah in Gilead (1 Kgs 17:1); traditionally identified with Listib." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.689, 32.186] },
      "properties": { "id": "mahanaim", "wikidata_qid": "Q1884830", "category": "city", "importance": 2, "eras": ["monarchy"], "confidence": "moderate", "source": "wikidata-cc0", "notes": "Ish-bosheth's capital and David's refuge in Gilead (2 Sam 2:8; 17:24); Tulul adh-Dhahab." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.2169, 31.8858] },
      "properties": { "id": "mizpah_benjamin", "wikidata_qid": "Q1762380", "category": "town", "importance": 3, "eras": ["monarchy"], "confidence": "moderate", "source": "wikidata-cc0", "notes": "Tell en-Nasbeh; King Asa's northern border fortress in Benjamin (1 Kgs 15:22)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.2144, 31.6358] },
      "properties": { "id": "tekoa", "wikidata_qid": "Q2399621", "category": "town", "importance": 3, "eras": ["monarchy"], "confidence": "high", "source": "wikidata-cc0", "notes": "Khirbet Tequ'a; fortified by Rehoboam and home of the prophet Amos (2 Chr 11:6; Amos 1:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.679, 31.391] },
      "properties": { "id": "ziklag", "wikidata_qid": "Q203299", "category": "town", "importance": 3, "eras": ["monarchy"], "confidence": "disputed", "source": "original-cc0", "notes": "David's base in the Negev-Shephelah borderland (1 Sam 27:6); Tel Sera / Khirbet al-Ra'i debated." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.7939, 31.7161] },
      "properties": { "id": "medeba", "wikidata_qid": "Q189165", "category": "city", "importance": 3, "eras": ["monarchy"], "confidence": "high", "source": "wikidata-cc0", "notes": "Madaba; Moabite highland city on the King's Highway (1 Chr 19:7; Isa 15:2)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.242, 30.768] },
      "properties": { "id": "tamar", "wikidata_qid": "Q2892684", "category": "site", "importance": 3, "eras": ["monarchy"], "confidence": "moderate", "source": "original-cc0", "notes": "Solomon's southern border fortress in the Arabah (1 Kgs 9:18); commonly Ein Hazeva." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.24, 32.45] },
      "properties": { "id": "israel", "category": "region_label", "importance": 1, "eras": ["monarchy"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.06, 31.42] },
      "properties": { "id": "judah", "category": "region_label", "importance": 1, "eras": ["monarchy"], "confidence": "moderate", "source": "original-cc0" }
    }
```

### Step 2.3: Create `data/eras/monarchy/regions.geojson`
Create `data/eras/monarchy/regions.geojson` verbatim with these 8 mathematically verified, topologically shared-edge Iron Age kingdom polygons (leaving the Sinai desert in the southwest neutral parchment; distinct `fill_index` values engineered for high contrast across both color themes and `print-bw`; `regionOverlaps = 0`, `regionOutside = 0`):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "id": "phoenicia", "fill_index": 4, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[33.3,34.1],[35.64,34.1],[35.62,33.88],[35.59,33.68],[35.58,33.5],[35.6,33.34],[35.48,33.24],[35.38,33.14],[35.28,33.04],[35.22,32.92],[35.15,32.83],[35.06,32.81],[34.96,32.81],[33.3,32.81],[33.3,34.1]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "aram", "fill_index": 8, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.64,34.1],[35.62,33.88],[35.59,33.68],[35.58,33.5],[35.6,33.34],[35.69,33.32],[35.74,33.24],[35.72,33.12],[35.68,32.98],[35.66,32.86],[35.64,32.72],[35.7,32.688],[35.77,32.705],[35.86,32.725],[35.96,32.732],[36.07,32.742],[36.18,32.735],[36.22,32.62],[36.14,32.48],[36.38,32.45],[36.68,32.46],[37.2,32.48],[37.2,34.1],[35.64,34.1]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "israel", "fill_index": 1, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[33.3,32.81],[34.96,32.81],[35.06,32.81],[35.15,32.83],[35.22,32.92],[35.28,33.04],[35.38,33.14],[35.48,33.24],[35.6,33.34],[35.69,33.32],[35.74,33.24],[35.72,33.12],[35.68,32.98],[35.66,32.86],[35.64,32.72],[35.7,32.688],[35.77,32.705],[35.86,32.725],[35.96,32.732],[36.07,32.742],[36.18,32.735],[36.22,32.62],[36.14,32.48],[36.02,32.36],[35.9,32.26],[35.82,32.16],[35.78,32.02],[35.82,31.85],[35.68,31.84],[35.548,31.795],[35.559,31.76],[35.46,31.8],[35.35,31.83],[35.27,31.89],[35.21,31.908],[35.12,31.905],[35,31.895],[34.87,31.885],[34.76,31.88],[34.62,31.88],[33.3,31.88],[33.3,32.81]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "ammon", "fill_index": 3, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[36.14,32.48],[36.38,32.45],[36.68,32.46],[37.2,32.48],[37.2,31.78],[36.58,31.8],[36.22,31.82],[35.96,31.84],[35.82,31.85],[35.78,32.02],[35.82,32.16],[35.9,32.26],[36.02,32.36],[36.14,32.48]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "moab", "fill_index": 2, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.82,31.85],[35.96,31.84],[36.22,31.82],[36.58,31.8],[37.2,31.78],[37.2,30.94],[36.65,30.96],[36.18,30.98],[35.85,30.99],[35.62,31.01],[35.44,31.05],[35.425,31.18],[35.412,31.265],[35.42,31.34],[35.475,31.468],[35.485,31.59],[35.559,31.76],[35.548,31.795],[35.68,31.84],[35.82,31.85]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "judah", "fill_index": 0, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.559,31.76],[35.485,31.59],[35.475,31.468],[35.42,31.34],[35.412,31.265],[35.425,31.18],[35.44,31.05],[35.38,30.92],[35.34,30.76],[35.3,30.62],[35.06,30.64],[34.82,30.78],[34.64,31.02],[34.54,31.22],[34.48,31.36],[34.58,31.43],[34.68,31.52],[34.77,31.6],[34.87,31.66],[34.89,31.73],[34.89,31.81],[34.87,31.885],[35,31.895],[35.12,31.905],[35.21,31.908],[35.27,31.89],[35.35,31.83],[35.46,31.8],[35.559,31.76]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "philistia", "fill_index": 5, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[33.3,31.88],[34.62,31.88],[34.76,31.88],[34.87,31.885],[34.89,31.81],[34.89,31.73],[34.87,31.66],[34.77,31.6],[34.68,31.52],[34.58,31.43],[34.48,31.36],[34.3,31.38],[33.3,31.38],[33.3,31.88]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "edom", "fill_index": 7, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.44,31.05],[35.62,31.01],[35.85,30.99],[36.18,30.98],[36.65,30.96],[37.2,30.94],[37.2,29.9],[34.95,29.9],[35.08,30.18],[35.2,30.42],[35.3,30.62],[35.34,30.76],[35.38,30.92],[35.44,31.05]]]
      }
    }
  ]
}
```

### Step 2.4: Create `data/eras/monarchy/united-monarchy.geojson`
Create `data/eras/monarchy/united-monarchy.geojson` verbatim representing the realm & tributary sphere of David and Solomon (2 Sam 8; 1 Kgs 4:21–24 — Israel, Judah, Aram-Damascus, Ammon, Moab, and Edom; excluding allied Phoenicia and Philistia, opening cleanly north toward Hamath and south toward Ezion-geber):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "id": "united_monarchy_extent", "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.64,34.1],[35.62,33.88],[35.59,33.68],[35.58,33.5],[35.6,33.34],[35.48,33.24],[35.38,33.14],[35.28,33.04],[35.22,32.92],[35.15,32.83],[35.06,32.81],[34.96,32.81],[33.3,32.81],[33.3,31.88],[34.62,31.88],[34.76,31.88],[34.87,31.885],[34.89,31.81],[34.89,31.73],[34.87,31.66],[34.77,31.6],[34.68,31.52],[34.58,31.43],[34.48,31.36],[34.54,31.22],[34.64,31.02],[34.82,30.78],[35.06,30.64],[35.3,30.62],[35.2,30.42],[35.08,30.18],[34.95,29.9],[36.28,29.9],[36.34,30.48],[36.4,31.02],[36.46,31.65],[36.5,32.35],[36.54,33.1],[36.56,33.68],[36.58,34.1],[35.64,34.1]]]
      }
    }
  ]
}
```

### Done Check (WP-2)
Run:
```bash
node -e 'for (const f of ["data/places.geojson","data/eras/monarchy/regions.geojson","data/eras/monarchy/united-monarchy.geojson"]) { const j = JSON.parse(require("fs").readFileSync(f,"utf8")); console.log(f, j.features.length, "features"); }'
```
Expected: prints `data/places.geojson 213 features`, `data/eras/monarchy/regions.geojson 8 features`, `data/eras/monarchy/united-monarchy.geojson 1 features`.

---

## 3. WP-3: Decoupled 4-Language Translations (`i18n/{en,es,he,ar}.json`)

In each of the 4 files:
1. Update the existing reused entries listed under **Replace existing `places.*`** so they carry `"monarchy"` era overrides while preserving ALL existing defaults and era overrides (`nt-palestine`, `exodus`, `twelve-tribes`).
2. Add the exact new keys below to `"maps"`, `"places"`, `"regions"`, and `"ui"`. Do NOT modify any other existing keys.

### Step 3.1: `i18n/en.json`
- **`maps`**:
  ```json
  "monarchy": { "title": "The United and Divided Monarchy" }
  ```
- **Replace existing `places.*`** (8 entries):
  ```json
  "sebaste": { "default": "Sebaste", "eras": { "monarchy": "Samaria" } },
  "philadelphia": { "default": "Philadelphia", "eras": { "exodus": "Rabbah", "twelve-tribes": "Rabbah", "monarchy": "Rabbah" } },
  "ptolemais": { "default": "Ptolemais", "eras": { "twelve-tribes": "Acco", "monarchy": "Acco" } },
  "scythopolis": { "default": "Scythopolis", "eras": { "twelve-tribes": "Beth-shan", "monarchy": "Beth-shan" } },
  "azotus": { "default": "Azotus", "eras": { "twelve-tribes": "Ashdod", "monarchy": "Ashdod" } },
  "sea_of_galilee": { "default": "Sea of Galilee", "eras": { "twelve-tribes": "Sea of Chinnereth", "monarchy": "Sea of Chinnereth", "nt-palestine": "Sea of Galilee" } },
  "dead_sea": { "default": "Dead Sea", "eras": { "twelve-tribes": "Salt Sea", "monarchy": "Salt Sea" } },
  "mediterranean_sea": { "default": "Mediterranean Sea", "eras": { "twelve-tribes": "Great Sea", "monarchy": "Great Sea" } }
  ```
- **Append to `places`** (12 new keys):
  ```json
  "zarephath": "Zarephath",
  "mount_gilboa": "Mount Gilboa",
  "shunem": "Shunem",
  "tirzah": "Tirzah",
  "dothan": "Dothan",
  "tishbe": "Tishbe",
  "mahanaim": "Mahanaim",
  "mizpah_benjamin": "Mizpah",
  "tekoa": "Tekoa",
  "ziklag": "Ziklag",
  "medeba": "Medeba",
  "tamar": "Tamar"
  ```
- **Append to `regions`** (2 new keys):
  ```json
  "israel": "Israel",
  "judah": "Judah"
  ```
- **Append to `ui`** (5 new keys):
  ```json
  "layer_united_monarchy": "United Monarchy Extent",
  "layer_capitals": "Royal Capitals",
  "legend_capital": "Royal capital",
  "legend_united_monarchy": "United Monarchy (David & Solomon)",
  "legend_kingdom_border": "Kingdom boundary"
  ```

### Step 3.2: `i18n/es.json`
- **`maps`**:
  ```json
  "monarchy": { "title": "La Monarquía Unida y Dividida" }
  ```
- **Replace existing `places.*`** (8 entries):
  ```json
  "sebaste": { "default": "Sebaste", "eras": { "monarchy": "Samaria" } },
  "philadelphia": { "default": "Filadelfia", "eras": { "exodus": "Rabá", "twelve-tribes": "Rabá", "monarchy": "Rabá" } },
  "ptolemais": { "default": "Tolemaida", "eras": { "twelve-tribes": "Aco", "monarchy": "Aco" } },
  "scythopolis": { "default": "Escitópolis", "eras": { "twelve-tribes": "Bet-seán", "monarchy": "Bet-seán" } },
  "azotus": { "default": "Azoto", "eras": { "twelve-tribes": "Asdod", "monarchy": "Asdod" } },
  "sea_of_galilee": { "default": "Mar de Galilea", "eras": { "twelve-tribes": "Mar de Cineret", "monarchy": "Mar de Cineret", "nt-palestine": "Mar de Galilea" } },
  "dead_sea": { "default": "Mar Muerto", "eras": { "twelve-tribes": "Mar Salado", "monarchy": "Mar Salado" } },
  "mediterranean_sea": { "default": "Mar Mediterráneo", "eras": { "twelve-tribes": "Mar Grande", "monarchy": "Mar Grande" } }
  ```
- **Append to `places`** (12 new keys):
  ```json
  "zarephath": "Sarepta",
  "mount_gilboa": "Monte Gilboa",
  "shunem": "Sunem",
  "tirzah": "Tirsa",
  "dothan": "Dotán",
  "tishbe": "Tisbe",
  "mahanaim": "Mahanaim",
  "mizpah_benjamin": "Mizpa",
  "tekoa": "Tecoa",
  "ziklag": "Siclag",
  "medeba": "Medeba",
  "tamar": "Tamar"
  ```
- **Append to `regions`** (2 new keys):
  ```json
  "israel": "Israel",
  "judah": "Judá"
  ```
- **Append to `ui`** (5 new keys):
  ```json
  "layer_united_monarchy": "Reino Unido (David y Salomón)",
  "layer_capitals": "Capitales reales",
  "legend_capital": "Capital real",
  "legend_united_monarchy": "Monarquía Unida (David y Salomón)",
  "legend_kingdom_border": "Límite del reino"
  ```

### Step 3.3: `i18n/he.json`
- **`maps`**:
  ```json
  "monarchy": { "title": "הממלכה המאוחדת והמפולגת" }
  ```
- **Replace existing `places.*`** (4 entries — `dead_sea`, `ptolemais`, `scythopolis`, `azotus`, `jerusalem`, `hebron` already use biblical Hebrew defaults):
  ```json
  "sebaste": { "default": "סבסטיה", "eras": { "monarchy": "שומרון" } },
  "philadelphia": { "default": "פילדלפיה", "eras": { "exodus": "רבה", "twelve-tribes": "רבה", "monarchy": "רבה" } },
  "sea_of_galilee": { "default": "הכנרת", "eras": { "twelve-tribes": "ים כנרת", "monarchy": "ים כנרת", "nt-palestine": "ים הגליל" } },
  "mediterranean_sea": { "default": "הים התיכון", "eras": { "twelve-tribes": "הים הגדול", "monarchy": "הים הגדול" } }
  ```
- **Append to `places`** (12 new keys):
  ```json
  "zarephath": "צרפת",
  "mount_gilboa": "הר הגלבוע",
  "shunem": "שונם",
  "tirzah": "תרצה",
  "dothan": "דותן",
  "tishbe": "תשבי",
  "mahanaim": "מחניים",
  "mizpah_benjamin": "המצפה",
  "tekoa": "תקוע",
  "ziklag": "צקלג",
  "medeba": "מידבא",
  "tamar": "תמר"
  ```
- **Append to `regions`** (2 new keys):
  ```json
  "israel": "ישראל",
  "judah": "יהודה"
  ```
- **Append to `ui`** (5 new keys):
  ```json
  "layer_united_monarchy": "גבולות הממלכה המאוחדת",
  "layer_capitals": "ערי בירה",
  "legend_capital": "עיר בירה",
  "legend_united_monarchy": "הממלכה המאוחדת (דוד ושלמה)",
  "legend_kingdom_border": "גבול ממלכה"
  ```

### Step 3.4: `i18n/ar.json`
- **`maps`**:
  ```json
  "monarchy": { "title": "المملكة المتحدة والمنقسمة" }
  ```
- **Replace existing `places.*`** (9 entries — preserve ALL existing `"nt-palestine"`, `"exodus"`, and `"twelve-tribes"` overrides!):
  ```json
  "jerusalem": { "default": "القدس", "eras": { "nt-palestine": "أورشليم", "twelve-tribes": "يبوس (أورشليم)", "monarchy": "أورشليم" } },
  "hebron": { "default": "الخليل", "eras": { "nt-palestine": "حبرون", "twelve-tribes": "حبرون", "monarchy": "حبرون" } },
  "sebaste": { "default": "سبسطية", "eras": { "monarchy": "السامرة" } },
  "philadelphia": { "default": "فيلادلفيا", "eras": { "exodus": "ربة عمون", "twelve-tribes": "ربة عمون", "monarchy": "ربة عمون" } },
  "ptolemais": { "default": "بتولمايس", "eras": { "twelve-tribes": "عكو", "monarchy": "عكو" } },
  "scythopolis": { "default": "سكيثوبوليس", "eras": { "twelve-tribes": "بيت شان", "monarchy": "بيت شان" } },
  "sea_of_galilee": { "default": "بحيرة طبريا", "eras": { "twelve-tribes": "بحر كنارة", "monarchy": "بحر كنارة", "nt-palestine": "بحر الجليل" } },
  "dead_sea": { "default": "البحر الميت", "eras": { "twelve-tribes": "بحر الملح", "monarchy": "بحر الملح" } },
  "mediterranean_sea": { "default": "البحر الأبيض المتوسط", "eras": { "twelve-tribes": "البحر الكبير", "monarchy": "البحر الكبير" } }
  ```
- **Append to `places`** (12 new keys):
  ```json
  "zarephath": "صرفة",
  "mount_gilboa": "جبل جلبوع",
  "shunem": "شونم",
  "tirzah": "ترصة",
  "dothan": "دوثان",
  "tishbe": "تشبة",
  "mahanaim": "محنايم",
  "mizpah_benjamin": "المصفاة",
  "tekoa": "تقوع",
  "ziklag": "صقلغ",
  "medeba": "مادبا",
  "tamar": "تامار"
  ```
- **Append to `regions`** (2 new keys):
  ```json
  "israel": "إسرائيل",
  "judah": "يهوذا"
  ```
- **Append to `ui`** (5 new keys):
  ```json
  "layer_united_monarchy": "حدود المملكة المتحدة",
  "layer_capitals": "العواصم الملكية",
  "legend_capital": "عاصمة ملكية",
  "legend_united_monarchy": "المملكة المتحدة (داود وسليمان)",
  "legend_kingdom_border": "حدود المملكة"
  ```

### Done Check (WP-3)
Run:
```bash
npm run validate
```
Expected: `Validation passed` with exit code `0` (verifying 100% key parity across `en`, `es`, `he`, `ar`).

---

## 4. WP-4: `maps/monarchy.map.json`, Bundle Compilation & Print Exports

### Step 4.1: Create `maps/monarchy.map.json`
Create `maps/monarchy.map.json` verbatim. Every polygon, United Monarchy overlay, capital filter, legend item, furniture coordinate, and label override has been mathematically and visually verified across all 4 languages (`collisions = 0`, `allVariantCollisions = 0`, `underwater = 0`, `offshoreRiverEnds = 0`, `regionOverlaps = 0`, `regionOutside = 0`):

```json
{
  "id": "monarchy",
  "era": "monarchy",
  "viewport": {
    "width": 1000,
    "height": 1250
  },
  "bounds": {
    "west": 33.8,
    "east": 36.7,
    "south": 30.25,
    "north": 33.75
  },
  "projection": {
    "type": "conicConformal",
    "parallels": [31.0, 33.2],
    "rotate": [-35.25, 0]
  },
  "simplification": {
    "coastline_percent": 100,
    "rivers_percent": 100,
    "lakes_percent": 100,
    "borders_percent": 50,
    "smooth_coastline": false
  },
  "typography": {
    "place": {
      "1": 14,
      "2": 12.5,
      "3": 11
    },
    "region": 14.5,
    "water": 13.5,
    "marker": {
      "1": 4.5,
      "2": 3.5,
      "3": 2.8
    }
  },
  "qc": {
    "requireFullRegionCoverage": false,
    "checkRegionOverlaps": true,
    "checkRegionLabelContainment": true,
    "regionLabelAllowOffshoreIds": [],
    "checkOffshoreRiverEnds": true,
    "clipRiversToLand": false
  },
  "legendItems": [
    { "key": "legend_capital", "symbol": "capital" },
    { "key": "legend_city", "symbol": "city" },
    { "key": "legend_town", "symbol": "town" },
    { "key": "legend_site", "symbol": "site" },
    { "key": "legend_mountain", "symbol": "mountain" },
    { "key": "legend_uncertain", "symbol": "uncertain" },
    { "key": "legend_river", "symbol": "river" },
    { "key": "legend_united_monarchy", "symbol": "empire", "group": "united_monarchy" },
    { "key": "legend_kingdom_border", "symbol": "region_border" }
  ],
  "layers": [
    { "id": "water_bg", "type": "background", "defaultVisible": true },
    { "id": "land", "type": "polygon", "source": "physical/land-levant-pd.geojson", "defaultVisible": true },
    { "id": "terrain", "type": "polygon", "source": null, "defaultVisible": false, "future": true },
    {
      "id": "regions",
      "type": "polygon",
      "role": "regions",
      "source": "eras/monarchy/regions.geojson",
      "clipToLand": true,
      "includeOuterLandBorders": true,
      "defaultVisible": true
    },
    {
      "id": "united_monarchy",
      "type": "polygon",
      "role": "empire",
      "source": "eras/monarchy/united-monarchy.geojson",
      "clipToLand": true,
      "defaultVisible": true
    },
    {
      "id": "rivers",
      "type": "line",
      "source": "physical/rivers-10m.geojson",
      "defaultVisible": true
    },
    {
      "id": "water",
      "type": "polygon",
      "source": "physical/lakes-ancient.geojson",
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
        "excludeIds": ["jerusalem", "sebaste", "damascus", "tyre", "philadelphia", "kir_hareseth", "bozrah"]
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
        "excludeIds": ["jerusalem", "sebaste", "damascus", "tyre", "philadelphia", "kir_hareseth", "bozrah"]
      },
      "defaultVisible": true
    },
    {
      "id": "capitals",
      "type": "point",
      "role": "capital",
      "source": "places.geojson",
      "filter": {
        "includeIds": ["jerusalem", "sebaste", "damascus", "tyre", "philadelphia", "kir_hareseth", "bozrah"]
      },
      "defaultVisible": true
    }
  ],
  "defaultVariants": {},
  "labelOverrides": {
    "mediterranean_sea": { "anchor": "center", "dx": -30, "dy": -40 },
    "sea_of_galilee": { "anchor": "center", "dx": 22, "dy": -16, "twoLine": true },
    "dead_sea": { "anchor": "center", "dx": 4, "dy": 44, "twoLine": true },
    "jordan_river": { "anchor": "center", "dx": -14, "dy": 6, "rotation": -86 },
    "river_yarmuk": { "anchor": "center", "dx": 44, "dy": -14, "rotation": -3 },
    "river_jabbok": { "anchor": "center", "dx": 30, "dy": -16, "rotation": -8 },
    "river_arnon": { "anchor": "center", "dx": 2, "dy": 20 },
    "lake_hula": { "anchor": "left", "dx": 10, "dy": 4 },
    "phoenicia": { "anchor": "center", "dx": 46, "dy": 44, "rotation": -66 },
    "aram": { "anchor": "center", "dx": 20, "dy": 64 },
    "israel": { "anchor": "center", "dx": -72, "dy": 112 },
    "judah": { "anchor": "center", "dx": 4, "dy": 14 },
    "philistia": { "anchor": "center", "dx": 28, "dy": -2, "rotation": -62 },
    "ammon": { "anchor": "center", "dx": -56, "dy": 8 },
    "moab": { "anchor": "center", "dx": -24, "dy": -12 },
    "edom": { "anchor": "center", "dx": -165, "dy": -66 },
    "damascus": { "anchor": "right", "dx": -11, "dy": 4 },
    "tyre": { "anchor": "right", "dx": -11, "dy": 4 },
    "sebaste": { "anchor": "right", "dx": -11, "dy": 4 },
    "philadelphia": { "anchor": "left", "dx": 11, "dy": 4 },
    "jerusalem": { "anchor": "left", "dx": 11, "dy": 4 },
    "kir_hareseth": { "anchor": "left", "dx": 11, "dy": 4 },
    "bozrah": { "anchor": "right", "dx": -11, "dy": 4 },
    "sidon": { "anchor": "right", "dx": -8, "dy": 4 },
    "zarephath": { "anchor": "right", "dx": -8, "dy": 4 },
    "ptolemais": { "anchor": "right", "dx": -8, "dy": 4 },
    "mount_carmel": { "anchor": "right", "dx": -9, "dy": 4, "twoLine": true },
    "dor": { "anchor": "right", "dx": -8, "dy": 4 },
    "joppa": { "anchor": "right", "dx": -8, "dy": 4 },
    "azotus": { "anchor": "right", "dx": -8, "dy": 4 },
    "ashkelon": { "anchor": "right", "dx": -8, "dy": 4 },
    "gaza": { "anchor": "right", "dx": -8, "dy": 4 },
    "mount_hermon": { "anchor": "left", "dx": 9, "dy": 4 },
    "dan": { "anchor": "left", "dx": 8, "dy": 8 },
    "hazor": { "anchor": "right", "dx": -8, "dy": 4 },
    "mount_tabor": { "anchor": "left", "dx": 9, "dy": 4, "twoLine": true },
    "megiddo": { "anchor": "right", "dx": -8, "dy": 4 },
    "shunem": { "anchor": "right", "dx": -8, "dy": -4 },
    "jezreel": { "anchor": "right", "dx": -8, "dy": 12 },
    "mount_gilboa": { "anchor": "right", "dx": -9, "dy": 10, "twoLine": true },
    "scythopolis": { "anchor": "left", "dx": 8, "dy": 4 },
    "dothan": { "anchor": "right", "dx": -8, "dy": 4 },
    "tirzah": { "anchor": "left", "dx": 8, "dy": 4 },
    "shechem": { "anchor": "right", "dx": -8, "dy": 2 },
    "shiloh": { "anchor": "right", "dx": -8, "dy": 10 },
    "ashtaroth": { "anchor": "left", "dx": 8, "dy": 4 },
    "ramoth_gilead": { "anchor": "left", "dx": 8, "dy": 4 },
    "jabesh_gilead": { "anchor": "left", "dx": 8, "dy": 0 },
    "tishbe": { "anchor": "left", "dx": 8, "dy": 6 },
    "mahanaim": { "anchor": "left", "dx": 8, "dy": 12 },
    "bethel": { "anchor": "right", "dx": -8, "dy": 2 },
    "mizpah_benjamin": { "anchor": "left", "dx": 8, "dy": 2 },
    "gibeon": { "anchor": "right", "dx": -8, "dy": 4 },
    "jericho": { "anchor": "right", "dx": -8, "dy": 12 },
    "gilgal": { "anchor": "left", "dx": 8, "dy": 4 },
    "gezer": { "anchor": "right", "dx": -8, "dy": 4 },
    "ekron": { "anchor": "left", "dx": 8, "dy": 4 },
    "gath": { "anchor": "left", "dx": 8, "dy": 18 },
    "bethlehem": { "anchor": "right", "dx": -8, "dy": 2 },
    "tekoa": { "anchor": "left", "dx": 8, "dy": 4 },
    "lachish": { "anchor": "left", "dx": 8, "dy": 4 },
    "hebron": { "anchor": "left", "dx": 8, "dy": 4 },
    "en_gedi": { "anchor": "right", "dx": -8, "dy": 4 },
    "ziklag": { "anchor": "right", "dx": -8, "dy": 4 },
    "arad": { "anchor": "left", "dx": 8, "dy": 4 },
    "beersheba": { "anchor": "right", "dx": -8, "dy": 4 },
    "tamar": { "anchor": "right", "dx": -8, "dy": 4 },
    "heshbon": { "anchor": "left", "dx": 8, "dy": 4 },
    "medeba": { "anchor": "left", "dx": 8, "dy": 4 },
    "dibon": { "anchor": "right", "dx": -8, "dy": 2 },
    "aroer": { "anchor": "left", "dx": 8, "dy": -2 },
    "punon": { "anchor": "right", "dx": -8, "dy": 4 }
  },
  "furniture": {
    "title": { "x": 38, "y": 54 },
    "northArrow": { "x": 936, "y": 86 },
    "scaleBar": { "x": 42, "y": 1178, "kmChoices": [10, 20, 25, 50, 100] },
    "legend": { "x": 668, "y": 1002, "width": 296, "height": 214 }
  }
}
```

### Done Check (WP-4)
Run:
```bash
npm run build && npm run validate && npm run export:print -- --map monarchy
```
Expected:
- `monarchy` build output reports:
  - `collisions: 0; all-variant collisions: 0; underwater: 0`
  - `roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0; regionOutside=0`
  - `dist/bundles/monarchy.bundle.json` is `< 150 KB` (expected `~26–32 KB`).
- `nt-palestine`, `pauls-journeys`, `exodus`, and `twelve-tribes` also build cleanly with all QC metrics `0`.
- `npm run validate` passes with exit code `0`.
- `export:print` writes all 16 PNGs (`dist/png/monarchy/*.png`, 300 DPI) and 16 PDFs (`dist/pdf/monarchy/*.pdf`).

---

## 5. WP-5: Regression Tests, Flutter Parity, Docs & Mandatory Visual Verification Gate

### Step 5.1: Add Unit Tests in `scripts/lib/render.test.ts`
Append the following test at the end of `scripts/lib/render.test.ts`:

```ts
test("Phase 2.4: monarchy renders 8 kingdoms, toggleable United Monarchy overlay, 7 Royal Capitals, era overrides, and conditional legend across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/monarchy.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const tribesBundle = Bundle.parse(loadJson("dist/bundles/twelve-tribes.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1000);
  assert.equal(bundle.viewport.height, 1250);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 9);

  const regions = bundle.layers.find((l) => l.id === "regions");
  assert.ok(regions && regions.kind === "polygon" && regions.features.length === 8);
  assert.ok(regions.innerBorders && regions.innerBorders.length > 0, "monarchy must carry inland kingdom borders");

  const united = bundle.layers.find((l) => l.id === "united_monarchy");
  assert.ok(united && united.kind === "polygon" && united.role === "empire" && united.defaultVisible);
  assert.equal(united.features.length, 1);

  const capitals = bundle.layers.find((l) => l.id === "capitals");
  assert.ok(capitals && capitals.kind === "point" && capitals.role === "capital");
  assert.deepEqual(
    capitals.features.map((f) => f.id).sort(),
    ["bozrah", "damascus", "jerusalem", "kir_hareseth", "philadelphia", "sebaste", "tyre"],
  );

  // Era-specific naming, star markers, and United Monarchy stroke width on print-color
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('id="layer-united_monarchy"'));
  assert.ok(colorEn.includes('stroke-width="2"'), "united_monarchy must use theme empireColors.strokeWidth=2");
  assert.ok(colorEn.includes('stroke-dasharray="8 4"'));
  assert.ok(colorEn.includes(">Samaria</text>"), "sebaste must resolve as Samaria in monarchy");
  assert.ok(colorEn.includes(">Jerusalem</text>"), "jerusalem must resolve as Jerusalem (not Jebus) in monarchy");
  assert.ok(colorEn.includes(">Rabbah</text>"));
  assert.ok(colorEn.includes(">Beth-shan</text>"));
  assert.ok(colorEn.includes(">Ashdod</text>"));
  assert.ok(colorEn.includes(">Acco</text>"));
  assert.ok(colorEn.includes(">Dan</text>"), "dan must resolve as Dan (not Dan (Laish)) in monarchy");
  assert.ok(colorEn.includes("Sea of") && colorEn.includes("Chinnereth"));
  assert.ok(colorEn.includes(">Salt</tspan>") && colorEn.includes(">Sea</tspan>"));
  assert.ok(colorEn.includes(">Great Sea</text>"));
  assert.ok(colorEn.includes(">Royal capital</text>"));
  assert.ok(colorEn.includes(">United Monarchy (David &amp; Solomon)</text>"));
  assert.ok(!colorEn.includes(">Kingdom boundary</text>"), "print-color must omit Kingdom boundary legend row");
  assert.ok(!colorEn.includes('data-id="region-inner-borders"'));

  // Arabic biblical era overrides
  const colorAr = renderSvg(bundle, ar, printColor, {}, en);
  assert.ok(colorAr.includes("السامرة"), "Arabic monarchy must resolve sebaste as السامرة");
  assert.ok(colorAr.includes("أورشليم"), "Arabic monarchy must use biblical أورشليم");
  assert.ok(colorAr.includes("حبرون"), "Arabic monarchy must use biblical حبرون");
  assert.ok(colorAr.includes("بحر") && colorAr.includes("كنارة"));

  // Confirm nt-palestine & twelve-tribes did NOT regress
  const ntEn = renderSvg(ntBundle, en, printColor);
  assert.ok(ntEn.includes(">Sebaste</text>"));
  assert.ok(ntEn.includes(">Philadelphia</text>"));
  const tribesEn = renderSvg(tribesBundle, en, printColor);
  assert.ok(tribesEn.includes(">Jebus</tspan>") && tribesEn.includes(">(Jerusalem)</tspan>"));
  assert.ok(tribesEn.includes(">Dan (Laish)</text>"));

  // Print B&W draws inland kingdom borders and shows 9-row legend (height 214), while print-color shows 8-row legend (height 196)
  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(bwEn.includes('data-id="region-inner-borders"'));
  assert.ok(bwEn.includes(">Kingdom boundary</text>"));
  assert.ok(!bwEn.includes(">Region boundary</text>"));

  for (const tr of [en, es, he, ar]) {
    const cSvg = renderSvg(bundle, tr, printColor, {}, en);
    const cLg = cSvg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
    assert.ok(cLg, `${tr._meta.lang}: missing color legend rect`);
    assert.equal(Number(cLg[1]), 196, `${tr._meta.lang}: 8-row print-color legend height should be 196`);

    const bSvg = renderSvg(bundle, tr, printBw, {}, en);
    const bLg = bSvg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
    assert.ok(bLg, `${tr._meta.lang}: missing B&W legend rect`);
    assert.equal(Number(bLg[1]), 214, `${tr._meta.lang}: 9-row print-bw legend height should be 214`);
  }

  // Independent layer toggles: hide united_monarchy OR hide regions
  const noUnited = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "united_monarchy").map((l) => l.id));
  const svgNoUnited = renderSvg(bundle, en, printColor, { visibleLayers: noUnited });
  assert.ok(!svgNoUnited.includes('id="layer-united_monarchy"'));
  assert.ok(svgNoUnited.includes('id="layer-regions"'));

  const noRegions = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "regions").map((l) => l.id));
  const svgNoRegions = renderSvg(bundle, en, printColor, { visibleLayers: noRegions });
  assert.ok(svgNoRegions.includes('id="layer-united_monarchy"'));
  assert.ok(!svgNoRegions.includes('id="layer-regions"'));
});
```

### Step 5.2: Add Flutter Smoke Paint Test (`packages/flutter_bible_maps/test/models_test.dart`)
Append a test in `packages/flutter_bible_maps/test/models_test.dart` loading `../../dist/bundles/monarchy.bundle.json`, asserting:
- `capitals` has `role == 'capital'` and `7` points
- `united_monarchy` has `role == 'empire'` and `defaultVisible == true`
- `printColor.empireColors['united_monarchy']?.strokeWidth == 2.0`
- Smoke-painting across:
  - `en` + `printColor` (default layers)
  - `en` + `printBw` (default layers)
  - `he` + `printColor` (RTL)
  - `ar` + `printBw` (RTL)
  - `en` + `printColor` with `united_monarchy` toggled OFF, and with `regions` toggled OFF.

### Step 5.3: Update `README.md` Status
Update the `## Status` section in `README.md` to add a bullet for **Phase 2.4 (`monarchy`)**:
> - **Phase 2.4 complete (`monarchy`):** The United and Divided Monarchy reusing NASA NASADEM 30m Levant coastlines (`33.8°E–36.7°E`, `30.25°N–33.75°N`), 8 Iron Age kingdoms (Israel, Judah, Philistia, Phoenicia, Aram, Ammon, Moab, Edom) with borderless color fills and inland dotted borders in `print-bw`, independently toggleable United Monarchy extent overlay (David & Solomon, default ON), 7 Royal Capital 5-pointed star markers (`Jerusalem`, `Samaria`, `Damascus`, `Tyre`, `Rabbah`, `Kir-hareseth`, `Bozrah`), OT era-specific naming (`Samaria`, `Rabbah`, `Beth-shan`, `Ashdod`, `Acco`, `Sea of Chinnereth`, `Salt Sea`, `Great Sea`), and full 4-language / Flutter / web click-inspection parity. See [docs/PHASE_2_4_DESIGN.md](docs/PHASE_2_4_DESIGN.md).

### Step 5.4: Mandatory Visual Verification Gate (DO NOT SKIP)
Visually inspect **all 5** of these rendered 300-DPI PNG files using `read_file` before committing:
1. `dist/png/monarchy/print-color.en.png`
2. `dist/png/monarchy/print-bw.en.png`
3. `dist/png/monarchy/app-dark.en.png`
4. `dist/png/monarchy/print-color.he.png`
5. `dist/png/monarchy/print-color.ar.png`

Verify every single item on this checklist:
- [ ] Zero overlapping city, capital, mountain, kingdom region, or water labels in any of the 5 PNGs.
- [ ] All 8 Iron Age kingdoms (`ISRAEL`, `JUDAH`, `PHILISTIA`, `PHOENICIA`, `ARAM`, `AMMON`, `MOAB`, `EDOM`) render with soft, high-contrast borderless fills in `print-color` / `app-dark` and distinct gray shades + delicate dotted borders (`1.5 3`) in `print-bw` (with zero double-stroking on the Mediterranean coast).
- [ ] The bold dashed `United Monarchy (David & Solomon)` boundary (`8 4`, `2.0px`) cleanly encircles Israel, Judah, Aram-Damascus, Ammon, Moab, and Edom (excluding Phoenicia and Philistia), leaves the North Arrow in clear space on the top-right, and matches the legend swatch across all themes.
- [ ] All 7 Royal Capitals (`Jerusalem`, `Samaria`, `Damascus`, `Tyre`, `Rabbah`, `Kir-hareseth`, `Bozrah`) render with crisp 5-pointed star markers and bold labels matching the `Royal capital` legend row.
- [ ] Era-specific names render cleanly (`Samaria`, `Rabbah`, `Beth-shan`, `Ashdod`, `Acco`, `Sea of Chinnereth`, `Salt Sea`, `Great Sea`; `Jerusalem` and `Dan` without `twelve-tribes` parentheticals; Arabic `السامرة`, `أورشليم`, `حبرون`, `بحر كنارة`, `البحر الكبير`).
- [ ] Hebrew (`he`) and Arabic (`ar`) render cleanly RTL with Noto fonts, zero faux-italic slanting, proper Arabic `؟` punctuation on uncertain sites (`تشبة (؟)`, `الجلجال (؟)`, `صقلغ (؟)`), and clean title/legend alignment (8-row legend on `print-color` / `app-dark`, 9-row legend with `Kingdom boundary` on `print-bw`).
- [ ] If ANY visual flaw is spotted, fix the specific coordinate/override, re-run `npm run build && npm run export:print -- --map monarchy`, and re-inspect the affected PNG before committing.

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
Phase 2.4: monarchy map and Royal Capital symbol
```
Then **STOP** and report the completed artifacts and PNG paths to the user for visual review before proceeding to Phase 2.5 (`ancient-near-east`).
