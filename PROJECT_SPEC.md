# Public Domain Bible Maps (CC0) — Project Specification & Agent Handoff

## 1. Mission & Goals

Create an open, **100% Public Domain (CC0 1.0)** repository of modular, lightweight, digitally friendly, and print-ready Bible maps. Anyone—Bible translators, app developers, churches, teachers, or publishers—must be able to use, modify, translate, print, or embed these maps with **zero copyright or attribution restrictions**.

### Core Capabilities
1. **Printable immediately:** Exports crisp vector SVGs, print-ready PDFs, and high-DPI PNGs (in both color and print-friendly grayscale/B&W themes).
2. **App-ready immediately:** Directly usable in a **Flutter Bible app** and a **static demo web app** without tile servers, map SDK lock-in, or heavy downloads.
3. **Interactive & Customizable:** Layers (borders, roads, rivers, cities, routes, uncertain sites, modern reference borders) can be toggled on/off independently.
4. **Translatable:** Place names are completely decoupled from map geometry so any map can be rendered in any language (including RTL scripts like Hebrew and Arabic), including era-specific historical name changes (e.g., *Sea of Chinnereth* vs. *Sea of Galilee*).
5. **Lightweight, Single-Scale Maps (No Tiling):** Maps do **not** use slippy map tiles or multi-zoom progressive detail loading. Zooming in simply magnifies the map's clean vector shapes. When an area requires higher geographic detail (e.g., Galilee vs. the entire Mediterranean), it is authored as a **separate map** with scale-appropriate simplification.

---

## 2. Non-Negotiable Constraints

1. **100% CC0 1.0 Universal License:** Every single byte of data, vector geometry, translation, script, and rendered asset in this repository MUST be CC0 / Public Domain. Zero attribution or share-alike obligations.
2. **No Tiling / No Tile Servers:** Do not use MapLibre, PMTiles, MVT, or raster tile pyramids. Each map must be self-contained and lightweight (target: **< 150 KB** per compiled map bundle / SVG).
3. **No Terrain in v1:** Do not include shaded relief, DEM hillshading, or elevation rasters in v1. Keep maps crisp, flat vector cartography. Preserve an optional `terrain` layer hook in the map schema for a future phase.
4. **Data-First Source of Truth:** Never hand-edit output SVGs as the primary source of truth. All outputs (Web/Flutter JSON bundles, SVGs, PDFs, PNGs) must be deterministically generated from canonical GeoJSON + i18n JSON + map configuration files.
5. **Account for Historical Uncertainty:** Biblical geography includes debated locations, fluid borders, and competing route theories. Uncertainty must be first-class in both the data schema and visual rendering.

---

## 3. Strict Licensing & Data Provenance Rules

**CRITICAL AGENT RULE:** Never import, scrape, or copy coordinates, polygons, road networks, or place lists from non-CC0 sources—even if they are "open source" or "free."

### Allowed Sources (Public Domain / CC0)
* **Natural Earth Data (Public Domain):** 1:10m and 1:50m physical vectors (coastlines, land, rivers, lakes, modern country boundaries for optional orientation overlays).
* **NASA SRTM Water Body Data / SWBD (Public Domain — US Gov):** High-resolution water shorelines for zoomed-in maps (e.g., Israel/Palestine, Sea of Galilee, Dead Sea) where Natural Earth 1:10m is too coarse.
* **Wikidata (CC0):** Place metadata, Wikidata QIDs, coordinates, and multilingual labels for bootstrapping `i18n/` files.
* **OpenHistoricalMap / OHM (CC0 default — FILTER REQUIRED):** Only usable if every imported element is programmatically verified to carry no non-CC0 `license` tag.
* **Pre-1930 Public Domain Maps (US Public Domain):** Usable purely as historical reference (e.g., *Survey of Western Palestine*, 1880s) for restoring ancient water features (e.g., removing modern dams/reservoirs like Lake Nasser or Lake Assad; noting historic Dead Sea / Lake Hula shorelines).
* **Original Authoring:** Historical kingdom borders, missionary journey paths, and curated place coordinates authored directly for this project are dedicated to CC0.

