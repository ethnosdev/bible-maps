# Visual Audit Round 2: `exodus` (The Exodus and Wilderness Wanderings)

**Status:** Approved audit report & implementation plan (ready for review before execution).  
**Input Notes:** [`docs/visual-audit/round_2/human_check.md`](./human_check.md) (General + Exodus sections) + independent visual, cartographic, and i18n inspection of `dist/png/exodus/*` across all 4 themes (`app-light`, `app-dark`, `print-color`, `print-bw`) and all 4 languages (`en`, `es`, `he`, `ar`).

---

## 1. Audit Report: Answers to Human Questions

### General Notes

1. **Centering region labels when there is plenty of room**
   - Confirmed on `exodus`: `AMMON` sits right up against the eastern border of Ammon (`x = 933.6` vs. eastern polygon edge at `x = 974`, pushed east by `dx: 12`).
   - **Decision:** Keep the historically accurate eastern boundaries of Ammon, Moab, and Edom unchanged (do not artificially widen them for label padding), and nudge `AMMON` slightly inward away from the border.

2. **Smoothing sharp / right-angle SVG region borders using Bézier curves (without adding GeoJSON data points)**
   - **Feasibility:** Yes — **100% compatible with all renderers.** Both the SVG renderer (`scripts/lib/render.ts`, web demo, Resvg/Chromium print export) and `flutter_bible_maps` (`svg_path_parser.dart`) already natively support `Q`/`C` SVG Bézier path commands.
   - **Approach:** Implement an opt-in symmetric quadratic Bézier (`Q`) corner-rounding pass on coarse *inland* region arcs during SVG path emission in `scripts/build-bundles.ts` (zero extra vertices in `regions.geojson`), leaving Natural Earth coastlines, river-following edges, and multi-region triple junctions pinned. Because midpoint/symmetric `Q` rounding is mathematically identical forward and backward, adjacent regions and `print-bw` `innerBorders` share the exact same watertight curves with zero sliver gaps or overlaps.
   - **Decision:** Implement at engine level (reusing the existing `layer.smooth: true` schema flag on `polygon` layers) and enable on `exodus` first so it is ready for rollout to other maps.

3. **Modern / anachronistic place and water names**
   - **`Mediterranean Sea` → `Great Sea`:** Anachronistic (*Mare Mediterraneum* is post-classical). All 4 `i18n/*.json` files *already* translate this as `"Great Sea"` (`Mar Grande` / `הים הגדול` / `البحر الكبير`, Num 34:6–7) for `ancient-near-east`, `twelve-tribes`, `monarchy`, and `ot-empires` — `"exodus"` was simply omitted.
   - **`Dead Sea` → `Salt Sea`:** Anachronistic ("Dead Sea" is Greco-Roman). `en`, `es`, and `ar` *already* translate this as `"Salt Sea"` (`Mar Salado` / `بحر الملح`, Num 34:3; Hebrew already renders `ים המלח`) for other OT eras — `"exodus"` was simply omitted.
   - **`Gulf of Suez` and `Gulf of Aqaba`:** Both are medieval/modern Arabic names (*al-Suways*, *al-ʿAqabah*); no distinct Bronze Age/biblical names are attested for them separately from *Yam Suph* (1 Kgs 9:26 calls the Gulf of Aqaba at Ezion-geber *Yam Suph*). **Decision:** Remove both labels from `exodus`.
   - **`Red Sea` and `Nile River`:** Keep as standard English/Spanish/Arabic biblical translations (Hebrew already renders `ים סוף` for *Yam Suph*).
   - **Parenthetical disambiguators & `Jerusalem`:** Keep `On (Heliopolis)` and the 3 competing Mount Sinai identifiers (`Jebel Musa`, `Jebel Helal`, `Jabal al-Lawz`), keep `Jerusalem` (attested as *Urusalim* in ~1350 BC Amarna letters and Josh 10:1), and fix the missing `"exodus"` key in `i18n/ar.json` so Arabic renders biblical **`أورشليم`** instead of falling back to modern **`القدس`**.

### Exodus-Specific Questions

4. **Rosetta Branch ("river on the left of Goshen") does not reach the sea**
   - **Confirmed bug.** In `data/physical/rivers-10m.geojson`, `river_rosetta_branch` terminates at `[30.3985, 31.4434]` (~5.8 px / 5.3 km inland), whereas the Mediterranean coastline in `land-10m.geojson` reaches `31.4912°N` at the Rosetta promontory.
   - **Fix:** Extend the terminal coordinate slightly past the shoreline (e.g., to `[30.39, 31.50]`) in `data/physical/rivers-10m.geojson` and persist the patch in `scripts/fetch-physical.ts`; `clipRiversToLand: true` trims it flush to the coast.

