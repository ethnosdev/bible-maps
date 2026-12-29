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
* **Flutter Integration:** A minimal, zero-heavy-dependency **Flutter package** (`flutter_bible_maps`, maintained in a separate repository) that consumes the exact same lightweight pre-projected `.bundle.json` + `i18n/<lang>.json` and renders natively via Flutter's `CustomPainter` inside an `InteractiveViewer` (60fps crisp vector zoom, instant layer toggles, live language switching, offline-ready).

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

### 9.2 Flutter Package (`flutter_bible_maps`, Separate Repository)
A self-contained, idiomatic Flutter widget package ready to drop into a Bible app:
* `BibleMapWidget`:
  * Accepts `BibleMapBundle`, `BibleMapTranslations`, `BibleMapTheme`, `Set<String> visibleLayers`, `bool showUncertain`, and an optional `onPlaceTap(String placeId)` callback (crucial for Bible apps so tapping "Capernaum" can show verses or study notes!).
  * Uses `InteractiveViewer` + a custom `CustomPainter` rendering parsed SVG paths (`path_drawing` or minimal built-in SVG path parser) and `TextPainter` labels.
  * Keeps label text crisp and optionally scales stroke widths/font sizes gently while zooming so zoomed-in viewing stays readable without clutter.
* Include a minimal runnable `example/` Flutter app demonstrating map switching, layer toggles, language switching, and place tap callbacks.

---

## 10. Phased Implementation Plan

Execute strictly phase by phase. Verify all acceptance criteria before moving to the next phase.

### Phase 0: Repository Scaffolding & Physical Data Pipeline *(Complete)*
1. Initialize repo with `LICENSE` (CC0 1.0 Universal), `SOURCES.md`, `package.json` (TypeScript + Zod + `d3-geo` + `mapshaper` + Playwright).
2. Implement `scripts/fetch-physical.ts` to download Natural Earth 1:10m physical vectors (and `scripts/fetch-nasadem-levant.ts` for NASA NASADEM 30m Levant detail) into `data/physical/`, logging exact provenance in `SOURCES.md`.
3. Clean ancient water features for the Biblical World bounding box (`6°E–56°E`, `22°N–46°N`, expanded from `10°E–55°E` in Phase 2.0 for Mediterranean/Persia margins): strip modern reservoirs (Lake Nasser, Lake Assad, Great Bitter Lake, etc.) from the ancient lakes layer.
4. Implement `scripts/validate.ts` with Zod schemas and strict CC0 allowlist checks.
* **Acceptance Criteria:** `npm run validate` passes cleanly; base physical GeoJSON files exist and are verified Public Domain.

### Phase 1: Vertical Slice — First Complete Map + Print + Web + Flutter *(Complete — `nt-palestine` v1 frozen at Phase 1.10)*
Built **1 complete, high-value map** end-to-end: **`nt-palestine` (Judea and Galilee in the Time of Jesus)** through Phases 1.0–1.10 (`docs/PHASE_1_5_DESIGN.md` through `docs/PHASE_1_10_DESIGN.md`):
1. Populated `data/places.geojson` with key 1st-century locations, Wikidata QIDs, confidence tags, and variant groups (`emmaus`, `cana`).
2. Authored `data/eras/nt-palestine/regions.geojson` and `roads.geojson`, plus `data/physical/levant-ancient-hydro.geojson` and NASA NASADEM 30m coastlines (`land-levant-pd.geojson`).
3. Created `maps/nt-palestine.map.json` with hardened geometry & layout QC gates (`collisions=0`, `allVariantCollisions=0`, `underwater=0`, `roadWaterHits=0`, `offshoreRiverEnds=0`, `regionGaps=0`, `regionOverlaps=0`, `regionOutside=0`).
4. Implemented `scripts/fetch-wikidata-i18n.ts` and curated verified translations for **`en`**, **`es`**, **`he`**, and **`ar`**.
5. Implemented `scripts/build-bundles.ts`, `scripts/render-svg.ts`, and `scripts/export-print.ts` (layered SVGs, 300-DPI PNGs, and vector PDFs with embedded Noto fonts across all 4 themes × 4 languages).
6. Built `web-demo/` and the companion `flutter_bible_maps` package (later extracted into its own repository) with full SVG ↔ Flutter visual parity (`docs/BUNDLE_FORMAT.md`).
* **Freeze Rule:** `nt-palestine` is frozen as publish-ready v1. All Phase 2 work must keep `nt-palestine` regression-free.