### Strictly Forbidden Sources (DO NOT COPY)
* ❌ OpenBible.info Geocoding (CC-BY 4.0 + ODbL)
* ❌ Pleiades Ancient Places (CC-BY 3.0)
* ❌ Itiner-e Roman Roads (CC-BY 4.0)
* ❌ OpenStreetMap / OSM (ODbL 1.0)
* ❌ Ancient World Mapping Center / AWMC (ODbL / CC-BY-NC)
* ❌ unfoldingWord Bible Maps / Theographic Bible Metadata (CC-BY-SA 4.0)
* ❌ GSHHG Coastlines (LGPL)

### Provenance Enforcement
* Maintain a root `SOURCES.md` documenting the exact download URL, version, and license verification for every upstream physical dataset.
* Every feature in `data/` must include a `source` field (e.g., `"natural-earth-10m"`, `"wikidata-cc0"`, `"original-cc0"`).
* Build validation scripts must fail if any `source` value is missing or not on the CC0 allowlist.

---

## 4. Technical Architecture & Stack

Choose a deterministic, CLI-first stack that requires zero desktop GIS GUIs and compiles cleanly in CI:

* **Build & Data Pipeline:** **Node.js (v20+) + TypeScript**
  * **Vector Processing & Simplification:** `mapshaper` (clipping to map bounding boxes, Visvalingam-Whyatt simplification, topology preservation).
  * **Geographic Projection & SVG Path Generation:** `d3-geo` (supports Lambert Conformal Conic & Albers Equal Area for accurate, low-distortion regional maps).
  * **Schema Validation:** `zod` (strict validation of all GeoJSON, i18n, and map config files).
  * **Print Export (PDF & High-DPI PNG):** `playwright` (headless Chromium) rendering the generated SVG inside an HTML wrapper. *Why Playwright?* Chromium uses HarfBuzz/Pango text shaping, guaranteeing 100% accurate rendering of complex scripts and RTL languages (Hebrew, Arabic, Devanagari, etc.) for both PDF and 300-DPI PNG exports.
* **Demo Web App:** Static **Vite + TypeScript** web app (deployable to GitHub Pages) that loads the compiled map bundles, lets users toggle layers, switch languages, switch uncertainty views, change themes, and download SVG/PNG.
* **Flutter Integration:** A minimal, zero-heavy-dependency **Flutter package** (`packages/flutter_bible_maps/`) that consumes the exact same lightweight pre-projected `.bundle.json` + `i18n/<lang>.json` and renders natively via Flutter's `CustomPainter` inside an `InteractiveViewer` (60fps crisp vector zoom, instant layer toggles, live language switching, offline-ready).

### Key Architectural Insight: Pre-Projected Map Bundles
Rather than forcing Flutter and Web apps to run heavy GIS projection libraries at runtime, the build pipeline compiles each map into a **pre-projected `bundle.json`** in a normalized 2D viewport (e.g., `1000 × 800` units):
* Geographic coordinates are clipped, simplified specifically for that map's scale, and projected into SVG path strings (`M ... L ... Z`) and `(x, y)` label coordinates.
* Both the **Web App**, **Flutter App**, and **Static SVG/PDF/PNG Generator** read from this exact same `bundle.json` + `i18n/<lang>.json`.
* Result: Identical cartography across Print, Web, and Flutter; zero GIS math at runtime; tiny file sizes (~20–120 KB per map).

---

## 5. Repository Structure