5. **Bottom-right strip of light brown on Egypt — historical fact or bug?**
   - **Digitization bug, not historical.** In `data/eras/exodus/regions.geojson`, `aegyptus`'s eastern edge runs straight from `[33.15, 28.5]` to `[33.8, 26.5]`. Below ~28.1°N, Egypt's Red Sea coastline bulges east to ~33.35–33.6°E, so the straight polygon edge slices *inland* west of the coast and leaves an uncolored wedge of Egyptian land.
   - **Fix:** Route `aegyptus`'s eastern edge down the middle of the Gulf of Suez / Red Sea water so `clipToLand: true` hugs Egypt's exact shoreline cleanly to the bottom edge.

6. **Weird triangle on the Edom / Midian border — historical fact or bug?**
   - **Polygon mismatch bug, not historical.** In `data/eras/exodus/regions.geojson`, `edom`'s southern edge stops at `[35.12, 29.66]` and angles NW to `[34.92, 29.75]`, while `midian` runs horizontally west at `29.66°N` to `[34.7, 29.66]`. This leaves an uncolored triangular notch right above Ezion-geber *and* bleeds a sliver of Midian across the head of the Gulf of Aqaba onto the Sinai coast.
   - Historically, Ezion-geber lay in Edom (1 Kgs 9:26) and Midian lay east/south along the Arabian shore. **Fix:** Join `edom` and `midian` cleanly at the head of the Gulf of Aqaba (`~[34.98, 29.55]`), with no Midian west of the Gulf.

7. **Region colors not painted cleanly under the Jordan River**
   - **Confirmed bug.** `river_jordan` meanders across 28 vertices between `35.528°E` and `35.578°E`, whereas `canaan` (`[35.62, 33.2] → [35.56, 32.1] → [35.55, 31.76]`), `ammon` (`35.56°E`), and `moab` (`35.55°E`) use straight vertical segments — causing Canaan's green fill to bleed visibly east of the river and leaving sliver gaps.
   - **Fix:** Align `canaan`'s eastern edge and `ammon`/`moab`'s western edges directly to `river_jordan`'s exact vertices.

---

## 2. Independent Visual Audit Findings (Additional Fixes Locked In)

1. **`GOSHEN` is in the wrong half of the Nile Delta:** Currently placed at `[31.03, 31.06]` (central/western Delta, between the Rosetta and Damietta branches). Biblically (Gen 45:10, 47:11; Exod 1:11), Goshen was in the **eastern Nile Delta** (around Ramses, Pithom, Succoth). **Fix:** Move `GOSHEN` into the open eastern Delta pocket north of Ramses and east of the Damietta branch (`x ≈ 325, y ≈ 268`, verified clear across all 4 languages).
2. **Label–route & label–coastline collisions (missed by soft-penalty QC):**
   - **`Succoth`**: Sliced directly by green `route_exodus_midian` in all 4 languages (`Succoth`, `Sucot`, `סוכות`, `سكوت`).
   - **`Dibon`**: Struck directly by brown `route_exodus_canaan` in Hebrew (`דיבון`) and Arabic (`ديبون`), and cramped inside the route's U-hook in `en`/`es`.
   - **`Migdol (?)`**: Sits directly on top of the northern Sinai lagoon/coastline.
   - **`Ezion-geber`**: Grazed by red `route_exodus_south` (especially Arabic `عصيون جابر`).
   - **`Mount Nebo`**: Its leader line crosses directly over `route_exodus_canaan`.
3. **`route_exodus_canaan` cuts inside Edom's western edge** on the Kadesh-barnea → Ezion-geber leg (`[35.22, 29.92]` vs. Edom's western border `~34.95°E`), conflicting with Num 20:14–21 (Edom refused Israel passage). **Fix:** Pull that leg slightly west to skirt outside Edom's border.
4. **Top-right strip north of Ammon (`32.52°N–32.7°N`):** Keep neutral land above Ammon (historically Gilead/Bashan), and let Bézier smoothing curve Ammon's northern frontier organically so it looks natural rather than flatly cut off.
5. **`print-bw` missing outer inland borders:** Dotted borders currently only appear between touching regions (`Ammon/Moab/Edom/Midian`), leaving Egypt, Canaan, and the eastern desert frontiers borderless in `print-bw`. **Fix:** Enable `"includeOuterLandBorders": true` on `exodus`'s `regions` layer (matching `twelve-tribes` and `monarchy`).
6. **Legend diamond label:** Currently `"Fortress or site"` (`legend_site`), though Exodus diamond markers are wilderness stops/oases (`Marah`, `Elim`, `Rephidim`, `Kadesh-barnea`). **Fix:** Switch to `"legend_site_landmark"` (`"Site or landmark"`, already translated in all 4 `i18n/*.json` files).