### Phase 2: Core Biblical Atlas (Progressive Expansion)
Using the proven Phase 1 pipeline, generalize the engine for multi-map cartography and progressively add the **6 core regional atlas maps** in risk-first order, reusing `places.geojson` and `i18n/` wherever places overlap.

**Execution & Review Cadence:** Execute one complete milestone at a time (canonical GeoJSON + 4-language i18n + map config + bundle QC + 4×4 print exports + mandatory visual PNG inspection + unit tests + Flutter parity). Pause for user visual review and sign-off after **Phase 2.0 + 2.1 (`pauls-journeys`)**, and then after each subsequent map (one clean commit per map).

#### Phase 2.0: Multi-Map Engine Generalization *(Specified in `docs/PHASE_2_1_DESIGN.md`)*
Backwards-compatible upgrades required before adding wide/multi-route/empire maps (leaving `nt-palestine` unchanged):
* Expand Natural Earth physical BBOX to `[6, 22, 56, 46]` (offline from cache) for full Italy/Corsica/Sardinia and Persia margins.
* Add optional `legendItems` on `MapConfig`/`Bundle` for map-specific legends (with default fallback matching `nt-palestine`) and dynamic legend/title envelope reservation in `build-bundles.ts`.
* Add optional `routeDashes` and `empireColors` on `Theme` (so `print-bw` distinguishes multiple routes and overlapping empires by line pattern, not just gray shades).
* Add optional layer `role` (`"regions" | "empire" | "route"`), `includeIds`, `smooth`, `snapToPlaces`, `noInnerBorders`, extended mile scale-bar choices (`[5..1000]`), and per-map `qc` flags (`requireFullRegionCoverage`, `checkRegionOverlaps`, `checkRegionLabelContainment`, `regionLabelAllowOffshoreIds`, `checkOffshoreRiverEnds`, `clipRiversToLand`).
* Mirror all additions identically in `scripts/lib/render.ts`, `web-demo/`, `docs/BUNDLE_FORMAT.md`, and the separate `flutter_bible_maps` package.