```text
bible-maps-cc0/
├── LICENSE                       # CC0 1.0 Universal full text
├── README.md                     # Overview, usage, download links
├── SOURCES.md                    # Strict CC0/PD provenance ledger
├── package.json                  # Workspace scripts (build, validate, export, demo)
├── data/
│   ├── physical/                 # Cached/processed PD base layers (Natural Earth / SRTM)
│   │   ├── land-10m.geojson
│   │   ├── rivers-10m.geojson
│   │   ├── lakes-ancient.geojson # Adjusted to exclude modern reservoirs
│   │   └── modern-borders.geojson# Optional orientation overlay
│   ├── places.geojson            # Master canonical biblical gazetteer (WGS84)
│   └── eras/                     # Era-specific historical vector layers (WGS84)
│       ├── nt-palestine/
│       │   ├── regions.geojson   # Galilee, Samaria, Judea, Perea, Decapolis
│       │   └── roads.geojson     # Major 1st-century roads
│       └── pauls-journeys/
│           ├── provinces.geojson # Roman provinces
│           └── routes.geojson    # 1st, 2nd, 3rd journeys & voyage to Rome
├── i18n/                         # Translations keyed by place/region/route ID
│   ├── en.json
│   ├── es.json
│   ├── he.json                   # RTL verification language
│   └── ar.json                   # RTL verification language
├── maps/                         # Declarative definitions for each map
│   ├── nt-palestine.map.json
│   └── pauls-journeys.map.json
├── themes/                       # Color & typography tokens
│   ├── app-light.json
│   ├── app-dark.json
│   ├── print-color.json
│   └── print-bw.json
├── scripts/                      # TypeScript build, fetch, validate & render pipeline
│   ├── fetch-physical.ts         # Downloads & filters Natural Earth / PD data
│   ├── fetch-wikidata-i18n.ts    # Bootstraps CC0 translations from Wikidata QIDs
│   ├── validate.ts               # Zod schema + CC0 source + file-size checks
│   ├── build-bundles.ts          # Clips, simplifies, projects -> bundle.json
│   ├── render-svg.ts             # bundle.json + i18n + theme -> layered SVG
│   └── export-print.ts           # SVG -> 300-DPI PNG & vector PDF via Playwright
├── packages/
│   └── flutter_bible_maps/       # Reusable Flutter widget + example app
├── web-demo/                     # Interactive static web viewer & exporter
└── dist/                         # Compiled, ready-to-use outputs (bundles, SVGs, PDFs, PNGs)
```

---

## 6. Data Schemas

### 6.1 Master Places Gazetteer (`data/places.geojson`)
Standard GeoJSON `FeatureCollection` of `Point` features in WGS84 (`[lon, lat]`):

```json
{
  "type": "Feature",
  "geometry": { "type": "Point", "coordinates": [35.235, 31.778] },
  "properties": {
    "id": "jerusalem",
    "wikidata_qid": "Q1218",
    "category": "city",
    "importance": 1,
    "eras": ["united-monarchy", "divided-monarchy", "nt-palestine", "pauls-journeys"],
    "confidence": "high",
    "source": "wikidata-cc0",
    "notes": "Continuously attested historical location."
  }
}
```

* `category`: `"city"` | `"town"` | `"mountain"` | `"region_label"` | `"water_label"` | `"site"`
* `importance`: `1` (major capital/anchor), `2` (significant biblical city), `3` (secondary/minor site — easily toggled off for simplified maps).
* `confidence`: `"high"` | `"moderate"` | `"disputed"` | `"traditional"` (see Section 7).
* Optional `alternate_group` & `variant`: Used when a biblical site has competing scholarly candidates (e.g., `"alternate_group": "mount_sinai"`, `"variant": "jebel_musa"` vs `"variant": "jabal_al_lawz"`).

### 6.2 Era Layers (`data/eras/<era>/*.geojson`)
Standard GeoJSON (`Polygon`, `MultiPolygon`, `LineString`) with consistent metadata:

```json
{
  "type": "Feature",
  "geometry": { "type": "LineString", "coordinates": [...] },
  "properties": {
    "id": "route_paul_1",
    "layer": "routes",
    "group": "journey_1",
    "confidence": "high",
    "direction": "forward",
    "source": "original-cc0"
  }
}
```

### 6.3 Translations (`i18n/<lang>.json`)
Supports both default names and **era-specific overrides** (since names changed across biblical history):