---

## 3. Implementation Plan

### WP-1: Engine — Symmetric Bézier (`Q`) Region Smoothing (`scripts/lib/geom.ts`, `scripts/build-bundles.ts`)

**Goal:** When a `polygon` layer sets `"smooth": true` (already allowed by `MapConfig` in `scripts/lib/schemas.ts`), emit smooth quadratic Bézier (`Q`) SVG path strings for coarse inland region arcs and matching `innerBorders`, with **zero extra GeoJSON vertices**.

**Algorithm (`roundPolygonPath` / `roundPolylinePath` in `scripts/lib/geom.ts`):**
1. Build a pinned-vertex predicate for projected viewport vertices `(x, y)` (quantized to `0.2 px` for topology matching):
   - **Viewport clip-box edges:** `x <= 2 || x >= W - 2 || y <= 2 || y >= H - 2`.
   - **Coastline vertices:** Any vertex within `0.8 px` of any `land` polygon boundary segment/vertex (so Natural Earth coastlines remain 100% unaltered).
   - **River-following vertices:** Any vertex within `0.8 px` of any `rivers` polyline vertex (so Jordan River boundaries stay tightly glued under the river).
   - **Topological junctions:** Build an undirected edge adjacency map over all clipped region rings (deduplicated at `0.2 px`). Any vertex with undirected degree `>= 3` (triple junctions and T-junctions where an inland border meets a coastline or another region) is pinned.
2. For each unpinned vertex `B` between `A` and `C` in a closed polygon ring or open `innerBorders` chain:
   - Let `d1 = |B - A|`, `d2 = |C - B|`.
   - If `min(d1, d2) < 6` px or turn angle `< 4°`, keep `B` as a straight `L` vertex.
   - Otherwise compute symmetric radius `r = Math.min(20, 0.42 * Math.min(d1, d2))`:
     - `P1 = B + (A - B) * (r / d1)`
     - `P2 = B + (C - B) * (r / d2)`
     - Emit `L P1 Q B P2`.
   - **Why it is watertight:** Reversing `A → B → C` to `C → B → A` swaps `d1`/`d2`, leaves `r` identical, and swaps `P1`/`P2`, producing the exact reversed quadratic Bézier `Q(P2, B, P1)`. Shared boundaries between two regions and mapshaper's `-innerlines` output use the exact same pinned-vertex set and therefore trace identical curves.
3. Add unit tests in `scripts/lib/geom.test.ts` verifying:
   - Forward and reverse traversal of a shared edge produce identical curve control/end points.
   - Pinned triple junctions, coastline vertices, and river vertices are never moved.
   - Closed rings and open polylines emit valid SVG `M`/`L`/`Q`/`Z` syntax.
4. Update `docs/BUNDLE_FORMAT.md` polygon `d` / `innerBorders` notes to document `Q` curves alongside `M`/`L`/`Z` (noting existing native support in `render.ts` and `flutter_bible_maps`).

### WP-2: Physical Hydrography Fix (`data/physical/rivers-10m.geojson`, `scripts/fetch-physical.ts`)

1. In `data/physical/rivers-10m.geojson`, extend `river_rosetta_branch`'s final coordinate from `[30.3985, 31.4434]` north to `[30.39, 31.50]` (crossing the Rosetta promontory coastline at `31.4912°N` so `clipRiversToLand: true` trims it cleanly flush to the sea).
2. Add the same deterministic post-processing fix in `scripts/fetch-physical.ts` (when writing `rivers-10m.geojson`) so future `npm run fetch:physical` runs preserve the fix.

### WP-3: Exodus Region & Route Geometry Fixes (`data/eras/exodus/regions.geojson`, `data/eras/exodus/routes.geojson`)

