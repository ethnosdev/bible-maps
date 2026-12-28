# Phase 2.3 Implementation Specification: `twelve-tribes` (The Twelve Tribes of Israel) & Cities of Refuge Symbol

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-5** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every code edit, coordinate array, polygon ring, color/fill index, translation entry, label override, QC check, and verification command is specified verbatim below.  
**Scope boundary:** This specification covers **Phase 2.3 (`twelve-tribes`)** plus the minimal backwards-compatible engine additions needed for the Cities of Refuge symbol (`role: "refuge"`), inland tribal frontiers in `print-bw` (`includeOuterLandBorders`), and theme-conditional `region_border` legend rows. Once WP-5 and the Mandatory Visual Verification Gate pass, commit cleanly and **stop** for user review before starting Phase 2.4 (`monarchy`).

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`). Every GeoJSON feature MUST carry an allowlisted `"source"` value (`"natural-earth-10m"`, `"nasadem-30m"`, `"wikidata-cc0"`, `"pd-pre1930"`, `"original-cc0"`).
2. **Zero New Dependencies:** Do not add any new packages to `package.json` or `packages/flutter_bible_maps/pubspec.yaml`.
3. **Zero Regressions on Existing Maps:** Do NOT modify `maps/nt-palestine.map.json`, `maps/pauls-journeys.map.json`, or `maps/exodus.map.json`, and do NOT regress their layout, legend, era names, or tests.
4. **File Size Budgets:** `dist/bundles/twelve-tribes.bundle.json` MUST be `< 150 KB` (expected `~36 KB`), and every `dist/svg/twelve-tribes/*.svg` MUST be `< 200 KB` (expected `~45–48 KB`).
5. **Cross-Platform Parity:** Every schema, layer-role, and legend addition (`role: "refuge"`, `"refuge"` legend symbol, theme-conditional `region_border` legend filtering) MUST be mirrored identically in `scripts/lib/render.ts`, `packages/flutter_bible_maps/`, and `docs/BUNDLE_FORMAT.md`.
6. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Cities of Refuge Marker (`role: "refuge"`), Inland Tribal Borders & Conditional Border Legend

### Why This Is Needed
`twelve-tribes` introduces three small, backwards-compatible atlas capabilities:
1. **Dedicated Cities of Refuge Symbol (`role: "refuge"` on a `point` layer):** Shared cities like `hebron` and `shechem` remain normal `"city"` features in `data/places.geojson` (so `nt-palestine`, `exodus`, and future `monarchy` render them as standard city dots), while `twelve-tribes` pulls the 6 Cities of Refuge (`kedesh`, `golan`, `shechem`, `ramoth_gilead`, `hebron`, `bezer` — Josh 20:7–8) into an independently toggleable `cities_of_refuge` point layer rendered with a study-Bible double-ring bullseye marker (composing cleanly with uncertain hollow styling for `golan` and `bezer`). Point/label layer filters also honor `includeIds` and `excludeIds` just like polygon/line layers.
2. **Inland Tribal Boundaries Without Double-Stroking Coastlines (`includeOuterLandBorders: true`):** Because `twelve-tribes` fills only the 12 Israelite tribal territories (14 polygons: East/West Manasseh, Dan South/North, Simeon enclave in Judah, plus the remaining 9 tribes) while leaving surrounding neighbors (Philistia, Phoenicia, Aram, Ammon, Moab) neutral parchment, plain `mapshaper -innerlines` would draw dotted borders between pairs of tribes but leave light-shaded perimeter tribes (like Naphtali, Gad, Dan, Simeon) unbordered against white parchment in `print-bw`. Setting `includeOuterLandBorders: true` erases the regions from land, merges them back, and runs `-innerlines` — producing crisp dotted boundaries along BOTH inter-tribal borders AND inland frontiers against neutral land while STILL excluding the Mediterranean coastline and outer map frame edges.
3. **Theme-Conditional `region_border` Legend Item:** Explicit `legendItems` entries with `symbol: "region_border"` (such as `legend_tribal_border` = `"Tribal boundary"`) should render ONLY when `theme.regions.stroke` is non-null and `innerBorders` is present (`print-bw`), and be omitted automatically on color themes (`print-color`, `app-light`, `app-dark`) where regions have soft borderless fills.

### Files to Edit
* `scripts/lib/schemas.ts`
* `scripts/build-bundles.ts`
* `scripts/lib/render.ts`
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `docs/BUNDLE_FORMAT.md`

### Step 1.1: Extend Schemas (`scripts/lib/schemas.ts`)
Make these exact 4 updates in `scripts/lib/schemas.ts`:

1. **Add `"refuge"` to `LayerRole` (~line 32):**
   ```ts
   export const LayerRole = z.enum(["regions", "empire", "route", "refuge"]);
   export type LayerRole = z.infer<typeof LayerRole>;
   ```

2. **Add `"refuge"` to `LegendItem.shape.symbol` (~line 35):**
   ```ts
   export const LegendItem = z
     .object({
       key: z.string(),
       symbol: z.enum([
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

3. **Add optional `includeOuterLandBorders` to `MapConfig.shape.layers` item schema (~line 83):**
   Right after `noInnerBorders: z.boolean().optional(),`, add:
   ```ts
           includeOuterLandBorders: z.boolean().optional(),
   ```

4. **Add optional `role` to the `"point"` layer variant of `Bundle.shape.layers` (~line 353):**
   Change:
   ```ts
        z.object({ id: z.string(), kind: z.literal("point"), defaultVisible: z.boolean(), features: z.array(PointFeature) }),
   ```
   to:
   ```ts
        z.object({ id: z.string(), kind: z.literal("point"), role: LayerRole.optional(), defaultVisible: z.boolean(), features: z.array(PointFeature) }),
   ```

### Step 1.2: Upgrade `scripts/build-bundles.ts`
Make these exact 4 updates in `scripts/build-bundles.ts`:

1. **Support `includeIds`/`excludeIds` and track `layerRole` on `PlaceItem` (~lines 319–351):**
   Update the `PlaceItem` interface and point/label collection loop to:
   ```ts
   interface PlaceItem {
     f: Feat;
     layerId: string;
     layerRole?: string;
     layerType: "point" | "label";
     x: number;
     y: number;
     importance: number;
     confidence: Confidence;
   }
   const items: PlaceItem[] = [];
   for (const layer of cfg.layers.filter((l) => l.type === "point" || l.type === "label")) {
     const flt = layer.filter ?? {};
     for (const f of places.features) {
       const p = f.properties;
       if (!inEra(f)) continue;
       if (flt.categories && !flt.categories.includes(p.category)) continue;
       if (flt.minImportance !== undefined && p.importance < flt.minImportance) continue;
       if (flt.maxImportance !== undefined && p.importance > flt.maxImportance) continue;
       if (flt.includeIds?.length && !flt.includeIds.includes(p.id)) continue;
       if (flt.excludeIds?.length && flt.excludeIds.includes(p.id)) continue;
       const [x, y] = project(f.geometry.coordinates as Pos);
       if (!inView(x, y)) continue;
       items.push({
         f,
         layerId: layer.id,
         layerRole: layer.role,
         layerType: layer.type as "point" | "label",
         x,
         y,
         importance: p.importance,
         confidence: p.confidence ?? "high",
       });
     }
   }
   ```

2. **Account for the outer bullseye ring radius in `markerBox` (~line 407):**
   Replace:
   ```ts
   const markerBox = (it: PlaceItem): Box => {
     const r = cfg.typography.marker[String(it.importance) as "1" | "2" | "3"] + 1.5;
     return { x0: it.x - r, y0: it.y - r, x1: it.x + r, y1: it.y + r };
   };
   ```
   with:
   ```ts
   const markerBox = (it: PlaceItem): Box => {
     const pad = it.layerRole === "refuge" ? 4.2 : 1.5;
     const r = cfg.typography.marker[String(it.importance) as "1" | "2" | "3"] + pad;
     return { x0: it.x - r, y0: it.y - r, x1: it.x + r, y1: it.y + r };
   };
   ```

3. **Support `layer.includeOuterLandBorders` when generating `innerBorders` (~line 830):**
   Replace:
   ```ts
      if (isRegionsLayer && !layer.noInnerBorders && fc.features.length > 1) {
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
   with:
   ```ts
      if (isRegionsLayer && !layer.noInnerBorders && fc.features.length > 1) {
        const ibOut =
          layer.includeOuterLandBorders && landFc.features.length > 0
            ? await ms(
                "-i regions.json land.json combine-files -erase regions target=land -merge-layers target=regions,land force -innerlines -o out.json format=geojson precision=0.0001",
                { "regions.json": JSON.stringify(fc), "land.json": JSON.stringify(landFc) },
              )
            : await ms(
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

4. **Emit optional `role` on point `bundleLayers` objects (~line 903):**
   Replace:
   ```ts
    bundleLayers.push({ id: layer.id, kind: layer.type, defaultVisible: layer.defaultVisible, features });
   ```
   with:
   ```ts
    const ptLayer: any = { id: layer.id, kind: layer.type, defaultVisible: layer.defaultVisible, features };
    if (layer.type === "point" && layer.role) ptLayer.role = layer.role;
    bundleLayers.push(ptLayer);
   ```

### Step 1.3: Upgrade `scripts/lib/render.ts`
Make these exact 3 updates in `scripts/lib/render.ts`:

1. **Render double-ring bullseye markers for `layer.role === "refuge"` (~line 395):**
   Inside `else if (layer.kind === "point")`, right before `if (f.category === "mountain")`, add the `layer.role === "refuge"` branch:
   ```ts
        let shape: string;
        if (layer.role === "refuge") {
          const outerR = Number((r + 2.6).toFixed(1));
          const innerR = Number(Math.max(1.8, r * 0.65).toFixed(1));
          const ringColor = hollow ? m.hollowStroke : m.fill;
          shape =
            `<circle cx="${r1(f.x)}" cy="${r1(f.y)}" r="${outerR}" fill="${m.hollowFill}" stroke="${ringColor}" stroke-width="1.4"/>` +
            (hollow
              ? `<circle cx="${r1(f.x)}" cy="${r1(f.y)}" r="${innerR}" fill="${m.hollowFill}" stroke="${m.hollowStroke}" stroke-width="1.2"/>`
              : `<circle cx="${r1(f.x)}" cy="${r1(f.y)}" r="${innerR}" fill="${m.fill}"/>`);
        } else if (f.category === "mountain") {
   ```

2. **Add `case "refuge":` to `drawLegendSym` (~line 486):**
   Right after `case "site":`, add:
   ```ts
        case "refuge":
          return (cx, cy) => {
            const outerR = Number((ty.marker["2"] + 2.6).toFixed(1));
            const innerR = Number(Math.max(1.8, ty.marker["2"] * 0.65).toFixed(1));
            return (
              `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="${theme.marker.hollowFill}" stroke="${theme.marker.fill}" stroke-width="1.4"/>` +
              `<circle cx="${cx}" cy="${cy}" r="${innerR}" fill="${theme.marker.fill}"/>`
            );
          };
   ```

3. **Filter explicit `region_border` legend entries on borderless themes (~lines 550–560):**
   Replace:
   ```ts
    const legendDefs = bundle.legendItems?.length ? [...bundle.legendItems] : defaultLegendDefs;
    const hasInnerBorders = bundle.layers.some((l) => l.kind === "polygon" && Boolean(l.innerBorders));
    if (
      theme.regions.stroke &&
      hasInnerBorders &&
      !legendDefs.some((d) => d.symbol === "region_border")
    ) {
      legendDefs.push({ key: "legend_region_border", symbol: "region_border" });
    }
   ```
   with:
   ```ts
    const hasInnerBorders = bundle.layers.some((l) => l.kind === "polygon" && Boolean(l.innerBorders));
    const showRegionBorders = Boolean(theme.regions.stroke) && hasInnerBorders;
    const rawLegendDefs = bundle.legendItems?.length ? [...bundle.legendItems] : defaultLegendDefs;
    const legendDefs = rawLegendDefs.filter((d) => d.symbol !== "region_border" || showRegionBorders);
    if (showRegionBorders && !legendDefs.some((d) => d.symbol === "region_border")) {
      legendDefs.push({ key: "legend_region_border", symbol: "region_border" });
    }
   ```

### Step 1.4: Mirror Exact Changes in Flutter (`packages/flutter_bible_maps/lib/src/bible_map_painter.dart`)
Make these exact 3 updates in `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`:

1. **Filter `region_border` in `_effectiveLegendItems` (~lines 21–39):**
   Replace `_effectiveLegendItems` with:
   ```dart
   List<BibleMapLegendItem> _effectiveLegendItems(
     BibleMapBundle bundle,
     BibleMapTheme theme,
   ) {
     final hasInnerBorders = bundle.layers.any(
       (l) => l.kind == BibleMapLayerKind.polygon && l.innerBorders != null,
     );
     final showRegionBorders = theme.regionStroke != null && hasInnerBorders;
     final raw = bundle.legendItems.isNotEmpty
         ? bundle.legendItems
         : _defaultLegendItems;
     final items = raw
         .where((i) => i.symbol != 'region_border' || showRegionBorders)
         .toList();
     if (showRegionBorders && !items.any((i) => i.symbol == 'region_border')) {
       items.add(const BibleMapLegendItem(
         key: 'legend_region_border',
         symbol: 'region_border',
       ));
     }
     return items;
   }
   ```

2. **Render double-ring bullseye markers for `layer.role == 'refuge'` in `_paintPoints` (~line 710):**
   Right before `if (f.category == 'mountain')`, add:
   ```dart
      if (layer.role == 'refuge') {
        final outerR = r + 2.6;
        final innerR = math.max(1.8, r * 0.65);
        final ringColor = hollow ? theme.markerHollowStroke : theme.markerFill;
        canvas.drawCircle(
          center,
          outerR,
          Paint()
            ..color = theme.markerHollowFill
            ..style = PaintingStyle.fill,
        );
        canvas.drawCircle(
          center,
          outerR,
          Paint()
            ..color = ringColor
            ..strokeWidth = 1.4
            ..style = PaintingStyle.stroke,
        );
        if (hollow) {
          canvas.drawCircle(
            center,
            innerR,
            Paint()
              ..color = theme.markerHollowFill
              ..style = PaintingStyle.fill,
          );
          canvas.drawCircle(
            center,
            innerR,
            Paint()
              ..color = theme.markerHollowStroke
              ..strokeWidth = 1.2
              ..style = PaintingStyle.stroke,
          );
        } else {
          canvas.drawCircle(
            center,
            innerR,
            Paint()
              ..color = theme.markerFill
              ..style = PaintingStyle.fill,
          );
        }
      } else if (f.category == 'mountain') {
   ```

3. **Add `case 'refuge':` in `_paintFurniture` `symbolDrawer` (~line 960):**
   Right after `case 'site':`, add:
   ```dart
        case 'refuge':
          return (cx, cy) {
            final c = Offset(cx, cy);
            final outerR = ty.markerRadius(2) + 2.6;
            final innerR = math.max(1.8, ty.markerRadius(2) * 0.65);
            canvas.drawCircle(c, outerR, Paint()..color = theme.markerHollowFill);
            canvas.drawCircle(
              c,
              outerR,
              Paint()
                ..color = theme.markerFill
                ..strokeWidth = 1.4
                ..style = PaintingStyle.stroke,
            );
            canvas.drawCircle(c, innerR, Paint()..color = theme.markerFill);
          };
   ```

### Step 1.5: Update `docs/BUNDLE_FORMAT.md`
Update `docs/BUNDLE_FORMAT.md`:
1. In the Root Object table `legendItems` description, add `"refuge"` to the list of supported `symbol` values and note that explicit `symbol: "region_border"` entries are shown only when `theme.regions.stroke` is non-null and `innerBorders` is present.
2. Under **Layer Kinds -> 2. `polygon`**, update `innerBorders` to note that when a map config sets `includeOuterLandBorders: true` (for partial-coverage region maps like `twelve-tribes`), `innerBorders` also includes inland frontiers against neutral land while still omitting coastlines and outer map frame edges.
3. Under **Layer Kinds -> 4. `point`**, add a bullet for optional `role`: `"refuge"` (renders a double-ring bullseye marker for Cities of Refuge, composing with hollow styling when `confidence` is uncertain).

### Done Check (WP-1)
Run:
```bash
npm run typecheck && npm run build && npm run validate && npm test && npm run build:web
```
If Flutter SDK is available, also run:
```bash
cd packages/flutter_bible_maps && flutter analyze && flutter test
```
Expected: `nt-palestine`, `pauls-journeys`, and `exodus` compile cleanly with all QC metrics `0`, `Validation passed`, and all existing TypeScript & Flutter tests pass.

---

## 2. WP-2: Canonical `twelve-tribes` Data (`data/places.geojson` & `data/eras/twelve-tribes/regions.geojson`)

### Step 2.1: Reuse 33 Existing Features in `data/places.geojson`
Add `"twelve-tribes"` to the `"eras"` array of ONLY these 33 existing features in `data/places.geojson` (do NOT change their coordinates, categories, or other properties):

*Settlements & mountains (22):*
1. `jerusalem`
2. `bethlehem`
3. `hebron`
4. `beersheba`
5. `arad`
6. `jericho`
7. `gaza`
8. `ashkelon`
9. `azotus`
10. `joppa`
11. `scythopolis`
12. `ptolemais`
13. `tyre`
14. `sidon`
15. `damascus`
16. `philadelphia`
17. `heshbon`
18. `dibon`
19. `mount_nebo`
20. `mount_tabor`
21. `mount_hermon`
22. `mount_carmel`

*Water labels (8):*
23. `mediterranean_sea`
24. `sea_of_galilee`
25. `dead_sea`
26. `jordan_river`
27. `river_yarmuk`
28. `river_jabbok`
29. `river_arnon`
30. `lake_hula`

*Neighboring region labels (3):*
31. `phoenicia`
32. `ammon`
33. `moab`

### Step 2.2: Append 43 New Features to `data/places.geojson`
Append these exact 43 features (5 new Cities of Refuge + 22 settlements/sites + 14 tribal region labels + 2 neighboring region labels) to the `"features"` array of `data/places.geojson`. Every settlement/site coordinate has been mathematically verified on NASADEM land (`underwater = 0`):

```json
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.2819, 32.2136] },
      "properties": { "id": "shechem", "wikidata_qid": "Q468478", "category": "city", "importance": 1, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell Balata; City of Refuge and covenant renewal center (Josh 20:7; 24:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.5336, 33.1114] },
      "properties": { "id": "kedesh", "wikidata_qid": "Q1638063", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Kedesh in Naphtali; City of Refuge (Josh 20:7)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.915, 32.81] },
      "properties": { "id": "golan", "wikidata_qid": "Q5578340", "category": "town", "importance": 2, "eras": ["twelve-tribes"], "confidence": "disputed", "source": "original-cc0", "notes": "City of Refuge in Bashan / East Manasseh (Josh 20:8); traditionally Sahm el-Jaulan." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.002, 32.559] },
      "properties": { "id": "ramoth_gilead", "wikidata_qid": "Q2359337", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "wikidata-cc0", "notes": "City of Refuge in Gad (Josh 20:8); commonly Tell er-Rumeith / Ar-Ramtha." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.89, 31.62] },
      "properties": { "id": "bezer", "wikidata_qid": "Q4900368", "category": "town", "importance": 2, "eras": ["twelve-tribes"], "confidence": "disputed", "source": "original-cc0", "notes": "City of Refuge in Reuben (Josh 20:8); often associated with Umm el-Amad." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.6522, 33.2489] },
      "properties": { "id": "dan", "wikidata_qid": "Q1132920", "category": "city", "importance": 1, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Dan (formerly Laish); northern Danite city (Josh 19:47; Judg 18:29)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.5689, 33.0169] },
      "properties": { "id": "hazor", "wikidata_qid": "Q631196", "category": "city", "importance": 1, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Hazor; foremost northern Canaanite kingdom (Josh 11:10)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.1844, 32.5853] },
      "properties": { "id": "megiddo", "wikidata_qid": "Q208064", "category": "city", "importance": 1, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Megiddo; strategic Jezreel Valley fortress (Josh 12:21; Judg 1:27)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.9167, 32.6167] },
      "properties": { "id": "dor", "wikidata_qid": "Q1243554", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Dor; coastal city allotted to Manasseh (Josh 17:11)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.2211, 32.5214] },
      "properties": { "id": "taanach", "wikidata_qid": "Q1638036", "category": "town", "importance": 3, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Canaanite town in the Jezreel Valley (Josh 17:11; Judg 5:19)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.3278, 32.5578] },
      "properties": { "id": "jezreel", "wikidata_qid": "Q1542392", "category": "town", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Town in Issachar overlooking the Jezreel Valley (Josh 19:18)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.0028, 32.8167] },
      "properties": { "id": "ashtaroth", "wikidata_qid": "Q2866664", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Ashtara; royal city of Og in Bashan / East Manasseh (Josh 13:31)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.1028, 32.6189] },
      "properties": { "id": "edrei", "wikidata_qid": "Q466524", "category": "city", "importance": 3, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Modern Daraa; southern Bashan royal city in East Manasseh (Josh 13:31)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.645, 32.405] },
      "properties": { "id": "jabesh_gilead", "wikidata_qid": "Q1676818", "category": "town", "importance": 3, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0", "notes": "Town in Gilead (Judg 21:8); associated with Tell Abu al-Kharaz / Tell el-Maqlub." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.2897, 32.0558] },
      "properties": { "id": "shiloh", "wikidata_qid": "Q1132934", "category": "site", "importance": 1, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tabernacle and tribal land-allotment center in Ephraim (Josh 18:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.2217, 31.9306] },
      "properties": { "id": "bethel", "wikidata_qid": "Q831215", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Beitin; border of Ephraim and Benjamin (Josh 18:13; Judg 1:22)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.2611, 31.9169] },
      "properties": { "id": "ai", "wikidata_qid": "Q403018", "category": "site", "importance": 3, "eras": ["twelve-tribes"], "confidence": "disputed", "source": "wikidata-cc0", "notes": "Conquest site east of Bethel (Josh 7–8); Et-Tell vs. Khirbet el-Maqatir debated." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.505, 31.868] },
      "properties": { "id": "gilgal", "wikidata_qid": "Q676524", "category": "site", "importance": 2, "eras": ["twelve-tribes"], "confidence": "disputed", "source": "original-cc0", "notes": "First Israelite camp west of the Jordan near Jericho (Josh 4:19)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.1856, 31.8489] },
      "properties": { "id": "gibeon", "wikidata_qid": "Q1140844", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "El-Jib; Hivite city in Benjamin (Josh 9–10)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.9189, 31.8592] },
      "properties": { "id": "gezer", "wikidata_qid": "Q500368", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Gezer; Ephraim-Dan border fortress (Josh 16:3, 10)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.8506, 31.7781] },
      "properties": { "id": "ekron", "wikidata_qid": "Q1139879", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Miqne; northernmost city of the Philistine pentapolis (Josh 13:3)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.8472, 31.6997] },
      "properties": { "id": "gath", "wikidata_qid": "Q912340", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tell es-Safi; Philistine pentapolis city (Josh 13:3)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.8492, 31.565] },
      "properties": { "id": "lachish", "wikidata_qid": "Q582297", "category": "city", "importance": 2, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Tel Lachish; major Shephelah city in Judah (Josh 10:31)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.9711, 31.4186] },
      "properties": { "id": "debir", "wikidata_qid": "Q1181563", "category": "town", "importance": 3, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "wikidata-cc0", "notes": "Khirbet Rabud; southern Judean hill town (Josh 15:15)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.3886, 31.4619] },
      "properties": { "id": "en_gedi", "wikidata_qid": "Q206530", "category": "site", "importance": 3, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Oasis on the western shore of the Salt Sea in Judah (Josh 15:62)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.6194, 32.1969] },
      "properties": { "id": "succoth_gilead", "wikidata_qid": "Q2363242", "category": "town", "importance": 3, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "wikidata-cc0", "notes": "Tell Deir Alla; Jordan Valley town in Gad near the Jabbok (Josh 13:27; Judg 8:5)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.8225, 31.4675] },
      "properties": { "id": "aroer", "wikidata_qid": "Q698207", "category": "town", "importance": 3, "eras": ["twelve-tribes"], "confidence": "high", "source": "wikidata-cc0", "notes": "Khirbet Ara'ir; town on the rim of the Arnon marking Reuben's southern border (Josh 13:16)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.24, 33.04] },
      "properties": { "id": "tribe_asher", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.46, 32.88] },
      "properties": { "id": "tribe_naphtali", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.24, 32.74] },
      "properties": { "id": "tribe_zebulun", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.44, 32.6] },
      "properties": { "id": "tribe_issachar", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.15, 32.38] },
      "properties": { "id": "tribe_manasseh_west", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.92, 33.02] },
      "properties": { "id": "tribe_manasseh_east", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.12, 32.08] },
      "properties": { "id": "tribe_ephraim", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.92, 31.95] },
      "properties": { "id": "tribe_dan", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.67, 33.3] },
      "properties": { "id": "tribe_dan_north", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.33, 31.86] },
      "properties": { "id": "tribe_benjamin", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.16, 31.48] },
      "properties": { "id": "tribe_judah", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.74, 31.18] },
      "properties": { "id": "tribe_simeon", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.8, 32.3] },
      "properties": { "id": "tribe_gad", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.75, 31.66] },
      "properties": { "id": "tribe_reuben", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.62, 31.62] },
      "properties": { "id": "philistia", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.22, 33.28] },
      "properties": { "id": "aram", "category": "region_label", "importance": 1, "eras": ["twelve-tribes"], "confidence": "moderate", "source": "original-cc0" }
    }
```

### Step 2.3: Create `data/eras/twelve-tribes/regions.geojson`
Create `data/eras/twelve-tribes/regions.geojson` verbatim with these 14 mathematically verified, topologically shared-edge tribal polygons (East & West Manasseh share `fill_index: 4`, Dan South & North share `fill_index: 7`, Simeon sits cleanly in southwestern Judah with `fill_index: 9`, zero adjacent color collisions, `regionOverlaps = 0`, `regionOutside = 0`):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "id": "tribe_dan_north", "fill_index": 7, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.57,33.3],[35.66,33.35],[35.75,33.35],[35.74,33.29],[35.6939,33.2472],[35.67,33.232],[35.644,33.205],[35.624,33.165],[35.58,33.22],[35.57,33.3]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_asher", "fill_index": 0, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.9,32.74],[34.9,33.15],[35.16,33.2],[35.28,33.24],[35.42,33.25],[35.38,33.14],[35.36,33.02],[35.34,32.9],[35.32,32.84],[35.22,32.83],[35.14,32.81],[35.1,32.75],[35.125,32.725],[35.06,32.74],[34.9,32.74]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_naphtali", "fill_index": 1, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.42,33.25],[35.5,33.3],[35.57,33.3],[35.58,33.22],[35.624,33.165],[35.614,33.125],[35.61,33.088],[35.61,33.05],[35.618,33.015],[35.621,32.98],[35.616,32.945],[35.61,32.915],[35.605,32.888],[35.578,32.724],[35.574,32.705],[35.565,32.68],[35.48,32.69],[35.3929,32.6863],[35.39,32.72],[35.36,32.78],[35.32,32.84],[35.34,32.9],[35.36,33.02],[35.38,33.14],[35.42,33.25]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_zebulun", "fill_index": 3, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.32,32.84],[35.22,32.83],[35.14,32.81],[35.1,32.75],[35.125,32.725],[35.16,32.678],[35.205,32.648],[35.245,32.605],[35.31,32.645],[35.3929,32.6863],[35.39,32.72],[35.36,32.78],[35.32,32.84]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_issachar", "fill_index": 2, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.3929,32.6863],[35.48,32.69],[35.565,32.68],[35.568,32.655],[35.566,32.636],[35.572,32.605],[35.568,32.57],[35.562,32.535],[35.568,32.5],[35.45,32.51],[35.35,32.5],[35.27,32.54],[35.245,32.605],[35.31,32.645],[35.3929,32.6863]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_manasseh_west", "fill_index": 4, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.9,32.74],[35.06,32.74],[35.125,32.725],[35.16,32.678],[35.205,32.648],[35.245,32.605],[35.27,32.54],[35.35,32.5],[35.45,32.51],[35.568,32.5],[35.562,32.465],[35.554,32.435],[35.558,32.405],[35.56,32.37],[35.556,32.33],[35.562,32.29],[35.564,32.245],[35.556,32.195],[35.39,32.21],[35.26,32.215],[35.12,32.21],[34.96,32.22],[34.7,32.22],[34.7,32.74],[34.9,32.74]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_manasseh_east", "fill_index": 4, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.75,33.35],[35.95,33.32],[36.12,33.2],[36.24,32.98],[36.26,32.76],[36.22,32.56],[36.08,32.58],[35.92,32.58],[35.74,32.49],[35.562,32.465],[35.568,32.5],[35.562,32.535],[35.568,32.57],[35.572,32.605],[35.566,32.636],[35.568,32.655],[35.565,32.68],[35.574,32.705],[35.578,32.724],[35.605,32.888],[35.61,32.915],[35.616,32.945],[35.621,32.98],[35.618,33.015],[35.61,33.05],[35.61,33.088],[35.614,33.125],[35.624,33.165],[35.644,33.205],[35.67,33.232],[35.6939,33.2472],[35.74,33.29],[35.75,33.35]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_ephraim", "fill_index": 5, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.7,32.22],[34.96,32.22],[35.12,32.21],[35.26,32.215],[35.39,32.21],[35.556,32.195],[35.55,32.155],[35.548,32.128],[35.536,32.085],[35.528,32.04],[35.534,31.99],[35.542,31.945],[35.39,31.95],[35.26,31.94],[35.18,31.945],[35.05,31.97],[34.94,32.04],[34.82,32.09],[34.65,32.11],[34.65,32.22],[34.7,32.22]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_dan", "fill_index": 7, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.65,32.11],[34.82,32.09],[34.94,32.04],[35.05,31.97],[35.07,31.89],[35.06,31.81],[34.96,31.8],[34.86,31.81],[34.76,31.88],[34.65,31.98],[34.65,32.11]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_benjamin", "fill_index": 2, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.05,31.97],[35.18,31.945],[35.26,31.94],[35.39,31.95],[35.542,31.945],[35.536,31.9],[35.542,31.86],[35.54,31.835],[35.548,31.795],[35.559,31.76],[35.38,31.77],[35.24,31.775],[35.16,31.785],[35.06,31.81],[35.07,31.89],[35.05,31.97]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_judah", "fill_index": 6, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.86,31.81],[34.96,31.8],[35.06,31.81],[35.16,31.785],[35.24,31.775],[35.38,31.77],[35.559,31.76],[35.485,31.59],[35.475,31.468],[35.42,31.34],[35.412,31.265],[35.425,31.18],[35.45,31.095],[35.34,30.97],[35.12,30.94],[34.88,30.98],[34.96,31.07],[35.02,31.18],[35.02,31.3],[34.94,31.37],[34.8,31.41],[34.66,31.4],[34.56,31.34],[34.68,31.48],[34.76,31.59],[34.88,31.68],[34.91,31.76],[34.86,31.81]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_simeon", "fill_index": 9, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.56,31.34],[34.66,31.4],[34.8,31.41],[34.94,31.37],[35.02,31.3],[35.02,31.18],[34.96,31.07],[34.88,30.98],[34.68,30.97],[34.48,31.04],[34.44,31.18],[34.56,31.34]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_gad", "fill_index": 3, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.562,32.465],[35.74,32.49],[35.92,32.58],[36.08,32.58],[36.22,32.56],[36.14,32.36],[36.02,32.22],[35.88,32.14],[35.84,32.02],[35.88,31.9],[35.92,31.81],[35.8,31.83],[35.68,31.84],[35.54,31.835],[35.542,31.86],[35.536,31.9],[35.542,31.945],[35.534,31.99],[35.528,32.04],[35.536,32.085],[35.548,32.128],[35.55,32.155],[35.556,32.195],[35.564,32.245],[35.562,32.29],[35.556,32.33],[35.56,32.37],[35.558,32.405],[35.554,32.435],[35.562,32.465]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "tribe_reuben", "fill_index": 8, "confidence": "moderate", "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.54,31.835],[35.68,31.84],[35.8,31.83],[35.92,31.81],[36.02,31.7],[36.04,31.56],[36.02,31.43],[35.97,31.448],[35.89,31.468],[35.8,31.462],[35.72,31.472],[35.64,31.462],[35.568,31.468],[35.475,31.468],[35.485,31.59],[35.559,31.76],[35.548,31.795],[35.54,31.835]]]
      }
    }
  ]
}
```

### Done Check (WP-2)
Run:
```bash
node -e 'for (const f of ["data/places.geojson","data/eras/twelve-tribes/regions.geojson"]) { const j = JSON.parse(require("fs").readFileSync(f,"utf8")); console.log(f, j.features.length, "features"); }'
```
Expected: prints `data/places.geojson 199 features` and `data/eras/twelve-tribes/regions.geojson 14 features`.

---

## 3. WP-3: Decoupled 4-Language Translations (`i18n/{en,es,he,ar}.json`)

In each of the 4 files:
1. Update the existing reused entries listed under **Replace existing `places.*`** so they carry `"twelve-tribes"` era overrides while preserving ALL existing default and era overrides (note: `sea_of_galilee` already has its `"twelve-tribes"` override in all 4 files — leave it untouched!).
2. Add the exact new keys below to `"maps"`, `"places"`, `"regions"`, and `"ui"`. Do NOT modify any other existing keys.

### Step 3.1: `i18n/en.json`
- **`maps`**:
  ```json
  "twelve-tribes": { "title": "The Twelve Tribes of Israel" }
  ```
- **Replace existing `places.*`** (7 entries):
  ```json
  "jerusalem": { "default": "Jerusalem", "eras": { "twelve-tribes": "Jebus (Jerusalem)" } },
  "dead_sea": { "default": "Dead Sea", "eras": { "twelve-tribes": "Salt Sea" } },
  "mediterranean_sea": { "default": "Mediterranean Sea", "eras": { "twelve-tribes": "Great Sea" } },
  "scythopolis": { "default": "Scythopolis", "eras": { "twelve-tribes": "Beth-shan" } },
  "azotus": { "default": "Azotus", "eras": { "twelve-tribes": "Ashdod" } },
  "ptolemais": { "default": "Ptolemais", "eras": { "twelve-tribes": "Acco" } },
  "philadelphia": { "default": "Philadelphia", "eras": { "exodus": "Rabbah", "twelve-tribes": "Rabbah" } }
  ```
- **Append to `places`** (27 new keys):
  ```json
  "shechem": "Shechem",
  "kedesh": "Kedesh",
  "golan": "Golan",
  "ramoth_gilead": "Ramoth-gilead",
  "bezer": "Bezer",
  "dan": { "default": "Dan", "eras": { "twelve-tribes": "Dan (Laish)" } },
  "hazor": "Hazor",
  "megiddo": "Megiddo",
  "dor": "Dor",
  "taanach": "Taanach",
  "jezreel": "Jezreel",
  "ashtaroth": "Ashtaroth",
  "edrei": "Edrei",
  "jabesh_gilead": "Jabesh-gilead",
  "shiloh": "Shiloh",
  "bethel": "Bethel",
  "ai": "Ai",
  "gilgal": "Gilgal",
  "gibeon": "Gibeon",
  "gezer": "Gezer",
  "ekron": "Ekron",
  "gath": "Gath",
  "lachish": "Lachish",
  "debir": "Debir",
  "en_gedi": "En-gedi",
  "succoth_gilead": "Succoth",
  "aroer": "Aroer"
  ```
- **Append to `regions`** (16 new keys):
  ```json
  "tribe_asher": "Asher",
  "tribe_naphtali": "Naphtali",
  "tribe_zebulun": "Zebulun",
  "tribe_issachar": "Issachar",
  "tribe_manasseh_west": "Manasseh",
  "tribe_manasseh_east": "Manasseh",
  "tribe_ephraim": "Ephraim",
  "tribe_dan": "Dan",
  "tribe_dan_north": "Dan",
  "tribe_benjamin": "Benjamin",
  "tribe_judah": "Judah",
  "tribe_simeon": "Simeon",
  "tribe_gad": "Gad",
  "tribe_reuben": "Reuben",
  "philistia": "Philistia",
  "aram": "Aram"
  ```
- **Append to `ui`** (3 new keys):
  ```json
  "layer_cities_of_refuge": "Cities of Refuge",
  "legend_refuge": "City of Refuge",
  "legend_tribal_border": "Tribal boundary"
  ```

### Step 3.2: `i18n/es.json`
- **`maps`**:
  ```json
  "twelve-tribes": { "title": "Las Doce Tribus de Israel" }
  ```
- **Replace existing `places.*`** (7 entries):
  ```json
  "jerusalem": { "default": "Jerusalén", "eras": { "twelve-tribes": "Jebús (Jerusalén)" } },
  "dead_sea": { "default": "Mar Muerto", "eras": { "twelve-tribes": "Mar Salado" } },
  "mediterranean_sea": { "default": "Mar Mediterráneo", "eras": { "twelve-tribes": "Mar Grande" } },
  "scythopolis": { "default": "Escitópolis", "eras": { "twelve-tribes": "Bet-seán" } },
  "azotus": { "default": "Azoto", "eras": { "twelve-tribes": "Asdod" } },
  "ptolemais": { "default": "Tolemaida", "eras": { "twelve-tribes": "Aco" } },
  "philadelphia": { "default": "Filadelfia", "eras": { "exodus": "Rabá", "twelve-tribes": "Rabá" } }
  ```
- **Append to `places`** (27 new keys):
  ```json
  "shechem": "Siquem",
  "kedesh": "Cedes",
  "golan": "Golán",
  "ramoth_gilead": "Ramot de Galaad",
  "bezer": "Beser",
  "dan": { "default": "Dan", "eras": { "twelve-tribes": "Dan (Lais)" } },
  "hazor": "Hazor",
  "megiddo": "Meguido",
  "dor": "Dor",
  "taanach": "Taanac",
  "jezreel": "Jezreel",
  "ashtaroth": "Astarot",
  "edrei": "Edrei",
  "jabesh_gilead": "Jabes de Galaad",
  "shiloh": "Silo",
  "bethel": "Betel",
  "ai": "Hai",
  "gilgal": "Gilgal",
  "gibeon": "Gabaón",
  "gezer": "Gezer",
  "ekron": "Ecrón",
  "gath": "Gat",
  "lachish": "Laquis",
  "debir": "Debir",
  "en_gedi": "En-gadi",
  "succoth_gilead": "Sucot",
  "aroer": "Aroer"
  ```
- **Append to `regions`** (16 new keys):
  ```json
  "tribe_asher": "Aser",
  "tribe_naphtali": "Neftalí",
  "tribe_zebulun": "Zabulón",
  "tribe_issachar": "Isacar",
  "tribe_manasseh_west": "Manasés",
  "tribe_manasseh_east": "Manasés",
  "tribe_ephraim": "Efraín",
  "tribe_dan": "Dan",
  "tribe_dan_north": "Dan",
  "tribe_benjamin": "Benjamín",
  "tribe_judah": "Judá",
  "tribe_simeon": "Simeón",
  "tribe_gad": "Gad",
  "tribe_reuben": "Rubén",
  "philistia": "Filistea",
  "aram": "Aram"
  ```
- **Append to `ui`** (3 new keys):
  ```json
  "layer_cities_of_refuge": "Ciudades de refugio",
  "legend_refuge": "Ciudad de refugio",
  "legend_tribal_border": "Límite tribal"
  ```

### Step 3.3: `i18n/he.json`
- **`maps`**:
  ```json
  "twelve-tribes": { "title": "נחלות שנים עשר שבטי ישראל" }
  ```
- **Replace existing `places.*`** (3 entries — `dead_sea`, `scythopolis`, `azotus`, and `ptolemais` already use biblical Hebrew `ים המלח`, `בית שאן`, `אשדוד`, `עכו`):
  ```json
  "jerusalem": { "default": "ירושלים", "eras": { "twelve-tribes": "יבוס (ירושלים)" } },
  "mediterranean_sea": { "default": "הים התיכון", "eras": { "twelve-tribes": "הים הגדול" } },
  "philadelphia": { "default": "פילדלפיה", "eras": { "exodus": "רבה", "twelve-tribes": "רבה" } }
  ```
- **Append to `places`** (27 new keys):
  ```json
  "shechem": "שכם",
  "kedesh": "קדש",
  "golan": "גולן",
  "ramoth_gilead": "רמות גלעד",
  "bezer": "בצר",
  "dan": { "default": "דן", "eras": { "twelve-tribes": "דן (ליש)" } },
  "hazor": "חצור",
  "megiddo": "מגידו",
  "dor": "דור",
  "taanach": "תענך",
  "jezreel": "יזרעאל",
  "ashtaroth": "עשתרות",
  "edrei": "אדרעי",
  "jabesh_gilead": "יבש גלעד",
  "shiloh": "שילה",
  "bethel": "בית אל",
  "ai": "העי",
  "gilgal": "גלגל",
  "gibeon": "גבעון",
  "gezer": "גזר",
  "ekron": "עקרון",
  "gath": "גת",
  "lachish": "לכיש",
  "debir": "דביר",
  "en_gedi": "עין גדי",
  "succoth_gilead": "סוכות",
  "aroer": "ערוער"
  ```
- **Append to `regions`** (16 new keys):
  ```json
  "tribe_asher": "אשר",
  "tribe_naphtali": "נפתלי",
  "tribe_zebulun": "זבולון",
  "tribe_issachar": "יששכר",
  "tribe_manasseh_west": "מנשה",
  "tribe_manasseh_east": "מנשה",
  "tribe_ephraim": "אפרים",
  "tribe_dan": "דן",
  "tribe_dan_north": "דן",
  "tribe_benjamin": "בנימין",
  "tribe_judah": "יהודה",
  "tribe_simeon": "שמעון",
  "tribe_gad": "גד",
  "tribe_reuben": "ראובן",
  "philistia": "פלשת",
  "aram": "ארם"
  ```
- **Append to `ui`** (3 new keys):
  ```json
  "layer_cities_of_refuge": "ערי מקלט",
  "legend_refuge": "עיר מקלט",
  "legend_tribal_border": "גבול שבטי"
  ```

### Step 3.4: `i18n/ar.json`
- **`maps`**:
  ```json
  "twelve-tribes": { "title": "أسباط إسرائيل الاثنا عشر" }
  ```
- **Replace existing `places.*`** (7 entries — preserve existing `"nt-palestine"` and `"exodus"` overrides!):
  ```json
  "jerusalem": { "default": "القدس", "eras": { "nt-palestine": "أورشليم", "twelve-tribes": "يبوس (أورشليم)" } },
  "hebron": { "default": "الخليل", "eras": { "nt-palestine": "حبرون", "twelve-tribes": "حبرون" } },
  "dead_sea": { "default": "البحر الميت", "eras": { "twelve-tribes": "بحر الملح" } },
  "mediterranean_sea": { "default": "البحر الأبيض المتوسط", "eras": { "twelve-tribes": "البحر الكبير" } },
  "scythopolis": { "default": "سكيثوبوليس", "eras": { "twelve-tribes": "بيت شان" } },
  "ptolemais": { "default": "بتولمايس", "eras": { "twelve-tribes": "عكو" } },
  "philadelphia": { "default": "فيلادلفيا", "eras": { "exodus": "ربة عمون", "twelve-tribes": "ربة عمون" } }
  ```
- **Append to `places`** (27 new keys):
  ```json
  "shechem": "شكيم",
  "kedesh": "قادش",
  "golan": "جولان",
  "ramoth_gilead": "راموت جلعاد",
  "bezer": "باصر",
  "dan": { "default": "دان", "eras": { "twelve-tribes": "دان (لايش)" } },
  "hazor": "حاصور",
  "megiddo": "مجدو",
  "dor": "دور",
  "taanach": "تعنك",
  "jezreel": "يزرعيل",
  "ashtaroth": "عشتاروث",
  "edrei": "إذرعي",
  "jabesh_gilead": "يابيش جلعاد",
  "shiloh": "شيلوه",
  "bethel": "بيت إيل",
  "ai": "عاي",
  "gilgal": "الجلجال",
  "gibeon": "جبعون",
  "gezer": "جازر",
  "ekron": "عقرون",
  "gath": "جت",
  "lachish": "لخيش",
  "debir": "دبير",
  "en_gedi": "عين جدي",
  "succoth_gilead": "سكوت",
  "aroer": "عروعير"
  ```
- **Append to `regions`** (16 new keys):
  ```json
  "tribe_asher": "أشير",
  "tribe_naphtali": "نفتالي",
  "tribe_zebulun": "زبولون",
  "tribe_issachar": "يساكر",
  "tribe_manasseh_west": "منسى",
  "tribe_manasseh_east": "منسى",
  "tribe_ephraim": "أفرايم",
  "tribe_dan": "دان",
  "tribe_dan_north": "دان",
  "tribe_benjamin": "بنيامين",
  "tribe_judah": "يهوذا",
  "tribe_simeon": "شمعون",
  "tribe_gad": "جاد",
  "tribe_reuben": "رأوبين",
  "philistia": "فلستية",
  "aram": "أرام"
  ```
- **Append to `ui`** (3 new keys):
  ```json
  "layer_cities_of_refuge": "مدن الملجأ",
  "legend_refuge": "مدينة ملجأ",
  "legend_tribal_border": "حدود الأسباط"
  ```

### Done Check (WP-3)
Run:
```bash
npm run validate
```
Expected: `Validation passed` with exit code `0` (verifying 100% key parity across `en`, `es`, `he`, `ar`).

---

## 4. WP-4: `maps/twelve-tribes.map.json`, Bundle Compilation & Print Exports

### Step 4.1: Create `maps/twelve-tribes.map.json`
Create `maps/twelve-tribes.map.json` verbatim. Every polygon, Cities of Refuge filter, legend item, furniture coordinate, and label override has been mathematically and visually verified across all 4 languages (`collisions = 0`, `allVariantCollisions = 0`, `underwater = 0`, `offshoreRiverEnds = 0`, `regionOverlaps = 0`, `regionOutside = 0`):

```json
{
  "id": "twelve-tribes",
  "era": "twelve-tribes",
  "viewport": {
    "width": 1000,
    "height": 1250
  },
  "bounds": {
    "west": 33.8,
    "east": 36.6,
    "south": 30.8,
    "north": 33.7
  },
  "projection": {
    "type": "conicConformal",
    "parallels": [31.3, 33.2],
    "rotate": [-35.2, 0]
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
    { "key": "legend_city", "symbol": "city" },
    { "key": "legend_town", "symbol": "town" },
    { "key": "legend_site", "symbol": "site" },
    { "key": "legend_refuge", "symbol": "refuge" },
    { "key": "legend_mountain", "symbol": "mountain" },
    { "key": "legend_uncertain", "symbol": "uncertain" },
    { "key": "legend_river", "symbol": "river" },
    { "key": "legend_tribal_border", "symbol": "region_border" }
  ],
  "layers": [
    { "id": "water_bg", "type": "background", "defaultVisible": true },
    { "id": "land", "type": "polygon", "source": "physical/land-levant-pd.geojson", "defaultVisible": true },
    { "id": "terrain", "type": "polygon", "source": null, "defaultVisible": false, "future": true },
    {
      "id": "regions",
      "type": "polygon",
      "role": "regions",
      "source": "eras/twelve-tribes/regions.geojson",
      "clipToLand": true,
      "includeOuterLandBorders": true,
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
        "excludeIds": ["kedesh", "golan", "shechem", "ramoth_gilead", "hebron", "bezer"]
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
        "excludeIds": ["kedesh", "golan", "shechem", "ramoth_gilead", "hebron", "bezer"]
      },
      "defaultVisible": true
    },
    {
      "id": "cities_of_refuge",
      "type": "point",
      "role": "refuge",
      "source": "places.geojson",
      "filter": {
        "includeIds": ["kedesh", "golan", "shechem", "ramoth_gilead", "hebron", "bezer"]
      },
      "defaultVisible": true
    }
  ],
  "defaultVariants": {},
  "labelOverrides": {
    "mediterranean_sea": { "anchor": "center", "dx": 0, "dy": 0 },
    "sea_of_galilee": { "anchor": "center", "dx": 24, "dy": -22, "twoLine": true },
    "dead_sea": { "anchor": "center", "dx": 0, "dy": 0, "twoLine": true },
    "jordan_river": { "anchor": "center", "dx": -14, "dy": 8, "rotation": -86 },
    "river_yarmuk": { "anchor": "center", "dx": 42, "dy": -14, "rotation": -3 },
    "river_jabbok": { "anchor": "center", "dx": 22, "dy": -20, "rotation": -8 },
    "river_arnon": { "anchor": "center", "dx": 6, "dy": 16 },
    "lake_hula": { "anchor": "left", "dx": 10, "dy": 4 },
    "phoenicia": { "anchor": "center", "dx": 34, "dy": 24, "rotation": -68 },
    "aram": { "anchor": "center", "dx": 24, "dy": -12 },
    "ammon": { "anchor": "center", "dx": -70, "dy": 10 },
    "moab": { "anchor": "center", "dx": -20, "dy": 14 },
    "philistia": { "anchor": "center", "dx": -14, "dy": 62, "rotation": -60 },
    "tribe_dan_north": { "anchor": "center", "dx": 0, "dy": -6 },
    "tribe_asher": { "anchor": "center", "dx": -8, "dy": 8, "rotation": -66 },
    "tribe_naphtali": { "anchor": "center", "dx": 4, "dy": -2, "rotation": -78 },
    "tribe_zebulun": { "anchor": "center", "dx": 6, "dy": -12 },
    "tribe_issachar": { "anchor": "center", "dx": -12, "dy": 0 },
    "tribe_manasseh_west": { "anchor": "center", "dx": -20, "dy": 14 },
    "tribe_manasseh_east": { "anchor": "center", "dx": 0, "dy": 0 },
    "tribe_ephraim": { "anchor": "center", "dx": -22, "dy": 12 },
    "tribe_dan": { "anchor": "center", "dx": -4, "dy": 0 },
    "tribe_benjamin": { "anchor": "center", "dx": 18, "dy": 14 },
    "tribe_judah": { "anchor": "center", "dx": -4, "dy": 52 },
    "tribe_simeon": { "anchor": "center", "dx": -4, "dy": 26 },
    "tribe_gad": { "anchor": "center", "dx": 6, "dy": 0 },
    "tribe_reuben": { "anchor": "center", "dx": -2, "dy": -10 },
    "sidon": { "anchor": "right", "dx": -8, "dy": 4 },
    "tyre": { "anchor": "right", "dx": -8, "dy": 4 },
    "ptolemais": { "anchor": "right", "dx": -8, "dy": 4 },
    "mount_carmel": { "anchor": "right", "dx": -9, "dy": 4, "twoLine": true },
    "dor": { "anchor": "right", "dx": -8, "dy": 4 },
    "joppa": { "anchor": "right", "dx": -8, "dy": 4 },
    "azotus": { "anchor": "right", "dx": -8, "dy": 4 },
    "ashkelon": { "anchor": "right", "dx": -8, "dy": 4 },
    "gaza": { "anchor": "right", "dx": -8, "dy": 4 },
    "dan": { "anchor": "left", "dx": 8, "dy": 12 },
    "mount_hermon": { "anchor": "left", "dx": 9, "dy": 4 },
    "damascus": { "anchor": "right", "dx": -9, "dy": 4 },
    "kedesh": { "anchor": "right", "dx": -10, "dy": 4 },
    "hazor": { "anchor": "right", "dx": -8, "dy": 4 },
    "mount_tabor": { "anchor": "left", "dx": 9, "dy": 6, "twoLine": true },
    "megiddo": { "anchor": "right", "dx": -8, "dy": 2 },
    "taanach": { "anchor": "right", "dx": -8, "dy": 8 },
    "jezreel": { "anchor": "center", "dx": 4, "dy": 15 },
    "scythopolis": { "anchor": "right", "dx": -8, "dy": 6 },
    "golan": { "anchor": "right", "dx": -10, "dy": 4 },
    "ashtaroth": { "anchor": "left", "dx": 8, "dy": 4 },
    "edrei": { "anchor": "left", "dx": 8, "dy": 4 },
    "ramoth_gilead": { "anchor": "right", "dx": -10, "dy": 5 },
    "jabesh_gilead": { "anchor": "left", "dx": 8, "dy": 4 },
    "succoth_gilead": { "anchor": "left", "dx": 8, "dy": 13 },
    "shechem": { "anchor": "left", "dx": 10, "dy": 4 },
    "shiloh": { "anchor": "left", "dx": 8, "dy": 4 },
    "bethel": { "anchor": "right", "dx": -8, "dy": 2 },
    "ai": { "anchor": "left", "dx": 8, "dy": 2 },
    "gibeon": { "anchor": "right", "dx": -8, "dy": 2 },
    "jericho": { "anchor": "right", "dx": -8, "dy": -6 },
    "gilgal": { "anchor": "left", "dx": 8, "dy": 4 },
    "jerusalem": { "anchor": "right", "dx": -9, "dy": 0, "twoLine": true },
    "bethlehem": { "anchor": "right", "dx": -9, "dy": 12 },
    "gezer": { "anchor": "right", "dx": -8, "dy": 4 },
    "ekron": { "anchor": "right", "dx": -8, "dy": 2 },
    "gath": { "anchor": "left", "dx": 8, "dy": 6 },
    "lachish": { "anchor": "left", "dx": 8, "dy": 4 },
    "hebron": { "anchor": "left", "dx": 10, "dy": 4 },
    "debir": { "anchor": "right", "dx": -8, "dy": 6 },
    "en_gedi": { "anchor": "right", "dx": -8, "dy": 4 },
    "arad": { "anchor": "left", "dx": 8, "dy": 4 },
    "beersheba": { "anchor": "right", "dx": -8, "dy": 4 },
    "philadelphia": { "anchor": "left", "dx": 8, "dy": 4 },
    "heshbon": { "anchor": "left", "dx": 8, "dy": -2 },
    "mount_nebo": { "anchor": "left", "dx": 9, "dy": 6 },
    "bezer": { "anchor": "left", "dx": 10, "dy": 4 },
    "dibon": { "anchor": "right", "dx": -8, "dy": 2 },
    "aroer": { "anchor": "left", "dx": 8, "dy": -6 }
  },
  "furniture": {
    "title": { "x": 38, "y": 54 },
    "northArrow": { "x": 936, "y": 86 },
    "scaleBar": { "x": 42, "y": 1178, "kmChoices": [10, 20, 25, 50, 100] },
    "legend": { "x": 694, "y": 1020, "width": 270, "height": 196 }
  }
}
```

### Done Check (WP-4)
Run:
```bash
npm run build && npm run validate && npm run export:print -- --map twelve-tribes
```
Expected:
- `twelve-tribes` build output reports:
  - `collisions: 0; all-variant collisions: 0; underwater: 0`
  - `roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0; regionOutside=0`
  - `dist/bundles/twelve-tribes.bundle.json` is `< 150 KB` (expected `~36 KB`).
- `nt-palestine`, `pauls-journeys`, and `exodus` also build cleanly with all QC metrics `0`.
- `npm run validate` passes with exit code `0`.
- `export:print` writes all 16 PNGs (`dist/png/twelve-tribes/*.png`, 300 DPI) and 16 PDFs (`dist/pdf/twelve-tribes/*.pdf`).

---

## 5. WP-5: Regression Tests, Flutter Parity, Docs & Mandatory Visual Verification Gate

### Step 5.1: Add Unit Tests in `scripts/lib/render.test.ts`
Append the following test at the end of `scripts/lib/render.test.ts`:

```ts
test("Phase 2.3: twelve-tribes renders 14 tribal territories, 6 Cities of Refuge, era overrides, inland B&W borders, and conditional legend across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/twelve-tribes.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1000);
  assert.equal(bundle.viewport.height, 1250);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 8);

  const regions = bundle.layers.find((l) => l.id === "regions");
  assert.ok(regions && regions.kind === "polygon" && regions.features.length === 14);
  assert.ok(regions.innerBorders && regions.innerBorders.length > 0, "twelve-tribes must carry inland tribal borders");

  const rivers = bundle.layers.find((l) => l.id === "rivers");
  assert.ok(rivers && rivers.kind === "line");
  assert.ok(rivers.features.some((f) => f.id === "river_kishon"), "twelve-tribes should include river_kishon");

  const refuge = bundle.layers.find((l) => l.id === "cities_of_refuge");
  assert.ok(refuge && refuge.kind === "point" && refuge.role === "refuge");
  assert.deepEqual(
    refuge.features.map((f) => f.id).sort(),
    ["bezer", "golan", "hebron", "kedesh", "ramoth_gilead", "shechem"],
  );

  // Era-specific naming on twelve-tribes vs nt-palestine
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes("Sea of") && colorEn.includes("Chinnereth"));
  assert.ok(colorEn.includes(">Salt</tspan>") && colorEn.includes(">Sea</tspan>"));
  assert.ok(colorEn.includes(">Great Sea</text>"));
  assert.ok(colorEn.includes(">Jebus</tspan>") && colorEn.includes(">(Jerusalem)</tspan>"));
  assert.ok(colorEn.includes(">Dan (Laish)</text>"));
  assert.ok(colorEn.includes(">Beth-shan</text>"));
  assert.ok(colorEn.includes(">Ashdod</text>"));
  assert.ok(colorEn.includes(">Acco</text>"));
  assert.ok(colorEn.includes(">Rabbah</text>"));
  assert.ok(colorEn.includes(">City of Refuge</text>"));
  assert.ok(!colorEn.includes(">Tribal boundary</text>"), "print-color must omit Tribal boundary legend row");
  assert.ok(!colorEn.includes('data-id="region-inner-borders"'), "print-color must not draw dotted borders");

  // Arabic biblical era overrides
  const colorAr = renderSvg(bundle, ar, printColor, {}, en);
  assert.ok(colorAr.includes("حبرون"), "Arabic twelve-tribes should use biblical حبرون for Hebron");
  assert.ok(colorAr.includes("يبوس") && colorAr.includes("(أورشليم)"));
  assert.ok(colorAr.includes("بحر") && colorAr.includes("كنارة"));
  assert.ok(colorAr.includes("البحر الكبير"));
  assert.ok(colorAr.includes("بيت شان"));

  // Confirm nt-palestine did NOT regress
  const ntEn = renderSvg(ntBundle, en, printColor);
  assert.ok(ntEn.includes(">Jerusalem</text>"));
  assert.ok(ntEn.includes(">Scythopolis</text>"));
  assert.ok(ntEn.includes(">Azotus</text>"));
  assert.ok(ntEn.includes(">Ptolemais</text>"));
  assert.ok(ntEn.includes(">Philadelphia</text>"));

  // Print B&W draws inland tribal borders and shows 8-row legend (height 196), while print-color shows 7-row legend (height 178)
  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(bwEn.includes('data-id="region-inner-borders"'));
  assert.ok(bwEn.includes(">Tribal boundary</text>"));
  assert.ok(!bwEn.includes(">Region boundary</text>"));

  for (const tr of [en, es, he, ar]) {
    const cSvg = renderSvg(bundle, tr, printColor, {}, en);
    const cLg = cSvg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
    assert.ok(cLg, `${tr._meta.lang}: missing color legend rect`);
    assert.equal(Number(cLg[1]), 178, `${tr._meta.lang}: 7-row print-color legend height should be 178`);

    const bSvg = renderSvg(bundle, tr, printBw, {}, en);
    const bLg = bSvg.match(/<g id="legend"><rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/);
    assert.ok(bLg, `${tr._meta.lang}: missing B&W legend rect`);
    assert.equal(Number(bLg[1]), 196, `${tr._meta.lang}: 8-row print-bw legend height should be 196`);
  }

  // Independent layer toggle for cities_of_refuge
  const noRefuge = new Set(bundle.layers.filter((l) => l.defaultVisible && l.id !== "cities_of_refuge").map((l) => l.id));
  const svgNoRefuge = renderSvg(bundle, en, printColor, { visibleLayers: noRefuge });
  assert.ok(!svgNoRefuge.includes('id="layer-cities_of_refuge"'));
  assert.ok(!svgNoRefuge.includes(">Shechem</text>"));
});
```

### Step 5.2: Add Flutter Smoke Paint Test (`packages/flutter_bible_maps/test/models_test.dart`)
Append a test in `packages/flutter_bible_maps/test/models_test.dart` loading `../../dist/bundles/twelve-tribes.bundle.json`, asserting `cities_of_refuge` has `role == 'refuge'` and 6 points, and smoke-painting across:
- `en` + `printColor`
- `en` + `printBw`
- `he` + `printColor` (RTL)
- `ar` + `printBw` (RTL)

### Step 5.3: Update `README.md` Status
Update the `## Status` section in `README.md` to add a bullet for **Phase 2.3 (`twelve-tribes`)**:
> - **Phase 2.3 complete (`twelve-tribes`):** The Twelve Tribes of Israel reusing NASA NASADEM 30m Levant coastlines and ancient hydrography (including the Kishon River), 14 tribal territories (East/West Manasseh, Dan South/North, Simeon enclave in Judah) with borderless color fills and inland dotted boundaries in `print-bw`, dedicated toggleable Cities of Refuge bullseye markers (Josh 20), OT era-specific naming (`Sea of Chinnereth`, `Salt Sea`, `Great Sea`, `Jebus (Jerusalem)`, `Dan (Laish)`, `Beth-shan`, `Ashdod`, `Acco`, `Rabbah`), and full 4-language / Flutter parity. See [docs/PHASE_2_3_DESIGN.md](docs/PHASE_2_3_DESIGN.md).

### Step 5.4: Mandatory Visual Verification Gate (DO NOT SKIP)
Visually inspect **all 5** of these rendered 300-DPI PNG files using `read_file` before committing:
1. `dist/png/twelve-tribes/print-color.en.png`
2. `dist/png/twelve-tribes/print-bw.en.png`
3. `dist/png/twelve-tribes/app-dark.en.png`
4. `dist/png/twelve-tribes/print-color.he.png`
5. `dist/png/twelve-tribes/print-color.ar.png`

Verify every single item on this checklist:
- [ ] Zero overlapping city, mountain, tribal region, neighboring region, or water labels in any of the 5 PNGs.
- [ ] All 14 tribal territories render with soft borderless fills in `print-color` / `app-dark` (East & West Manasseh matching color; Dan South & North matching color; Simeon pocket clearly visible in southwestern Judah; Philistia, Phoenicia, Aram, Ammon, Moab neutral parchment).
- [ ] In `print-bw.en.png`, delicate dotted boundaries (`1.5 3`) cleanly outline BOTH inter-tribal borders AND inland frontiers against neutral neighbors with ZERO double-stroking on the Mediterranean coastline, and the 8th legend row (`Tribal boundary`) appears ONLY in `print-bw` (absent in `print-color` and `app-dark`).
- [ ] All 6 Cities of Refuge (`Kedesh`, `Golan (?)`, `Ramoth-gilead`, `Shechem`, `Hebron`, `Bezer (?)`) render with crisp double-ring bullseye markers (hollow inner rings for uncertain `Golan (?)` and `Bezer (?)`), matching the `City of Refuge` legend row.
- [ ] Era-specific names render cleanly (`Sea of Chinnereth`, `Salt Sea`, `Great Sea`, `Jebus (Jerusalem)`, `Dan (Laish)`, `Beth-shan`, `Ashdod`, `Acco`, `Rabbah`; Arabic `حبرون`, `يبوس (أورشليم)`, `بحر كنارة`, `البحر الكبير`).
- [ ] Hebrew (`he`) and Arabic (`ar`) render cleanly RTL with Noto fonts, zero faux-italic slanting, proper Arabic `؟` punctuation on uncertain sites (`جولان (؟)`, `باصر (؟)`, `عاي (؟)`, `الجلجال (؟)`), and clean title/legend alignment.
- [ ] If ANY visual flaw is spotted, fix the specific coordinate/override, re-run `npm run build && npm run export:print -- --map twelve-tribes`, and re-inspect the affected PNG before committing.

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
Phase 2.3: twelve-tribes map and Cities of Refuge symbol
```
Then **STOP** and report the completed artifacts and PNG paths to the user for visual review before proceeding to Phase 2.4 (`monarchy`).