```json
{
  "_meta": {
    "lang": "en",
    "dir": "ltr",
    "name": "English"
  },
  "places": {
    "jerusalem": {
      "default": "Jerusalem",
      "eras": {
        "patriarchs": "Salem",
        "judges": "Jebus"
      }
    },
    "sea_of_galilee": {
      "default": "Sea of Galilee",
      "eras": {
        "twelve-tribes": "Sea of Chinnereth",
        "nt-palestine": "Sea of Galilee"
      }
    },
    "capernaum": "Capernaum"
  },
  "regions": {
    "galilee": "Galilee",
    "samaria": "Samaria",
    "judea": "Judea"
  },
  "ui": {
    "layer_rivers": "Rivers & Lakes",
    "layer_regions": "Political Regions",
    "layer_roads": "Ancient Roads",
    "layer_minor_places": "Minor Towns",
    "layer_modern_borders": "Modern Country Borders",
    "uncertain_legend": "Uncertain or traditional location"
  }
}
```

### 6.4 Map Definition (`maps/<map-id>.map.json`)
Declares exact bounds, projection, simplification tolerance, included layers, and optional manual label placement overrides for print perfection:

```json
{
  "id": "nt-palestine",
  "era": "nt-palestine",
  "viewport": { "width": 1000, "height": 1250 },
  "bounds": { "west": 34.1, "east": 36.4, "south": 30.8, "north": 33.6 },
  "projection": {
    "type": "conicConformal",
    "parallels": [31.5, 33.0],
    "rotate": [-35.25, 0]
  },
  "simplification": {
    "coastline_percent": 15,
    "rivers_percent": 20
  },
  "layers": [
    { "id": "water_bg", "type": "background", "defaultVisible": true },
    { "id": "land", "source": "physical/land-10m.geojson", "defaultVisible": true },
    { "id": "terrain", "source": null, "defaultVisible": false, "future": true },
    { "id": "regions", "source": "eras/nt-palestine/regions.geojson", "defaultVisible": true },
    { "id": "water", "source": "physical/lakes-ancient.geojson", "defaultVisible": true },
    { "id": "rivers", "source": "physical/rivers-10m.geojson", "defaultVisible": true },
    { "id": "modern_borders", "source": "physical/modern-borders.geojson", "defaultVisible": false },
    { "id": "roads", "source": "eras/nt-palestine/roads.geojson", "defaultVisible": true },
    { "id": "major_places", "source": "places.geojson", "filter": { "maxImportance": 2 }, "defaultVisible": true },
    { "id": "minor_places", "source": "places.geojson", "filter": { "minImportance": 3 }, "defaultVisible": true }
  ],
  "labelOverrides": {
    "jerusalem": { "anchor": "left", "dx": -8, "dy": 4 },
    "bethlehem": { "anchor": "right", "dx": 8, "dy": 6 }
  },
  "scaleBar": { "enabled": true, "units": ["km", "mi"], "position": "bottom-left" }
}
```

### 6.5 Compiled Output Bundle (`dist/bundles/<map-id>.bundle.json`)
Pre-projected, lightweight JSON consumed directly by Flutter, Web, and SVG renderers:

```json
{
  "id": "nt-palestine",
  "era": "nt-palestine",
  "viewport": { "width": 1000, "height": 1250 },
  "scaleMetersPerUnit": 215.4,
  "layers": [
    {
      "id": "land",
      "kind": "polygon",
      "defaultVisible": true,
      "features": [
        { "id": "land_0", "d": "M120.4,0 L125.1,42.3 ..." }
      ]
    },
    {
      "id": "major_places",
      "kind": "point",
      "defaultVisible": true,
      "features": [
        {
          "id": "jerusalem",
          "x": 512.4,
          "y": 784.2,
          "category": "city",
          "importance": 1,
          "confidence": "high",
          "label": { "x": 504.4, "y": 788.2, "anchor": "end" }
        }
      ]
    }
  ]
}
```