1. **`data/eras/exodus/regions.geojson`:**
   - **`aegyptus`:** Update the southern Gulf of Suez / Red Sea eastern edge so it runs through open water east of Egypt's coast (`~32.55, 29.95 → 32.90, 29.0 → 33.40, 28.15 → 33.90, 27.4 → 34.15, 26.5`, staying west of Sinai's coast at `33.7–34.25°E`). `clipToLand: true` will fill Egypt cleanly to the entire western Red Sea shoreline with zero uncolored strip and zero bleed onto Sinai.
   - **`edom` & `midian`:** Close the triangular notch and remove Midian's Sinai spillover:
     - `edom` meets the Gulf of Aqaba head cleanly at `[34.96, 29.54]` (replacing `[35.12, 29.66], [34.92, 29.75]`) and shares its southern border directly with `midian` (`[34.96, 29.54] → [35.65, 29.66] → [36.35, 29.72]`).
     - `midian` starts at `[34.96, 29.54]` (or slightly offshore inside the Gulf of Aqaba at `[34.94, 29.50]` → `[34.96, 29.54]`, keeping west edge inside the Gulf of Aqaba water down to `[34.65, 28.2] → [34.4, 26.5]`), sharing `[34.96, 29.54] → [35.65, 29.66] → [36.35, 29.72]` identically with `edom` so `clipToLand` trims cleanly along the Arabian coast with zero bleed onto Sinai.
   - **`canaan`, `ammon`, `moab` along `river_jordan`:**
     - Replace the straight Jordan segments in `canaan` (`31.76°N–32.724°N`), `ammon` (`31.92°N–32.52°N`), and `moab` (`31.76°N–31.92°N`) with the exact shared vertices from `river_jordan` in `data/physical/rivers-10m.geojson` (matching `35.559, 31.76` up through `35.578, 32.724`).
     - Ensure `canaan` and `moab` still meet cleanly at `[35.559, 31.76]` (north end of Dead Sea) and `[35.42, 31.02]` (south end of Dead Sea), and keep `ammon`'s northern frontier curving organically at `~32.52°N` (leaving the top-right strip neutral land).
     - Preserve the historical eastern boundaries of `ammon`, `moab`, and `edom` without artificial widening.
2. **`data/eras/exodus/routes.geojson`:**
   - Pull the Kadesh-barnea → Ezion-geber leg of `route_exodus_canaan` slightly west so it stays outside `edom`'s western border (`~34.95°E`): replace `[34.421, 30.648], [34.72, 30.48], [35.05, 30.22], [35.22, 29.92], [34.98, 29.58]` with a gentle curve staying west of `~34.92°E` (e.g., `[34.421, 30.648], [34.62, 30.36], [34.80, 30.02], [34.92, 29.74], [34.98, 29.58]`), while keeping clear separation from `route_exodus_south`'s straighter northward leg (`[34.98, 29.58] → [34.75, 29.98] → [34.56, 30.35] → [34.421, 30.648]`).

### WP-4: Historical Naming & i18n Updates (`i18n/en.json`, `es.json`, `he.json`, `ar.json`, `data/places.geojson`)

1. **`i18n/en.json`:**
   - `places.mediterranean_sea.eras`: add `"exodus": "Great Sea"`.
   - `places.dead_sea.eras`: add `"exodus": "Salt Sea"`.
2. **`i18n/es.json`:**
   - `places.mediterranean_sea.eras`: add `"exodus": "Mar Grande"`.
   - `places.dead_sea.eras`: add `"exodus": "Mar Salado"`.
3. **`i18n/he.json`:**
   - `places.mediterranean_sea.eras`: add `"exodus": "הים הגדול"`. (`dead_sea` is already `"ים המלח"`.)
4. **`i18n/ar.json`:**
   - `places.mediterranean_sea.eras`: add `"exodus": "البحر الكبير"`.
   - `places.dead_sea.eras`: add `"exodus": "بحر الملح"`.
   - `places.jerusalem.eras`: add `"exodus": "أورشليم"`.
5. **Remove modern gulf labels from Exodus:**
   - Exclude `gulf_of_suez` and `gulf_of_aqaba` from `maps/exodus.map.json` (`water_labels` layer `filter.excludeIds: ["gulf_of_suez", "gulf_of_aqaba"]`, and remove their `labelOverrides`), or remove `"exodus"` from their `eras` array in `data/places.geojson` (note: check `validate.ts` so no unused-place or orphaned-i18n error triggers; excluding via `maps/exodus.map.json` `excludeIds` keeps `places.geojson` and `i18n/*.json` schema-clean without breaking cross-checks).

### WP-5: Map Config, Label Positioning & Legend (`maps/exodus.map.json`)

