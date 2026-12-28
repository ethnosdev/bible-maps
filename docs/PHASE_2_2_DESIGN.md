# Phase 2.2 Implementation Specification: `exodus` (The Exodus & Wilderness Wanderings) & Variant-Aware Route Styling

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-5** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every code edit, coordinate array, polygon ring, route polyline, color hex, dash pattern, translation entry, label override, QC check, and verification command is specified verbatim below.  
**Scope boundary:** This specification covers **Phase 2.2 (`exodus`)** plus the minimal backwards-compatible engine polish needed for variant-filtered dashed routes. Once WP-5 and the Mandatory Visual Verification Gate pass, commit cleanly and **stop** for user review before starting Phase 2.3 (`twelve-tribes`).

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`). Every GeoJSON feature MUST carry an allowlisted `"source"` value (`"natural-earth-10m"`, `"nasadem-30m"`, `"wikidata-cc0"`, `"pd-pre1930"`, `"original-cc0"`).
2. **Zero New Dependencies:** Do not add any new packages to `package.json` or `packages/flutter_bible_maps/pubspec.yaml`.
3. **Zero Regressions on Existing Maps:** Do NOT modify `maps/nt-palestine.map.json` or `maps/pauls-journeys.map.json`, and do NOT regress their layout, legend, or tests.
4. **File Size Budgets:** `dist/bundles/exodus.bundle.json` MUST be `< 150 KB` (expected `~29 KB`), and every `dist/svg/exodus/*.svg` MUST be `< 200 KB` (expected `~45 KB`).
5. **Cross-Platform Parity:** Every renderer and theme addition MUST be mirrored identically in `scripts/lib/render.ts`, `packages/flutter_bible_maps/`, and `docs/BUNDLE_FORMAT.md`.
6. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: Variant-Aware Route Styling, Placement Fix & Validation Hardening

### Why This Is Needed
`exodus` is the first map with **competing route hypotheses** sharing a single unified `alternate_group: "exodus_route"` (linking each Exodus route with its matching Mount Sinai candidate so Web & Flutter switch them together via one dropdown) AND defaulting to `"all"` in static print exports:
1. Previously, route styling looked up `routeKey = f.group ?? layer.id`. When a route belongs to `alternate_group: "exodus_route"` with `variant: "exodus_south" | "exodus_north" | "exodus_midian"`, `f.group` is `"exodus_route"` (the filter group), whereas the per-route color/dash key is `f.variant`. Renderers must check `f.variant` first when it matches `theme.routeColors` or `theme.routeDashes`.
2. Previously, `isUncertain(f.confidence)` unconditionally overrode `theme.routeDashes` with `theme.roads.uncertainDash`, collapsing all 3 uncertain Exodus routes into the same dash pattern in `print-bw` and creating a mismatch between dashed map lines and solid color-theme legend swatches. Giving `theme.routeDashes[routeKey]` priority (while still falling back to `uncertainDash` if empty on an uncertain route) and defining `routeDashes` for the 4 Exodus route keys on all 4 themes guarantees 100% map-to-legend parity in both color and B&W.
3. Previously, `scripts/build-bundles.ts` computed `useShort = Boolean(it.f.properties.alternate_group) && active`, which erroneously measured the short label (`"Mount Sinai (?)"`) instead of the full label (`"Mount Sinai (Jebel Musa)?"`) when `defaultVariants[group] === "all"`.

### Files to Edit
* `themes/print-color.json`
* `themes/app-light.json`
* `themes/app-dark.json`
* `themes/print-bw.json`
* `scripts/lib/render.ts`
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `scripts/build-bundles.ts`
* `scripts/validate.ts`
* `docs/BUNDLE_FORMAT.md`

### Step 1.1: Update `routeColors` & `routeDashes` in All 4 Theme Files (`themes/*.json`)

1. **`themes/print-color.json`**: Add `"exodus_canaan": "#6b4423"` inside `"routeColors"` and add `"routeDashes"` immediately after `"routeColors"`:
   ```json
     "routeColors": {
       "journey_1": "#a83318",
       "journey_2": "#1d5c85",
       "journey_3": "#2d6a36",
       "voyage_rome": "#68337a",
       "exodus_south": "#a83318",
       "exodus_north": "#1d5c85",
       "exodus_midian": "#2d6a36",
       "exodus_canaan": "#6b4423"
     },
     "routeDashes": {
       "exodus_south": "6 3",
       "exodus_north": "2.5 3",
       "exodus_midian": "8 3 1.5 3",
       "exodus_canaan": "10 3.5"
     },
   ```

2. **`themes/app-light.json`**: Add `"exodus_canaan": "#7a5230"` inside `"routeColors"` and add `"routeDashes"` immediately after `"routeColors"`:
   ```json
     "routeColors": {
       "journey_1": "#b8472a",
       "journey_2": "#2a6f97",
       "journey_3": "#3d7a47",
       "voyage_rome": "#7a448c",
       "exodus_south": "#b8472a",
       "exodus_north": "#2a6f97",
       "exodus_midian": "#3d7a47",
       "exodus_canaan": "#7a5230"
     },
     "routeDashes": {
       "exodus_south": "6 3",
       "exodus_north": "2.5 3",
       "exodus_midian": "8 3 1.5 3",
       "exodus_canaan": "10 3.5"
     },
   ```

3. **`themes/app-dark.json`**: Add `"exodus_canaan": "#c9a075"` inside `"routeColors"` and add `"routeDashes"` immediately after `"routeColors"`:
   ```json
     "routeColors": {
       "journey_1": "#e07a5f",
       "journey_2": "#6db1d8",
       "journey_3": "#7ec487",
       "voyage_rome": "#b98ad1",
       "exodus_south": "#e07a5f",
       "exodus_north": "#6db1d8",
       "exodus_midian": "#7ec487",
       "exodus_canaan": "#c9a075"
     },
     "routeDashes": {
       "exodus_south": "6 3",
       "exodus_north": "2.5 3",
       "exodus_midian": "8 3 1.5 3",
       "exodus_canaan": "10 3.5"
     },
   ```

4. **`themes/print-bw.json`**: Add `"exodus_canaan": "#000000"` inside `"routeColors"` and `"exodus_canaan": "10 3.5"` inside `"routeDashes"`:
   ```json
     "routeColors": {
       "journey_1": "#000000",
       "journey_2": "#1a1a1a",
       "journey_3": "#1a1a1a",
       "voyage_rome": "#000000",
       "exodus_south": "#000000",
       "exodus_north": "#1a1a1a",
       "exodus_midian": "#333333",
       "exodus_canaan": "#000000"
     },
     "routeDashes": {
       "journey_1": "",
       "journey_2": "8 4",
       "journey_3": "2.5 3",
       "voyage_rome": "8 3 1.5 3",
       "exodus_south": "6 3",
       "exodus_north": "2.5 3",
       "exodus_midian": "8 3 1.5 3",
       "exodus_canaan": "10 3.5"
     },
   ```

### Step 1.2: Upgrade Variant-Aware Route Styling in `scripts/lib/render.ts`
In `scripts/lib/render.ts` (~lines 312–340), replace the `else if (layer.id === "roads" || layer.id === "routes" || layer.role === "route" || ...)` block with:
```ts
          } else if (
            layer.id === "roads" ||
            layer.id === "routes" ||
            layer.role === "route" ||
            (f.variant && theme.routeColors?.[f.variant]) ||
            (f.group && theme.routeColors?.[f.group])
          ) {
            const ro = theme.roads;
            const hasVariantStyle = Boolean(
              f.variant &&
                (theme.routeColors?.[f.variant] ||
                  (theme.routeDashes && f.variant in theme.routeDashes)),
            );
            const isRoute =
              layer.id === "routes" ||
              layer.role === "route" ||
              hasVariantStyle ||
              Boolean(f.group && theme.routeColors?.[f.group]);
            const routeKey = hasVariantStyle ? f.variant! : (f.group ?? layer.id);
            const stroke = isRoute ? (theme.routeColors?.[routeKey] ?? ro.stroke) : ro.stroke;
            const sw = isRoute ? Math.max(ro.strokeWidth, 2) : ro.strokeWidth;
            let dash: string | null;
            if (isRoute && theme.routeDashes && routeKey in theme.routeDashes) {
              const customDash = theme.routeDashes[routeKey];
              dash = customDash || (isUncertain(f.confidence) ? ro.uncertainDash : null);
            } else if (isUncertain(f.confidence) || f.confidence === "disputed") {
              dash = ro.uncertainDash;
            } else {
              dash = ro.dash;
            }
            rows.push(
              `<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`,
            );
            if (f.direction) rows.push(...routeArrows(f.d, f.direction, stroke, sw));
          }
```

### Step 1.3: Mirror Exact Route Styling in `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
In `packages/flutter_bible_maps/lib/src/bible_map_painter.dart` inside `_paintLines` (~lines 602–636), replace the `else if (layer.id == 'roads' || layer.id == 'routes' || layer.role == 'route' || ...)` block with:
```dart
      } else if (layer.id == 'roads' ||
          layer.id == 'routes' ||
          layer.role == 'route' ||
          (f.variant != null && theme.routeColors.containsKey(f.variant)) ||
          (f.group != null && theme.routeColors.containsKey(f.group))) {
        final hasVariantStyle = f.variant != null &&
            (theme.routeColors.containsKey(f.variant) ||
                theme.routeDashes.containsKey(f.variant));
        final isRoute = layer.id == 'routes' ||
            layer.role == 'route' ||
            hasVariantStyle ||
            (f.group != null && theme.routeColors.containsKey(f.group));
        final routeKey = hasVariantStyle ? f.variant! : (f.group ?? layer.id);
        final strokeColor = isRoute
            ? (theme.routeColors[routeKey] ?? theme.roadStroke)
            : theme.roadStroke;
        final sw = isRoute
            ? math.max(theme.roadStrokeWidth, 2.0)
            : theme.roadStrokeWidth;
        final paint = Paint()
          ..color = strokeColor
          ..strokeWidth = sw
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..style = PaintingStyle.stroke;
        final List<double> dash;
        if (isRoute && theme.routeDashes.containsKey(routeKey)) {
          final customDash = theme.routeDashes[routeKey]!;
          dash = customDash.isNotEmpty
              ? customDash
              : (f.confidence.isUncertain ? theme.roadUncertainDash : const []);
        } else if (f.confidence.isUncertain) {
          dash = theme.roadUncertainDash;
        } else {
          dash = theme.roadDash;
        }
        _drawDashedPath(canvas, path, paint, dash);

        if (f.direction != null) {
          _paintRouteArrows(canvas, path, f.direction!, strokeColor, sw);
        }
      }
```

### Step 1.4: Fix `useShort` When `defaultVariants[group] === "all"` in `scripts/build-bundles.ts`
In `scripts/build-bundles.ts` (~line 575, inside the `for (const it of order)` loop), change:
```ts
    const useShort = Boolean(it.f.properties.alternate_group) && active;
```
to:
```ts
    const altGroup = it.f.properties.alternate_group as string | undefined;
    const useShort = Boolean(altGroup) && active && cfg.defaultVariants[altGroup!] !== "all";
```

### Step 1.5: Validate Variant UI Keys in `scripts/validate.ts`
In `scripts/validate.ts` inside `checkMapRefsAndI18n()`, right after the `for (const file of await walk(path.join(ROOT, "maps"), ".map.json"))` loop, add:
```ts
  if (en) {
    for (const file of await walk(path.join(ROOT, "dist", "bundles"), ".bundle.json")) {
      const parsed = Bundle.safeParse(JSON.parse(await readFile(file, "utf8")));
      if (!parsed.success) continue;
      const b = parsed.data;
      for (const [group, v] of Object.entries(b.variants)) {
        const gk = `variant_group_${group}`;
        if (!(gk in en.ui)) fail(`i18n/en.json: missing ui.${gk} used by ${b.id} variants`);
        for (const opt of v.options) {
          const ok = `variant_${opt}`;
          if (!(ok in en.ui)) fail(`i18n/en.json: missing ui.${ok} used by ${b.id} variants`);
        }
      }
    }
  }
```

### Step 1.6: Update `docs/BUNDLE_FORMAT.md`
In `docs/BUNDLE_FORMAT.md`:
- Under **Layer Kinds -> 3. `line`**, update the `role` bullet to read:
  > `role` (optional): `"route"`. Renders the layer using route stroke width (`>= 2`), `theme.routeColors[key]`, and `theme.routeDashes[key]`, where `key` resolves from `feature.variant` (when present in `routeColors` or `routeDashes`), else `feature.group`, else `layer.id`.
- Under **Theme Styling Extensions -> `routeDashes`**, add one sentence:
  > Maps a route style key (`feature.variant` if styled, else `feature.group ?? layer.id`) to an SVG `stroke-dasharray` pattern (empty string `""` for solid). When present for a route key, a non-empty `routeDashes` pattern takes precedence over `roads.uncertainDash` so competing uncertain routes (such as Exodus hypotheses) keep distinct patterns matching the legend across all themes.

### Done Check (WP-1)
Run:
```bash
npm run typecheck && npm run build && npm run validate && npm test && npm run build:web
```
If Flutter SDK is available, also run:
```bash
cd packages/flutter_bible_maps && flutter analyze && flutter test
```
Expected: `nt-palestine` and `pauls-journeys` compile cleanly with all QC metrics `0`, `Validation passed`, and all existing TypeScript & Flutter tests pass.

---

## 2. WP-2: Canonical `exodus` Data (`data/places.geojson` & `data/eras/exodus/*.geojson`)

### Step 2.1: Reuse 12 Existing Features in `data/places.geojson`
Add `"exodus"` to the `"eras"` array of ONLY these 12 existing features in `data/places.geojson` (do NOT change their coordinates or other properties):
1. `jerusalem`
2. `jericho`
3. `hebron`
4. `beersheba`
5. `gaza`
6. `philadelphia` *(resolves as Rabbah in `exodus` via era override in WP-3!)*
7. `mediterranean_sea`
8. `dead_sea`
9. `jordan_river`
10. `river_arnon`
11. `river_jabbok`
12. `aegyptus`

### Step 2.2: Append 35 New Features to `data/places.geojson`
Append these exact 35 features (24 settlements/sites/mountains + 4 water labels + 7 region labels) to the `"features"` array of `data/places.geojson`. Every settlement/site/mountain coordinate has been mathematically verified on land against `land-10m.geojson` at 35% simplification (`underwater = 0`):

```json
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [31.833, 30.799] },
      "properties": { "id": "ramses", "wikidata_qid": "Q840387", "category": "city", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Pi-Ramesses (Qantir); departure point of the Exodus (Exod 12:37)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [31.9, 30.55] },
      "properties": { "id": "pithom", "wikidata_qid": "Q1135877", "category": "city", "importance": 2, "eras": ["exodus"], "confidence": "moderate", "source": "wikidata-cc0", "notes": "Store city in Wadi Tumilat (Exod 1:11); commonly identified with Tell el-Retaba or Tell el-Maskhuta." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.16, 30.55] },
      "properties": { "id": "succoth", "wikidata_qid": "Q1135877", "category": "town", "importance": 2, "eras": ["exodus"], "confidence": "moderate", "source": "original-cc0", "notes": "First encampment after Ramses (Exod 12:37); associated with Tell el-Maskhuta / Tjeku." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [31.3075, 30.1294] },
      "properties": { "id": "on_heliopolis", "wikidata_qid": "Q215760", "category": "city", "importance": 2, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Ancient Egyptian religious center of On / Heliopolis (Gen 41:45)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [31.2508, 29.8447] },
      "properties": { "id": "memphis", "wikidata_qid": "Q5715", "category": "city", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Royal capital of Lower Egypt (biblical Noph)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.42, 30.44] },
      "properties": { "id": "etham", "category": "site", "importance": 3, "eras": ["exodus"], "confidence": "disputed", "source": "original-cc0", "notes": "Encampment on the edge of the wilderness (Exod 13:20)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.48, 30.92] },
      "properties": { "id": "migdol", "category": "site", "importance": 3, "eras": ["exodus"], "confidence": "disputed", "source": "original-cc0", "notes": "Northeastern Egyptian frontier fortress (Exod 14:2; Jer 44:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.5, 30.08] },
      "properties": { "id": "pi_hahiroth", "category": "site", "importance": 3, "eras": ["exodus"], "confidence": "disputed", "source": "original-cc0", "notes": "Encampment beside the sea prior to the crossing (Exod 14:2)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [32.92, 29.36] },
      "properties": { "id": "marah", "category": "site", "importance": 3, "eras": ["exodus"], "confidence": "traditional", "source": "original-cc0", "notes": "Bitter waters station (Exod 15:23); traditionally Ain Hawarah." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.05, 29.15] },
      "properties": { "id": "elim", "category": "site", "importance": 3, "eras": ["exodus"], "confidence": "traditional", "source": "original-cc0", "notes": "Oasis with twelve springs and seventy palms (Exod 15:27); traditionally Wadi Gharandel." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.63, 28.72] },
      "properties": { "id": "rephidim", "category": "site", "importance": 3, "eras": ["exodus"], "confidence": "traditional", "source": "original-cc0", "notes": "Station of the battle with Amalek (Exod 17:1–8); traditionally Wadi Feiran." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.975, 28.539] },
      "properties": { "id": "mount_sinai_jebel_musa", "wikidata_qid": "Q36779", "category": "mountain", "importance": 1, "eras": ["exodus"], "confidence": "traditional", "alternate_group": "exodus_route", "variant": "exodus_south", "source": "wikidata-cc0", "notes": "Traditional southern Sinai candidate for Mount Sinai / Horeb (Jebel Musa)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.03, 30.65] },
      "properties": { "id": "mount_sinai_jebel_helal", "wikidata_qid": "Q1686175", "category": "mountain", "importance": 1, "eras": ["exodus"], "confidence": "disputed", "alternate_group": "exodus_route", "variant": "exodus_north", "source": "wikidata-cc0", "notes": "Northern Sinai candidate for Mount Sinai (Jebel Helal)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.305, 28.654] },
      "properties": { "id": "mount_sinai_jabal_al_lawz", "wikidata_qid": "Q1506469", "category": "mountain", "importance": 1, "eras": ["exodus"], "confidence": "disputed", "alternate_group": "exodus_route", "variant": "exodus_midian", "source": "wikidata-cc0", "notes": "Northwest Arabian / Midian candidate for Mount Sinai (Jabal al-Lawz)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.421, 30.648] },
      "properties": { "id": "kadesh_barnea", "wikidata_qid": "Q1127084", "category": "site", "importance": 1, "eras": ["exodus"], "confidence": "moderate", "source": "wikidata-cc0", "notes": "Primary wilderness base (Num 13:26; 20:1); widely identified with Ein el-Qudeirat." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.98, 29.58] },
      "properties": { "id": "ezion_geber", "wikidata_qid": "Q1139873", "category": "town", "importance": 2, "eras": ["exodus"], "confidence": "moderate", "source": "wikidata-cc0", "notes": "Head of the Gulf of Aqaba (Num 33:35; Deut 2:8); associated with Tell el-Kheleifeh." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.407, 30.317] },
      "properties": { "id": "mount_hor", "wikidata_qid": "Q1405606", "category": "mountain", "importance": 3, "eras": ["exodus"], "confidence": "traditional", "source": "wikidata-cc0", "notes": "Traditional site of Aaron's death on the border of Edom (Num 20:22–28; Jebel Haroun)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.125, 31.281] },
      "properties": { "id": "arad", "wikidata_qid": "Q1323191", "category": "town", "importance": 3, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Negev Canaanite center (Num 21:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.495, 30.628] },
      "properties": { "id": "punon", "wikidata_qid": "Q7260452", "category": "site", "importance": 3, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Copper-mining encampment in the Arabah (Num 33:42; Khirbet Feynan)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.605, 30.78] },
      "properties": { "id": "bozrah", "wikidata_qid": "Q896265", "category": "city", "importance": 3, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Major Edomite highland city (Gen 36:33; Buseirah)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.705, 31.18] },
      "properties": { "id": "kir_hareseth", "wikidata_qid": "Q263587", "category": "city", "importance": 3, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Moabite highland stronghold (modern Al-Karak)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.783, 31.501] },
      "properties": { "id": "dibon", "wikidata_qid": "Q912344", "category": "town", "importance": 3, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Town north of the Arnon (Num 21:30; Dhiban)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.809, 31.801] },
      "properties": { "id": "heshbon", "wikidata_qid": "Q1018508", "category": "city", "importance": 2, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Capital of Amorite King Sihon (Num 21:26; Tell Hesban)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.725, 31.768] },
      "properties": { "id": "mount_nebo", "wikidata_qid": "Q207428", "category": "mountain", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "wikidata-cc0", "notes": "Peak in Moab from which Moses viewed the Promised Land (Deut 34:1)." }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [31.2, 29.36] },
      "properties": { "id": "nile_river", "wikidata_qid": "Q3392", "category": "water_label", "importance": 2, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.58, 27.6] },
      "properties": { "id": "red_sea", "wikidata_qid": "Q23406", "category": "water_label", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.14, 28.6] },
      "properties": { "id": "gulf_of_suez", "wikidata_qid": "Q184776", "category": "water_label", "importance": 3, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [34.68, 28.72] },
      "properties": { "id": "gulf_of_aqaba", "wikidata_qid": "Q170560", "category": "water_label", "importance": 3, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [31.03, 31.06] },
      "properties": { "id": "goshen", "category": "region_label", "importance": 2, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [35.12, 32.12] },
      "properties": { "id": "canaan", "category": "region_label", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [33.58, 30.18] },
      "properties": { "id": "sinai_wilderness", "category": "region_label", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.16, 30.26] },
      "properties": { "id": "edom", "category": "region_label", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.28, 31.38] },
      "properties": { "id": "moab", "category": "region_label", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.44, 32.14] },
      "properties": { "id": "ammon", "category": "region_label", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    },
    {
      "type": "Feature",
      "geometry": { "type": "Point", "coordinates": [36.38, 28.42] },
      "properties": { "id": "midian", "category": "region_label", "importance": 1, "eras": ["exodus"], "confidence": "high", "source": "original-cc0" }
    }
```

### Step 2.3: Create `data/eras/exodus/regions.geojson`
Create `data/eras/exodus/regions.geojson` verbatim with these 6 mathematically verified, non-overlapping regional polygons (leaving the Sinai Peninsula neutral parchment; `regionOverlaps = 0`, `regionOutside = 0`):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "id": "aegyptus", "fill_index": 1, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[28.5, 32.0], [32.35, 32.0], [32.42, 31.1], [32.48, 30.55], [32.55, 29.95], [33.15, 28.5], [33.8, 26.5], [28.5, 26.5], [28.5, 32.0]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "canaan", "fill_index": 2, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.1, 33.2], [35.62, 33.2], [35.56, 32.1], [35.55, 31.76], [35.42, 31.05], [35.02, 31.0], [34.65, 31.12], [34.35, 31.28], [34.1, 31.45], [34.1, 33.2]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "ammon", "fill_index": 4, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.56, 32.52], [36.05, 32.55], [36.48, 32.45], [36.75, 32.22], [36.82, 31.95], [36.68, 31.78], [36.2, 31.82], [35.88, 31.85], [35.56, 31.92], [35.56, 32.52]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "moab", "fill_index": 6, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.55, 31.92], [35.88, 31.85], [36.2, 31.82], [36.68, 31.72], [36.82, 31.42], [36.74, 31.1], [36.42, 30.92], [35.95, 30.95], [35.42, 31.02], [35.55, 31.76], [35.55, 31.92]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "edom", "fill_index": 0, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[35.02, 31.0], [35.42, 31.02], [35.95, 30.95], [36.42, 30.92], [36.72, 30.52], [36.68, 30.05], [36.35, 29.72], [35.65, 29.66], [35.12, 29.66], [34.92, 29.75], [34.98, 30.35], [35.02, 31.0]]]
      }
    },
    {
      "type": "Feature",
      "properties": { "id": "midian", "fill_index": 3, "source": "original-cc0" },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[34.7, 29.66], [35.65, 29.66], [36.35, 29.72], [37.05, 29.62], [37.95, 29.45], [37.95, 26.5], [34.4, 26.5], [34.7, 29.66]]]
      }
    }
  ]
}
```

### Step 2.4: Create `data/eras/exodus/routes.geojson`
Create `data/eras/exodus/routes.geojson` verbatim with the 3 competing Exodus route hypotheses (`alternate_group: "exodus_route"`) plus the shared post-Kadesh Transjordan journey (`group: "exodus_canaan"`, always shown alongside whichever Sinai hypothesis is selected):

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {
        "id": "route_exodus_south",
        "alternate_group": "exodus_route",
        "variant": "exodus_south",
        "direction": "forward",
        "confidence": "traditional",
        "source": "original-cc0"
      },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [31.833, 30.799],
          [32.16, 30.55],
          [32.42, 30.44],
          [32.5, 30.08],
          [32.68, 29.92],
          [32.78, 29.62],
          [32.92, 29.36],
          [33.05, 29.15],
          [33.32, 28.9],
          [33.63, 28.72],
          [33.975, 28.539],
          [34.26, 28.88],
          [34.48, 29.22],
          [34.82, 29.52],
          [34.98, 29.58],
          [34.75, 29.98],
          [34.56, 30.35],
          [34.421, 30.648]
        ]
      }
    },
    {
      "type": "Feature",
      "properties": {
        "id": "route_exodus_north",
        "alternate_group": "exodus_route",
        "variant": "exodus_north",
        "direction": "forward",
        "confidence": "disputed",
        "source": "original-cc0"
      },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [31.833, 30.799],
          [32.16, 30.88],
          [32.48, 30.92],
          [32.98, 31.02],
          [33.52, 30.96],
          [33.85, 30.82],
          [34.03, 30.65],
          [34.23, 30.65],
          [34.421, 30.648]
        ]
      }
    },
    {
      "type": "Feature",
      "properties": {
        "id": "route_exodus_midian",
        "alternate_group": "exodus_route",
        "variant": "exodus_midian",
        "direction": "forward",
        "confidence": "disputed",
        "source": "original-cc0"
      },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [31.833, 30.799],
          [32.16, 30.55],
          [32.56, 30.28],
          [33.15, 29.98],
          [33.85, 29.6],
          [34.38, 29.22],
          [34.65, 29.02],
          [34.86, 28.98],
          [35.06, 28.86],
          [35.305, 28.654],
          [35.15, 29.02],
          [35.04, 29.36],
          [34.98, 29.58]
        ]
      }
    },
    {
      "type": "Feature",
      "properties": {
        "id": "route_exodus_canaan",
        "group": "exodus_canaan",
        "direction": "forward",
        "confidence": "traditional",
        "source": "original-cc0"
      },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [34.421, 30.648],
          [34.72, 30.48],
          [35.05, 30.22],
          [35.22, 29.92],
          [34.98, 29.58],
          [35.42, 29.68],
          [35.85, 29.98],
          [36.02, 30.42],
          [36.1, 30.88],
          [36.14, 31.32],
          [35.98, 31.52],
          [35.783, 31.501],
          [35.809, 31.801],
          [35.725, 31.768],
          [35.58, 31.83]
        ]
      }
    }
  ]
}
```

### Done Check (WP-2)
Run:
```bash
node -e 'for (const f of ["data/places.geojson","data/eras/exodus/regions.geojson","data/eras/exodus/routes.geojson"]) { const j = JSON.parse(require("fs").readFileSync(f,"utf8")); console.log(f, j.features.length, "features"); }'
```
Expected: prints `data/places.geojson 156 features`, `data/eras/exodus/regions.geojson 6 features`, `data/eras/exodus/routes.geojson 4 features`.

---

## 3. WP-3: Decoupled 4-Language Translations (`i18n/{en,es,he,ar}.json`)

In each of the 4 files:
1. Update the existing `"philadelphia"` entry in `"places"` to include the `"exodus"` era override (preserving the NT default name unchanged!).
2. Add the exact new keys below to `"maps"`, `"places"`, `"regions"`, and `"ui"`. Do NOT modify any other existing keys.

### Step 3.1: `i18n/en.json`
- **`maps`**:
  ```json
  "exodus": { "title": "The Exodus and Wilderness Wanderings" }
  ```
- **Replace existing `places.philadelphia`**:
  ```json
  "philadelphia": { "default": "Philadelphia", "eras": { "exodus": "Rabbah" } }
  ```
- **Append to `places`** (28 new keys):
  ```json
  "ramses": "Ramses",
  "pithom": "Pithom",
  "succoth": "Succoth",
  "on_heliopolis": "On (Heliopolis)",
  "memphis": "Memphis",
  "etham": "Etham",
  "migdol": "Migdol",
  "pi_hahiroth": "Pi-hahiroth",
  "marah": "Marah",
  "elim": "Elim",
  "rephidim": "Rephidim",
  "mount_sinai_jebel_musa": { "default": "Mount Sinai (Jebel Musa)", "short": "Mount Sinai" },
  "mount_sinai_jebel_helal": { "default": "Mount Sinai (Jebel Helal)", "short": "Mount Sinai" },
  "mount_sinai_jabal_al_lawz": { "default": "Mount Sinai (Jabal al-Lawz)", "short": "Mount Sinai" },
  "kadesh_barnea": "Kadesh-barnea",
  "ezion_geber": "Ezion-geber",
  "mount_hor": "Mount Hor",
  "arad": "Arad",
  "punon": "Punon",
  "bozrah": "Bozrah",
  "kir_hareseth": "Kir-hareseth",
  "dibon": "Dibon",
  "heshbon": "Heshbon",
  "mount_nebo": "Mount Nebo",
  "nile_river": "Nile River",
  "red_sea": "Red Sea",
  "gulf_of_suez": "Gulf of Suez",
  "gulf_of_aqaba": "Gulf of Aqaba"
  ```
- **Append to `regions`** (7 new keys):
  ```json
  "goshen": "Goshen",
  "canaan": "Canaan",
  "sinai_wilderness": "Wilderness of Sinai",
  "edom": "Edom",
  "moab": "Moab",
  "ammon": "Ammon",
  "midian": "Midian"
  ```
- **Append to `ui`** (9 new keys):
  ```json
  "layer_routes": "Exodus Routes",
  "legend_exodus_south": "Traditional Route (Southern Sinai)",
  "legend_exodus_north": "Northern Route (Way of Shur)",
  "legend_exodus_midian": "Arabian Route (Midian)",
  "legend_exodus_canaan": "Journey to Canaan (Num 20–21)",
  "variant_group_exodus_route": "Exodus Route & Mt. Sinai",
  "variant_exodus_south": "Traditional (Jebel Musa)",
  "variant_exodus_north": "Northern (Jebel Helal)",
  "variant_exodus_midian": "Midian (Jabal al-Lawz)"
  ```

### Step 3.2: `i18n/es.json`
- **`maps`**:
  ```json
  "exodus": { "title": "El Éxodo y la travesía por el desierto" }
  ```
- **Replace existing `places.philadelphia`**:
  ```json
  "philadelphia": { "default": "Filadelfia", "eras": { "exodus": "Rabá" } }
  ```
- **Append to `places`**:
  ```json
  "ramses": "Ramsés",
  "pithom": "Pitón",
  "succoth": "Sucot",
  "on_heliopolis": "On (Heliópolis)",
  "memphis": "Menfis",
  "etham": "Etam",
  "migdol": "Migdol",
  "pi_hahiroth": "Pi-hahirot",
  "marah": "Mara",
  "elim": "Elim",
  "rephidim": "Refidim",
  "mount_sinai_jebel_musa": { "default": "Monte Sinaí (Yebel Musa)", "short": "Monte Sinaí" },
  "mount_sinai_jebel_helal": { "default": "Monte Sinaí (Yebel Helal)", "short": "Monte Sinaí" },
  "mount_sinai_jabal_al_lawz": { "default": "Monte Sinaí (Yabal al-Lawz)", "short": "Monte Sinaí" },
  "kadesh_barnea": "Cades-barnea",
  "ezion_geber": "Ezión-geber",
  "mount_hor": "Monte Hor",
  "arad": "Arad",
  "punon": "Punón",
  "bozrah": "Bosra",
  "kir_hareseth": "Kir-hareset",
  "dibon": "Dibón",
  "heshbon": "Hesbón",
  "mount_nebo": "Monte Nebo",
  "nile_river": "Río Nilo",
  "red_sea": "Mar Rojo",
  "gulf_of_suez": "Golfo de Suez",
  "gulf_of_aqaba": "Golfo de Áqaba"
  ```
- **Append to `regions`**:
  ```json
  "goshen": "Gosén",
  "canaan": "Canaán",
  "sinai_wilderness": "Desierto de Sinaí",
  "edom": "Edom",
  "moab": "Moab",
  "ammon": "Amón",
  "midian": "Madián"
  ```
- **Append to `ui`**:
  ```json
  "layer_routes": "Rutas del Éxodo",
  "legend_exodus_south": "Ruta tradicional (Sinaí sur)",
  "legend_exodus_north": "Ruta norte (Camino de Shur)",
  "legend_exodus_midian": "Ruta árabe (Madián)",
  "legend_exodus_canaan": "Hacia Canaán (Nm 20–21)",
  "variant_group_exodus_route": "Ruta del Éxodo y Sinaí",
  "variant_exodus_south": "Tradicional (Yebel Musa)",
  "variant_exodus_north": "Norte (Yebel Helal)",
  "variant_exodus_midian": "Madián (Yabal al-Lawz)"
  ```

### Step 3.3: `i18n/he.json`
- **`maps`**:
  ```json
  "exodus": { "title": "יציאת מצרים והנדודים במדבר" }
  ```
- **Replace existing `places.philadelphia`**:
  ```json
  "philadelphia": { "default": "פילדלפיה", "eras": { "exodus": "רבה" } }
  ```
- **Append to `places`**:
  ```json
  "ramses": "רעמסס",
  "pithom": "פיתום",
  "succoth": "סוכות",
  "on_heliopolis": "און (הליופוליס)",
  "memphis": "נוף (ממפיס)",
  "etham": "אתם",
  "migdol": "מגדול",
  "pi_hahiroth": "פי החירות",
  "marah": "מרה",
  "elim": "אילים",
  "rephidim": "רפידים",
  "mount_sinai_jebel_musa": { "default": "הר סיני (ג׳בל מוסא)", "short": "הר סיני" },
  "mount_sinai_jebel_helal": { "default": "הר סיני (ג׳בל הלאל)", "short": "הר סיני" },
  "mount_sinai_jabal_al_lawz": { "default": "הר סיני (ג׳בל א-לוז)", "short": "הר סיני" },
  "kadesh_barnea": "קדש ברנע",
  "ezion_geber": "עציון גבר",
  "mount_hor": "הר ההר",
  "arad": "ערד",
  "punon": "פונון",
  "bozrah": "בצרה",
  "kir_hareseth": "קיר חרשת",
  "dibon": "דיבון",
  "heshbon": "חשבון",
  "mount_nebo": "הר נבו",
  "nile_river": "נהר הנילוס",
  "red_sea": "ים סוף",
  "gulf_of_suez": "מפרץ סואץ",
  "gulf_of_aqaba": "מפרץ אילת"
  ```
- **Append to `regions`**:
  ```json
  "goshen": "גושן",
  "canaan": "כנען",
  "sinai_wilderness": "מדבר סיני",
  "edom": "אדום",
  "moab": "מואב",
  "ammon": "עמון",
  "midian": "מדין"
  ```
- **Append to `ui`**:
  ```json
  "layer_routes": "מסלולי יציאת מצרים",
  "legend_exodus_south": "מסלול מסורתי (דרום סיני)",
  "legend_exodus_north": "מסלול צפוני (דרך שור)",
  "legend_exodus_midian": "מסלול ערבי (מדין)",
  "legend_exodus_canaan": "המסע לכנען (במדבר כ׳–כ״א)",
  "variant_group_exodus_route": "מסלול יציאת מצרים והר סיני",
  "variant_exodus_south": "מסורתי (ג׳בל מוסא)",
  "variant_exodus_north": "צפוני (ג׳בל הלאל)",
  "variant_exodus_midian": "מדין (ג׳בל א-לוז)"
  ```

### Step 3.4: `i18n/ar.json`
- **`maps`**:
  ```json
  "exodus": { "title": "الخروج والتيه في البرية" }
  ```
- **Replace existing `places.philadelphia`**:
  ```json
  "philadelphia": { "default": "فيلادلفيا", "eras": { "exodus": "ربة عمون" } }
  ```
- **Append to `places`**:
  ```json
  "ramses": "رعمسيس",
  "pithom": "فيثوم",
  "succoth": "سكوت",
  "on_heliopolis": "أون (هليوبوليس)",
  "memphis": "منف",
  "etham": "إيثام",
  "migdol": "مجدل",
  "pi_hahiroth": "فم الحيروث",
  "marah": "مارة",
  "elim": "إيليم",
  "rephidim": "رفيديم",
  "mount_sinai_jebel_musa": { "default": "جبل سيناء (جبل موسى)", "short": "جبل سيناء" },
  "mount_sinai_jebel_helal": { "default": "جبل سيناء (جبل حلال)", "short": "جبل سيناء" },
  "mount_sinai_jabal_al_lawz": { "default": "جبل سيناء (جبل اللوز)", "short": "جبل سيناء" },
  "kadesh_barnea": "قادش برنيع",
  "ezion_geber": "عصيون جابر",
  "mount_hor": "جبل هور",
  "arad": "عراد",
  "punon": "فونون",
  "bozrah": "بصرة",
  "kir_hareseth": "قير حارسة",
  "dibon": "ديبون",
  "heshbon": "حشبون",
  "mount_nebo": "جبل نبو",
  "nile_river": "نهر النيل",
  "red_sea": "البحر الأحمر",
  "gulf_of_suez": "خليج السويس",
  "gulf_of_aqaba": "خليج العقبة"
  ```
- **Append to `regions`**:
  ```json
  "goshen": "جاسان",
  "canaan": "كنعان",
  "sinai_wilderness": "برية سيناء",
  "edom": "أدوم",
  "moab": "مؤاب",
  "ammon": "عمون",
  "midian": "مديان"
  ```
- **Append to `ui`**:
  ```json
  "layer_routes": "مسارات الخروج",
  "legend_exodus_south": "المسار التقليدي (جنوب سيناء)",
  "legend_exodus_north": "المسار الشمالي (طريق شور)",
  "legend_exodus_midian": "المسار العربي (مديان)",
  "legend_exodus_canaan": "نحو كنعان (عد ٢٠–٢١)",
  "variant_group_exodus_route": "مسار الخروج وجبل سيناء",
  "variant_exodus_south": "التقليدي (جبل موسى)",
  "variant_exodus_north": "الشمالي (جبل حلال)",
  "variant_exodus_midian": "مديان (جبل اللوز)"
  ```

### Done Check (WP-3)
Run:
```bash
npm run validate
```
Expected: `Validation passed` with exit code `0` (verifying 100% key parity across `en`, `es`, `he`, `ar`).

---

## 4. WP-4: `maps/exodus.map.json`, Bundle Compilation & Print Exports

### Step 4.1: Create `maps/exodus.map.json`
Create `maps/exodus.map.json` verbatim. Every label override, region polygon, and furniture coordinate has been mathematically and visually verified across all 4 languages (`collisions = 0`, `allVariantCollisions = 0`, `underwater = 0`, `offshoreRiverEnds = 0`, `regionOverlaps = 0`, `regionOutside = 0`):

```json
{
  "id": "exodus",
  "era": "exodus",
  "viewport": {
    "width": 1100,
    "height": 900
  },
  "bounds": {
    "west": 29.6,
    "east": 37.6,
    "south": 27.2,
    "north": 32.5
  },
  "projection": {
    "type": "conicConformal",
    "parallels": [28.5, 31.5],
    "rotate": [-33.6, 0]
  },
  "simplification": {
    "coastline_percent": 35,
    "rivers_percent": 35,
    "lakes_percent": 40,
    "borders_percent": 35,
    "smooth_coastline": false
  },
  "typography": {
    "place": {
      "1": 13.5,
      "2": 12,
      "3": 10.5
    },
    "region": 14,
    "water": 13,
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
    "clipRiversToLand": true
  },
  "legendItems": [
    { "key": "legend_city", "symbol": "city" },
    { "key": "legend_town", "symbol": "town" },
    { "key": "legend_site", "symbol": "site" },
    { "key": "legend_mountain", "symbol": "mountain" },
    { "key": "legend_uncertain", "symbol": "uncertain" },
    { "key": "legend_river", "symbol": "river" },
    { "key": "legend_exodus_south", "symbol": "route", "group": "exodus_south", "direction": "forward" },
    { "key": "legend_exodus_north", "symbol": "route", "group": "exodus_north", "direction": "forward" },
    { "key": "legend_exodus_midian", "symbol": "route", "group": "exodus_midian", "direction": "forward" },
    { "key": "legend_exodus_canaan", "symbol": "route", "group": "exodus_canaan", "direction": "forward" }
  ],
  "layers": [
    { "id": "water_bg", "type": "background", "defaultVisible": true },
    { "id": "land", "type": "polygon", "source": "physical/land-10m.geojson", "defaultVisible": true },
    { "id": "terrain", "type": "polygon", "source": null, "defaultVisible": false, "future": true },
    {
      "id": "regions",
      "type": "polygon",
      "role": "regions",
      "source": "eras/exodus/regions.geojson",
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
          "river_arnon",
          "river_jabbok"
        ]
      },
      "defaultVisible": true
    },
    {
      "id": "water",
      "type": "polygon",
      "source": "physical/lakes-ancient.geojson",
      "filter": {
        "includeIds": ["lake_dead_sea"]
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
      "id": "routes",
      "type": "line",
      "role": "route",
      "source": "eras/exodus/routes.geojson",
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
  "defaultVariants": {
    "exodus_route": "all"
  },
  "labelOverrides": {
    "mediterranean_sea": { "anchor": "center", "dx": -170, "dy": 96 },
    "nile_river": { "anchor": "center", "dx": -16, "dy": 0, "rotation": -84 },
    "red_sea": { "anchor": "center", "dx": 18, "dy": 0 },
    "gulf_of_suez": { "anchor": "center", "dx": -2, "dy": 8, "rotation": 54 },
    "gulf_of_aqaba": { "anchor": "center", "dx": 2, "dy": 10, "rotation": -70 },
    "dead_sea": { "anchor": "center", "dx": 4, "dy": 18, "rotation": -86 },
    "jordan_river": { "anchor": "center", "dx": -7, "dy": -34, "rotation": -84 },
    "river_arnon": { "anchor": "left", "dx": -10, "dy": 13 },
    "river_jabbok": { "anchor": "left", "dx": 10, "dy": -18 },
    "aegyptus": { "anchor": "center", "dx": 140, "dy": 132 },
    "goshen": { "anchor": "center", "dx": 0, "dy": 0 },
    "canaan": { "anchor": "center", "dx": -4, "dy": 6 },
    "sinai_wilderness": { "anchor": "center", "dx": 0, "dy": 0, "twoLine": true },
    "edom": { "anchor": "center", "dx": 16, "dy": 8 },
    "moab": { "anchor": "center", "dx": 30, "dy": 4 },
    "ammon": { "anchor": "center", "dx": 12, "dy": -4 },
    "midian": { "anchor": "center", "dx": 0, "dy": 0 },
    "ramses": { "anchor": "right", "dx": -8, "dy": -2 },
    "pithom": { "anchor": "right", "dx": -8, "dy": 5 },
    "succoth": { "anchor": "center", "dx": -4, "dy": 16 },
    "on_heliopolis": { "anchor": "right", "dx": -8, "dy": 3 },
    "memphis": { "anchor": "right", "dx": -8, "dy": 5 },
    "etham": { "anchor": "left", "dx": 7, "dy": 4 },
    "migdol": { "anchor": "center", "dx": 6, "dy": -12 },
    "pi_hahiroth": { "anchor": "right", "dx": -7, "dy": 5 },
    "marah": { "anchor": "left", "dx": 8, "dy": -4 },
    "elim": { "anchor": "left", "dx": 8, "dy": 8 },
    "rephidim": { "anchor": "left", "dx": 7, "dy": -8 },
    "mount_sinai_jebel_musa": { "anchor": "center", "dx": -6, "dy": 28, "twoLine": true },
    "mount_sinai_jebel_helal": { "anchor": "right", "dx": -12, "dy": 10, "twoLine": true },
    "mount_sinai_jabal_al_lawz": { "anchor": "left", "dx": 10, "dy": 4, "twoLine": true },
    "kadesh_barnea": { "anchor": "center", "dx": 6, "dy": -14 },
    "ezion_geber": { "anchor": "right", "dx": -8, "dy": -6 },
    "mount_hor": { "anchor": "right", "dx": -8, "dy": 4 },
    "gaza": { "anchor": "right", "dx": -8, "dy": 3 },
    "beersheba": { "anchor": "right", "dx": -7, "dy": 6 },
    "hebron": { "anchor": "right", "dx": -8, "dy": 4 },
    "jerusalem": { "anchor": "right", "dx": -8, "dy": 6 },
    "jericho": { "anchor": "right", "dx": -8, "dy": -8 },
    "arad": { "anchor": "center", "dx": 6, "dy": 16 },
    "punon": { "anchor": "left", "dx": 7, "dy": 5 },
    "bozrah": { "anchor": "left", "dx": 7, "dy": 3 },
    "kir_hareseth": { "anchor": "left", "dx": 7, "dy": 8 },
    "dibon": { "anchor": "left", "dx": 7, "dy": -4 },
    "heshbon": { "anchor": "left", "dx": 8, "dy": -4 },
    "mount_nebo": { "anchor": "left", "dx": 10, "dy": 14 },
    "philadelphia": { "anchor": "left", "dx": 8, "dy": 4 }
  },
  "furniture": {
    "title": { "x": 38, "y": 54 },
    "northArrow": { "x": 1038, "y": 86 },
    "scaleBar": { "x": 342, "y": 830, "kmChoices": [50, 100, 150, 200] },
    "legend": { "x": 36, "y": 634, "width": 286, "height": 232 }
  }
}
```

### Done Check (WP-4)
Run:
```bash
npm run build && npm run validate && npm run export:print -- --map exodus
```
Expected:
- `exodus` build output reports:
  - `collisions: 0; all-variant collisions: 0; underwater: 0`
  - `roadWaterHits=0; offshoreRiverEnds=0; regionGaps=0; regionOverlaps=0; regionOutside=0`
  - `dist/bundles/exodus.bundle.json` is `< 150 KB` (expected `~29 KB`).
- `nt-palestine` and `pauls-journeys` also build cleanly with all QC metrics `0`.
- `npm run validate` passes with exit code `0`.
- `export:print` writes all 16 PNGs (`dist/png/exodus/*.png`, 300 DPI) and 16 PDFs (`dist/pdf/exodus/*.pdf`).

---

## 5. WP-5: Regression Tests, Flutter Parity, Docs & Mandatory Visual Verification Gate

### Step 5.1: Add Unit Tests in `scripts/lib/render.test.ts`
Append the following test at the end of `scripts/lib/render.test.ts`:

```ts
test("Phase 2.2: exodus renders unified route/Mt. Sinai hypotheses, distinct route dashes, era name override, and 10-row legend across all 4 languages", () => {
  const bundle = Bundle.parse(loadJson("dist/bundles/exodus.bundle.json"));
  const ntBundle = Bundle.parse(loadJson("dist/bundles/nt-palestine.bundle.json"));
  const en = I18n.parse(loadJson("i18n/en.json"));
  const es = I18n.parse(loadJson("i18n/es.json"));
  const he = I18n.parse(loadJson("i18n/he.json"));
  const ar = I18n.parse(loadJson("i18n/ar.json"));
  const printColor = Theme.parse(loadJson("themes/print-color.json"));
  const printBw = Theme.parse(loadJson("themes/print-bw.json"));

  assert.equal(bundle.viewport.width, 1100);
  assert.equal(bundle.viewport.height, 900);
  assert.ok(bundle.legendItems && bundle.legendItems.length === 10);
  assert.equal(bundle.variants.exodus_route?.default, "all");
  assert.deepEqual(bundle.variants.exodus_route?.options, [
    "exodus_south",
    "exodus_north",
    "exodus_midian",
    "all",
  ]);

  // Default print export ("all") shows all 3 competing routes + shared Journey to Canaan + all 3 Mt. Sinai candidates
  const colorEn = renderSvg(bundle, en, printColor);
  assert.ok(colorEn.includes('data-id="route_exodus_south"'));
  assert.ok(colorEn.includes('data-id="route_exodus_north"'));
  assert.ok(colorEn.includes('data-id="route_exodus_midian"'));
  assert.ok(colorEn.includes('data-id="route_exodus_canaan"'));
  assert.ok(colorEn.includes('stroke="#a83318"') && colorEn.includes('stroke-dasharray="6 3"'));
  assert.ok(colorEn.includes('stroke="#1d5c85"') && colorEn.includes('stroke-dasharray="2.5 3"'));
  assert.ok(colorEn.includes('stroke="#2d6a36"') && colorEn.includes('stroke-dasharray="8 3 1.5 3"'));
  assert.ok(colorEn.includes('stroke="#6b4423"') && colorEn.includes('stroke-dasharray="10 3.5"'));
  assert.ok(colorEn.includes("(Jebel Musa)?"));
  assert.ok(colorEn.includes("(Jebel Helal)?"));
  assert.ok(colorEn.includes("(Jabal al-Lawz)?"));

  // Era-specific override: philadelphia -> Rabbah in exodus, Philadelphia in nt-palestine
  assert.ok(colorEn.includes(">Rabbah</text>"));
  assert.ok(!colorEn.includes(">Philadelphia</text>"));
  const ntEn = renderSvg(ntBundle, en, printColor);
  assert.ok(ntEn.includes(">Philadelphia</text>"));

  // Print B&W retains all 4 distinct dash patterns and does NOT append Region boundary (noInnerBorders: true)
  const bwEn = renderSvg(bundle, en, printBw);
  assert.ok(bwEn.includes('stroke-dasharray="6 3"'));
  assert.ok(bwEn.includes('stroke-dasharray="2.5 3"'));
  assert.ok(bwEn.includes('stroke-dasharray="8 3 1.5 3"'));
  assert.ok(bwEn.includes('stroke-dasharray="10 3.5"'));
  assert.ok(!bwEn.includes(">Region boundary</text>"));

  for (const tr of [en, es, he, ar]) {
    const svg = renderSvg(bundle, tr, printBw, {}, en);
    const lgMatch = svg.match(/<g id="legend"><rect x="[^"]+" y="([^"]+)" width="[^"]+" height="([^"]+)"/);
    assert.ok(lgMatch, `${tr._meta.lang}: missing legend rect`);
    assert.equal(Number(lgMatch[2]), 232, `${tr._meta.lang}: 10-row exodus legend height should be 232`);
  }

  // Unified variant filtering: selecting exodus_midian isolates Midian route + Jabal al-Lawz (short name) + keeps shared Canaan leg
  const midianOnly = renderSvg(bundle, en, printColor, { variants: { exodus_route: "exodus_midian" } });
  assert.ok(midianOnly.includes('data-id="route_exodus_midian"'));
  assert.ok(midianOnly.includes('data-id="route_exodus_canaan"'));
  assert.ok(!midianOnly.includes('data-id="route_exodus_south"'));
  assert.ok(!midianOnly.includes('data-id="route_exodus_north"'));
  assert.ok(midianOnly.includes('data-id="mount_sinai_jabal_al_lawz"'));
  assert.ok(!midianOnly.includes('data-id="mount_sinai_jebel_musa"'));
  assert.ok(!midianOnly.includes('data-id="mount_sinai_jebel_helal"'));
  assert.ok(midianOnly.includes(">Mount Sinai (?)</text>") || midianOnly.includes(">Mount Sinai</tspan>"));
});
```

### Step 5.2: Add Flutter Smoke Paint Test (`packages/flutter_bible_maps/test/models_test.dart`)
Append a test in `packages/flutter_bible_maps/test/models_test.dart` loading `../../dist/bundles/exodus.bundle.json` and painting it cleanly across:
- `en` + `printColor` (default `"all"` variants)
- `en` + `printBw` (default `"all"` variants)
- `ar` + `printColor` (RTL)
- `en` + `printColor` with `variants: const { 'exodus_route': 'exodus_midian' }`

### Step 5.3: Update `README.md` Status
Update the `## Status` section in `README.md` to add a bullet for **Phase 2.2 (`exodus`)**:
> - **Phase 2.2 complete (`exodus`):** The Exodus and Wilderness Wanderings with unified competing route & Mount Sinai hypotheses (`exodus_south` / Jebel Musa, `exodus_north` / Jebel Helal, `exodus_midian` / Jabal al-Lawz) plus shared Transjordan journey to Canaan, era-specific naming (`Rabbah`), distinct color + B&W dash patterns, and full 4-language / Flutter parity. See [docs/PHASE_2_2_DESIGN.md](docs/PHASE_2_2_DESIGN.md).

### Step 5.4: Mandatory Visual Verification Gate (DO NOT SKIP)
Visually inspect **all 5** of these rendered 300-DPI PNG files using `read_file` before committing:
1. `dist/png/exodus/print-color.en.png`
2. `dist/png/exodus/print-bw.en.png`
3. `dist/png/exodus/app-dark.en.png`
4. `dist/png/exodus/print-color.he.png`
5. `dist/png/exodus/print-color.ar.png`

Verify every single item on this checklist:
- [ ] Zero overlapping city, mountain, region, or water labels in any of the 5 PNGs.
- [ ] All 4 routes (`exodus_south`, `exodus_north`, `exodus_midian`, `exodus_canaan`) render dashed with distinct colors in `print-color` / `app-dark` and distinct dash patterns (`6 3`, `2.5 3`, `8 3 1.5 3`, `10 3.5`) in ALL themes, matching the 4 route swatches in the Legend identically.
- [ ] All 3 Mount Sinai candidates (`Jebel Musa`, `Jebel Helal`, `Jabal al-Lawz`) render as hollow/uncertain triangles with legible two-line labels and zero overlap with routes or water labels.
- [ ] Soft translucent fills appear for Egypt, Canaan, Ammon, Moab, Edom, and Midian with no hard internal borders (`noInnerBorders: true`), while the Sinai Peninsula stays neutral parchment / white.
- [ ] `Rabbah` (and `Rabá`, `רבה`, `ربة عمون`) renders cleanly in Ammon on `exodus` without affecting `Philadelphia` on `nt-palestine`.
- [ ] Title cartouche (top-left), North arrow (top-right), Legend (bottom-left, 10 rows, zero clipped text), and Scale bar (bottom-center-left, showing km + mi with midpoints) all clear the neatline frame and all map labels.
- [ ] Hebrew (`he`) and Arabic (`ar`) render cleanly RTL with Noto fonts, zero faux-italic slanting, and proper Arabic `؟` punctuation on uncertain sites.
- [ ] If ANY visual flaw is spotted, fix the specific coordinate/override, re-run `npm run build && npm run export:print -- --map exodus`, and re-inspect the affected PNG before committing.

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
Phase 2.2: exodus map and variant-aware route styling
```
Then **STOP** and report the completed artifacts and PNG paths to the user for visual review before proceeding to Phase 2.3 (`twelve-tribes`).