---

## 7. Handling Historical Uncertainty (Recommended Design)

Because biblical scholars legitimately disagree on certain sites, borders, and routes, the system must represent uncertainty transparently without cluttering the map:

### 1. Four-Tier `confidence` Model
Every place, border, and route carries a `confidence` value:
* **`high`**: Universally/broadly attested (e.g., Jerusalem, Capernaum, Damascus, Corinth). Rendered with solid filled markers, solid lines, standard text.
* **`moderate`**: Probable/majority scholarly consensus, minor uncertainty (e.g., Bethsaida, Emmaus). Rendered with solid marker + subtle visual cue or optional `?` when "Strict Certainty Mode" is enabled.
* **`disputed` / `traditional`**: Significant scholarly debate or traditional identification only (e.g., Mount Sinai, exact Exodus crossing, Ai, Golgotha sites outside city maps).
  * **Points:** Hollow/open ring marker + `(?)` suffix on label (or italicized label in print).
  * **Routes/Borders:** Dashed stroke (`stroke-dasharray`) instead of solid stroke.
  * **Regions:** Soft translucent fills with **no hard outer border stroke** (ancient kingdoms and tribal territories rarely had modern survey lines!).

### 2. Competing Scholarly Hypotheses (`alternate_group` & `variant`)
For famously debated topics (e.g., the Exodus route or Mount Sinai):
* Store each major scholarly view as a named `variant` inside the same `alternate_group` (e.g., `exodus_route`: `southern_traditional` vs. `northern_coastal` vs. `arabian_sinai`).
* **Default print export:** Renders the traditional/most widely recognized route as a dashed line with a clear legend note, OR renders multiple labeled dashed routes (configurable per map).
* **Interactive apps (Web/Flutter):** Exposes a clean toggle/selector (e.g., *Show Uncertain Sites: On/Off*, *Route Hypothesis: Traditional / Northern / Show All*).

---

## 8. Cartography, Labeling & Print Quality Standards

1. **Automatic Label Placement + Manual Overrides:**
   * Implement a deterministic label-placement pass during `build-bundles.ts` that tests 8 candidate anchor positions around each point (`E, W, N, S, NE, NW, SE, SW`) and chooses the position with the fewest bounding-box collisions against other labels, markers, and coastlines.
   * Respect explicit `labelOverrides` in `*.map.json` so dense areas (like Jerusalem/Bethlehem/Bethany or around the Sea of Galilee) always look publication-grade.
2. **Layered Semantic SVGs:**
   * Every exported SVG must wrap layers in `<g id="layer-<id>">` groups and tag elements with `data-id="<feature-id>"` so designers can toggle layers cleanly in Inkscape, Illustrator, or web CSS.
3. **Four Standard Themes (`themes/`):**
   * `app-light`: Clean modern colors (soft blue water, warm off-white land, muted pastel regions, dark charcoal labels).
   * `app-dark`: Low-glare dark mode for night Bible reading (deep slate water, dark muted land, light neutral labels).
   * `print-color`: High-contrast CMYK-friendly palette suitable for color laser/inkjet printing and study Bibles.
   * `print-bw`: Pure grayscale/black-and-white with distinct line patterns (solid/dashed/dotted) and light hatch/tint regions so it photocopies cleanly at 300 DPI.
4. **Scale Bar & Compass Rose:** Every print export must include a subtle scale bar (km + miles) calculated accurately from the map's projection scale and a minimal North arrow.
5. **RTL & International Typography:** Use open-licensed/system-fallback multilingual fonts (e.g., Noto Sans / Noto Serif family) during Playwright print rendering, and honor `_meta.dir` (`rtl` vs `ltr`) for text direction.
6. **File Size Budgets:**
   * Single compiled `bundle.json`: **< 150 KB** (ideally 25–80 KB).
   * Single exported SVG: **< 200 KB**.
   * Enforce these budgets as warnings/checks in `scripts/validate.ts`.

---

## 9. App Deliverables