1. **`regions` layer:**
   - Add `"smooth": true` (enables WP-1 Bézier region border smoothing).
   - Add `"includeOuterLandBorders": true` (enables dotted inland region borders along Egypt/Sinai, Canaan/Sinai, and eastern Transjordan edges in `print-bw`).
2. **`legendItems`:**
   - Replace `{ "key": "legend_site", "symbol": "site" }` with `{ "key": "legend_site_landmark", "symbol": "site" }`.
3. **`labelOverrides` (and `labelOverridesByLang` where RTL differs):**
   - Remove `gulf_of_suez` and `gulf_of_aqaba` entries.
   - **`ammon`:** Shift slightly west inward from the eastern border (e.g., from `dx: 12, dy: -4` toward `dx: -4, dy: -4` or `dx: 0, dy: -6`, tuned to clear `Rabbah` and `Jabbok R.` in all 4 languages).
   - **`goshen`:** Move to the eastern Nile Delta north of `Ramses` and east of `river_damietta_branch` (update `goshen` coordinate in `data/places.geojson` to `~[31.88, 31.02]` since `goshen` is only used in `exodus`, or adjust via `labelOverrides` — updating `places.geojson` to `[31.88, 31.02]` is cleaner so its canonical geographic anchor is historically accurate!).
   - **`succoth`:** Move off `route_exodus_midian` (e.g., place above-right or slightly northeast of the dot, clear of both `route_exodus_south` and `route_exodus_midian`, or test `anchor: "right"` / `anchor: "left"` above the routes in all 4 languages).
   - **`dibon`:** Move cleanly outside `route_exodus_canaan`'s U-hook (e.g., `anchor: "right", dx: -8, dy: 2` or south-west of the dot, clear of `Arnon R.` and the route in `en`, `es`, `he`, and `ar`).
   - **`migdol`:** Shift slightly south or north clear of the Mediterranean lagoon coastline and `route_exodus_north` (e.g., `dy: -16` into open water/shoreline-free margin or `dy: 14` below the route if clear).
   - **`ezion_geber`:** Increase clearance from `route_exodus_south` (e.g., shift slightly further left/down `dx: -10, dy: 12`, checking `ar` `عصيون جابر`).
   - **`mount_nebo`:** Adjust placement/leader so neither the label nor its leader crosses `route_exodus_canaan` (or adjust `route_exodus_canaan`'s `dibon → heshbon` curve slightly to leave a clean east-side corridor for `Mount Nebo`).

---

## 4. Verification Checklist (for Execution Phase)

Once approved for implementation, run:

```sh
npm test
npm run build:bundles -- exodus
npm run render:svg
npm run validate
npm run check:layout -- --map exodus
npm run export:print -- --map exodus
```

Visually inspect at high resolution across `app-light.en.png`, `app-dark.en.png`, `print-color.en.png`, `print-bw.en.png`, `app-light.es.png`, `app-light.he.png`, and `app-light.ar.png`:

- [ ] Rosetta Branch reaches the Mediterranean ("Great Sea") shoreline cleanly with zero gap.
- [ ] `Great Sea` and `Salt Sea` appear in all 4 languages; `Gulf of Suez` and `Gulf of Aqaba` are gone; Arabic `Jerusalem` renders `أورشليم`; `Red Sea`, `Nile River`, `On (Heliopolis)`, and the 3 Mount Sinai parentheticals remain intact.
- [ ] Egypt's bottom-right coast is completely filled with Egypt's region color (no light-brown strip, no bleed onto Sinai).
- [ ] Edom and Midian meet cleanly at the head of the Gulf of Aqaba (no weird triangle above Ezion-geber, no Midian on the Sinai coast).
- [ ] Region fills (`Canaan`, `Ammon`, `Moab`) meet cleanly underneath the Jordan River centerline with zero bleed or sliver gaps.
- [ ] Coarse inland region borders render with smooth, organic quadratic Bézier (`Q`) curves — matching `print-bw` dotted outer & inner inland borders with zero gaps/overlaps — while coastlines and the Jordan River stay crisp.
- [ ] `AMMON` sits comfortably inside Ammon's border (without expanding eastern borders); `GOSHEN` sits cleanly in the eastern Nile Delta north of Ramses; `Succoth`, `Dibon`, `Migdol (?)`, `Ezion-geber`, and `Mount Nebo` have zero route/coastline strikethrough across all 4 languages.
- [ ] `route_exodus_canaan` skirts west of Edom on the Kadesh-barnea → Ezion-geber leg.
- [ ] Legend displays `"Site or landmark"` (and `"Region boundary"` in `print-bw`).