#### Core Atlas Maps (Risk-First Rollout Order)
1. **Phase 2.1 — `pauls-journeys`** *(Complete: `docs/PHASE_2_1_DESIGN.md`)*: Paul's Missionary Journeys & the Early Church (landscape `1250 × 800`, Rome to Antioch/Jerusalem; 18 Roman provinces; 4 independently toggleable directional route layers for 1st, 2nd, 3rd journeys and Voyage to Rome with distinct B&W dash patterns).
2. **Phase 2.2 — `exodus`** *(Complete: `docs/PHASE_2_2_DESIGN.md`)*: The Exodus & Wilderness Wanderings (landscape `1100 × 900`, Egypt/Nile Delta, Sinai, NW Arabia, Transjordan; showcases unified `alternate_group` / `variant` filtering for competing Exodus routes & Mount Sinai candidates plus shared Transjordan approach to Canaan).
3. **Phase 2.3 — `twelve-tribes`** *(Complete: `docs/PHASE_2_3_DESIGN.md`)*: Settlement of Canaan & the Twelve Tribes (portrait `1000 × 1250`, reuses NASADEM `land-levant-pd.geojson` and Levant ancient hydrography; 14 soft/fuzzy tribal territories with inland dotted boundaries in `print-bw`, dedicated toggleable Cities of Refuge bullseye markers, and OT era-specific `i18n/` name overrides such as *Sea of Chinnereth*, *Salt Sea*, *Great Sea*, and *Jebus (Jerusalem)*).
4. **Phase 2.4 — `monarchy`** *(Complete: `docs/PHASE_2_4_DESIGN.md`)*: United & Divided Monarchy (portrait `1000 × 1250`, reuses NASADEM `land-levant-pd.geojson` across `33.8°E–36.7°E`, `30.25°N–33.75°N`; 8 Iron Age kingdoms — Israel, Judah, Philistia, Phoenicia, Aram, Ammon, Moab, Edom — with inland dotted boundaries in `print-bw`, independently toggleable United Monarchy extent dashed overlay default ON, and 7 Royal Capital 5-pointed star markers).
5. **Phase 2.5 — `ancient-near-east`** *(Complete: `docs/PHASE_2_5_DESIGN.md`)*: World of the Patriarchs (landscape `1250 × 800`, Egypt/Nile Delta to Elam/Persian Gulf, Hattusa & Mount Ararat to the Red Sea; restores continuous Natural Earth Euphrates/Murat/Nile reservoir centerlines; 7 soft borderless cultural regions leaving the Syrian & Arabian deserts neutral to highlight the Fertile Crescent; toggleable dashed directional Abraham's Migration route from Ur to Haran, Canaan, and Egypt; OT era-specific naming such as *Salem (Jerusalem)*, *Salt Sea*, and *Great Sea*).
6. **Phase 2.6 — `ot-empires`** *(Complete: `docs/PHASE_2_6_DESIGN.md`)*: Empires of the Old Testament (landscape `1250 × 780`, Lydia/Sardis & Egypt/Thebes to Media/Ecbatana & Persis/Persepolis; expands offline Natural Earth BBOX to `6°E–62°E`; 3 independently toggleable nested empire polygon layers for Persia, Assyria, and Babylon with light fills and distinct dotted/solid/dashed borders; 7 Imperial & Biblical Capital star markers; toggleable directional Assyrian & Babylonian exile routes default ON plus optional Return from Exile route layer default OFF).

#### Deferred (Post-Phase 2)
* **`jerusalem-nt`** *(optional city-scale schematic)*: 1st-century Jerusalem (Temple Mount, walls, gates, pools, Golgotha variants). Deferred until after the 6 core regional atlas maps are complete so Phase 2 stays focused on the regional atlas without adding city-scale (meter/foot) schema extensions prematurely.

* **Acceptance Criteria:** Every map passes `npm run validate`, `npm run typecheck`, `npm test`, and `npm run build:web`; meets the `< 150 KB` bundle and `< 200 KB` SVG budgets; has full 4-language (`en`, `es`, `he`, `ar`) parity; stays compatible with `docs/BUNDLE_FORMAT.md` (and the separate `flutter_bible_maps` package); passes visual inspection of 300-DPI PNG exports; and shares unified place IDs across eras.

### Phase 3: Polish & Future Hooks *(Complete — Pre-production Release Readiness)*
* Added on-demand GitHub Actions workflow (`.github/workflows/build.yml`, triggered explicitly via `v*` tags or manual `workflow_dispatch`) to run validation, TypeScript tests, build all bundles/SVGs/300-DPI PNG & vector PDF print packs, deploy `web-demo` to GitHub Pages, and publish releases via `scripts/package-release.ts`.
* Added contributor guide (`CONTRIBUTING.md`) documenting how to add a new language via PR and how to propose/author new maps while preserving 100% CC0 purity.
* Documented backwards-compatible v2 elevation contour bands and subtle terrain shading hooks in `docs/TERRAIN_V2.md` (cross-referenced from `docs/BUNDLE_FORMAT.md`).
* Marked the repository, web demo, and release archives clearly as **pre-production** with an explicit pre-v1.0 completion checklist in `README.md` (comprehensive visual audit, cartographic/scholarly review, native-language proofreading, Flutter visual/device parity, and physical print testing).

---

## 11. Agent Working Guidelines & Quality Checks

* **Visual Self-Verification:** After generating PNG exports for any map, inspect the rendered images (or verify bounding-box collision logs) to catch clipped labels, overlapping city names, inverted projections, or broken RTL text before marking a task complete.
* **Keep Coastlines Appropriate to Scale:** On wide maps (`pauls-journeys`, `ancient-near-east`), simplify aggressively so curves stay smooth and file sizes stay tiny. On zoomed-in Levant maps (`nt-palestine`, `twelve-tribes`), use higher-detail PD coastlines (Natural Earth 10m supplemented by SRTM SWBD for Galilee/Dead Sea) with moderate simplification.
* **Verify Accuracy:** Cross-check biblical place coordinates against Wikidata CC0 coordinates and sanity-check relative geography (e.g., Nazareth is west of the Sea of Galilee; Jericho is northwest of the Dead Sea; Bethlehem is ~8–10 km south of Jerusalem; Capernaum is on the northwest shore of the Sea of Galilee).
* **Never Break CC0:** If you are ever unsure whether a dataset or font is Public Domain / CC0, do **not** vendor it into the repo. Document the question for the repository owner.