### 9.1 Demo Web App (`web-demo/`)
A lightweight static single-page app (no backend required) that lets users:
* Select from available maps.
* Pan and zoom smoothly (crisp SVG/Canvas scaling).
* Toggle any layer on/off (including `modern_borders`, `minor_places`, `roads`, `regions`).
* Toggle uncertain/disputed features and switch route variants.
* Switch language (`en`, `es`, `he`, `ar`, etc.) in real time.
* Switch theme (`app-light`, `app-dark`, `print-color`, `print-bw`).
* Click **Download SVG** or **Download PNG** with their exact current settings.

### 9.2 Flutter Package (`packages/flutter_bible_maps/`)
A self-contained, idiomatic Flutter widget package ready to drop into a Bible app:
* `BibleMapWidget`:
  * Accepts `BibleMapBundle`, `BibleMapTranslations`, `BibleMapTheme`, `Set<String> visibleLayers`, `bool showUncertain`, and an optional `onPlaceTap(String placeId)` callback (crucial for Bible apps so tapping "Capernaum" can show verses or study notes!).
  * Uses `InteractiveViewer` + a custom `CustomPainter` rendering parsed SVG paths (`path_drawing` or minimal built-in SVG path parser) and `TextPainter` labels.
  * Keeps label text crisp and optionally scales stroke widths/font sizes gently while zooming so zoomed-in viewing stays readable without clutter.
* Include a minimal runnable `example/` Flutter app demonstrating map switching, layer toggles, language switching, and place tap callbacks.

---

## 10. Phased Implementation Plan

Execute strictly phase by phase. Verify all acceptance criteria before moving to the next phase.

### Phase 0: Repository Scaffolding & Physical Data Pipeline
1. Initialize repo with `LICENSE` (CC0 1.0 Universal), `SOURCES.md`, `package.json` (TypeScript + Zod + `d3-geo` + `mapshaper` + Playwright).
2. Implement `scripts/fetch-physical.ts` to download Natural Earth 1:10m physical vectors (and prepare SRTM SWBD support for Levant detail) into `data/physical/`, logging exact provenance in `SOURCES.md`.
3. Clean ancient water features for the Biblical World bounding box (`10°E–55°E`, `22°N–46°N`): strip modern reservoirs (Lake Nasser, Lake Assad, etc.) from the ancient lakes layer.
4. Implement `scripts/validate.ts` with Zod schemas and strict CC0 allowlist checks.
* **Acceptance Criteria:** `npm run validate` passes cleanly; base physical GeoJSON files exist and are verified Public Domain.

### Phase 1: Vertical Slice — First Complete Map + Print + Web + Flutter
Build **1 complete, high-value map** end-to-end: **`nt-palestine` (Palestine in the Time of Jesus)**.
1. Populate `data/places.geojson` with ~45–60 key 1st-century locations (Jerusalem, Bethlehem, Nazareth, Capernaum, Jericho, Caesarea, Caesarea Philippi, Tiberias, Bethany, Cana, Samaria/Sebaste, Emmaus [disputed/moderate], Bethsaida [moderate], Mount of Transfiguration [disputed], etc.) with Wikidata QIDs and confidence tags.
2. Author `data/eras/nt-palestine/regions.geojson` (Galilee, Samaria, Judea, Perea, Decapolis, Idumea, Phoenicia) and `roads.geojson` (Via Maris, Ridge Route, Jordan Valley road).
3. Create `maps/nt-palestine.map.json`.
4. Implement `scripts/fetch-wikidata-i18n.ts` and generate verified translations for **`en`**, **`es`**, **`he`**, and **`ar`**.
5. Implement `scripts/build-bundles.ts` (clip, simplify, project, auto-place labels -> `dist/bundles/nt-palestine.bundle.json`).
6. Implement `scripts/render-svg.ts` and `scripts/export-print.ts` (generate layered SVG, 300-DPI PNG, and vector PDF across all 4 themes and all 4 languages).
7. Build `web-demo/` supporting full layer toggling, language switching, theme switching, uncertainty toggle, and SVG/PNG download.
8. Build `packages/flutter_bible_maps/` with `BibleMapWidget` + working `example/` app.
* **Acceptance Criteria:**
  * `nt-palestine.bundle.json` is **< 150 KB**.
  * All 4 themes × 4 languages export cleanly to SVG, PNG, and PDF with zero overlapping major labels and proper RTL rendering in Hebrew & Arabic (visually inspect rendered PNGs!).
  * `web-demo` runs locally (`npm run dev`) and builds cleanly (`npm run build`).
  * `flutter analyze` and `flutter test` pass inside `packages/flutter_bible_maps` (if Flutter SDK is available in the environment; otherwise ensure Dart/Flutter syntax and unit tests are strictly valid).

### Phase 2: Core Biblical Atlas (Progressive Expansion)
Using the proven Phase 1 pipeline, progressively add the remaining core maps, reusing `places.geojson` and `i18n/` wherever places overlap:
1. **`pauls-journeys`**: Paul’s Missionary Journeys & the Early Church (Rome to Antioch; separate toggleable layers for 1st, 2nd, 3rd journeys and Voyage to Rome; Roman provinces).
2. **`ancient-near-east`**: World of the Patriarchs (Ur, Haran, Canaan, Egypt; Tigris/Euphrates/Nile).
3. **`exodus`**: The Exodus & Wilderness Wanderings (Egypt, Sinai, Transjordan; demonstrates `alternate_group` / `variant` layers for competing Exodus routes & Mount Sinai candidates).
4. **`twelve-tribes`**: Settlement of Canaan & the Twelve Tribes (soft/fuzzy non-rigid tribal regions).
5. **`monarchy`**: United & Divided Monarchy (Israel, Judah, Philistia, Aram, Ammon, Moab, Edom).
6. **`ot-empires`**: Empires of the Old Testament (single shared regional map with toggleable layers for Assyrian, Babylonian, and Persian empires).
7. **`jerusalem-nt`** *(optional bonus)*: City-scale schematic map of 1st-century Jerusalem (Temple Mount, walls, gates, pools).

* **Acceptance Criteria:** Every map passes `npm run validate`, meets the `< 150 KB` bundle budget, renders cleanly in print + web + Flutter, and shares unified place IDs across eras.

### Phase 3: Polish & Future Hooks
* Add GitHub Actions CI workflow (`.github/workflows/build.yml`) to run validation, build all bundles/print packs, and deploy `web-demo` to GitHub Pages.
* Document a clear contributor guide (`CONTRIBUTING.md`) explaining how to add a new language via PR and how to propose new maps while preserving 100% CC0 purity.
* Leave clean documentation for optionally adding elevation contour bands or subtle terrain shading in v2 without breaking existing bundles.

---

## 11. Agent Working Guidelines & Quality Checks

* **Visual Self-Verification:** After generating PNG exports for any map, inspect the rendered images (or verify bounding-box collision logs) to catch clipped labels, overlapping city names, inverted projections, or broken RTL text before marking a task complete.
* **Keep Coastlines Appropriate to Scale:** On wide maps (`pauls-journeys`, `ancient-near-east`), simplify aggressively so curves stay smooth and file sizes stay tiny. On zoomed-in Levant maps (`nt-palestine`, `twelve-tribes`), use higher-detail PD coastlines (Natural Earth 10m supplemented by SRTM SWBD for Galilee/Dead Sea) with moderate simplification.
* **Verify Accuracy:** Cross-check biblical place coordinates against Wikidata CC0 coordinates and sanity-check relative geography (e.g., Nazareth is west of the Sea of Galilee; Jericho is northwest of the Dead Sea; Bethlehem is ~8–10 km south of Jerusalem; Capernaum is on the northwest shore of the Sea of Galilee).
* **Never Break CC0:** If you are ever unsure whether a dataset or font is Public Domain / CC0, do **not** vendor it into the repo. Document the question for the repository owner.
