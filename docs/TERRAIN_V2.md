# v2 Terrain & Elevation Hook Design

This document specifies how optional elevation contour bands or subtle terrain shading can be added in **v2** without breaking existing v1 bundles, themes, or renderers.

---

## 1. Existing v1 Placeholder Hook

Every map configuration (`maps/*.map.json`) and compiled bundle (`dist/bundles/*.bundle.json`) already reserves a `terrain` layer slot immediately above `land` and below `regions`:

```jsonc
// maps/<id>.map.json
{
  "id": "terrain",
  "type": "polygon",
  "source": null,
  "defaultVisible": false,
  "future": true
}
```

In compiled v1 bundles, `scripts/build-bundles.ts` emits:

```jsonc
{
  "id": "terrain",
  "kind": "polygon",
  "defaultVisible": false,
  "future": true,
  "features": []
}
```

### Why This Preserves Backwards Compatibility

- **v1 Renderers (`scripts/lib/render.ts`, separate `flutter_bible_maps` package)** already know how to parse `kind: "polygon"` with `future: true` and empty `features: []`, and skip rendering when the layer is not in `visibleLayers`.
- **v1 UI Controls (`web-demo/src/main.ts`, Flutter example app)** hide any layer where `layer.future === true` from the layer toggle list.
- **Z-order is already fixed:** Placing `terrain` between `land` and `regions` ensures elevation tints sit naturally on top of land fills while remaining underneath translucent kingdom/tribal fills, rivers, lakes, roads, routes, markers, and labels.

---

## 2. Public Domain (CC0) Elevation Data Sources

Any v2 terrain pipeline must stay 100% Public Domain / CC0 and log provenance in `data/physical/provenance*.json` and [`SOURCES.md`](../SOURCES.md):

| Map Scale | Recommended Source | License | Notes |
| --- | --- | --- | --- |
| Zoomed-in Levant (`nt-palestine`, `twelve-tribes`, `monarchy`) | **NASA NASADEM 30m** (already fetched by `scripts/fetch-nasadem-levant.ts`) | US Gov Public Domain | Reuse existing cached GeoTIFF tiles (`N30E034`–`N33E036`); already includes below-sea-level Jordan Rift Valley / Dead Sea depression (~`-400 m`). |
| Wide regional / Mediterranean / ANE (`pauls-journeys`, `exodus`, `ancient-near-east`, `ot-empires`) | **NASA SRTM30 / ETOPO 2022 (NOAA)** or downsampled **NASADEM** | US Gov Public Domain | Downsample to ~1–2 km grid before contouring so polygons stay smooth and compact. |

---

## 3. Recommended v2 Approach: Hypsometric Contour Bands (Vector)

To stay aligned with the project's **no-tile, zero-GIS-runtime, `< 150 KB` bundle** architecture and keep identical rendering across SVG, PDF, Web, and Flutter `CustomPainter`, **vector hypsometric elevation bands** are the recommended primary mechanism.

### 3.1 Proposed Source GeoJSON (`data/physical/terrain-*.geojson`)

Generated offline by a build script (e.g., `scripts/build-terrain.ts`) using marching squares (reusing/extending `scripts/lib/marching-squares.ts`) followed by `mapshaper` topology-preserving simplification:

```jsonc
{
  "type": "Feature",
  "geometry": { "type": "MultiPolygon", "coordinates": [/* ... */] },
  "properties": {
    "id": "elev_band_3",
    "bandIndex": 3,
    "minMeters": 500,
    "maxMeters": 1000,
    "source": "nasadem-30m"
  }
}
```

Suggested biblical-geography elevation breaks (tunable per scale):
- Band `0` (`< 0 m`): Jordan Rift Valley / Dead Sea depression (gives immediate visual clarity on Levant maps)
- Band `1` (`0–200 m`): Coastal plains & river valleys
- Band `2` (`200–500 m`): Foothills / Shephelah / low plateaus
- Band `3` (`500–1000 m`): Central hill country (Samaria, Judea, Galilee highlands, Transjordan plateau)
- Band `4` (`1000–2000 m`): High ranges (Lebanon, Anti-Lebanon, Anatolian/Iranian plateaus)
- Band `5` (`> 2000 m`): Alpine peaks (Mount Hermon, Taurus, Zagros, Mount Ararat)

### 3.2 Backwards-Compatible Bundle Extension

When a map enables v2 terrain, `maps/<id>.map.json` sets `source`, sets `role: "terrain"`, and removes `"future": true` (keeping `"defaultVisible": false` initially so v1 default print layouts stay unchanged unless explicitly enabled):

```jsonc
{
  "id": "terrain",
  "kind": "polygon",
  "role": "terrain",
  "defaultVisible": false,
  "features": [
    { "id": "elev_band_0", "d": "M...", "fillIndex": 0 },
    { "id": "elev_band_3", "d": "M...", "fillIndex": 3 }
  ]
}
```

**Compatibility properties:**
- Reuses existing `PolygonLayer` (`kind: "polygon"`) and `PolygonFeature.fillIndex`—zero new geometry primitives required.
- Adding `"terrain"` to `LayerRole` is additive; older v1 bundles remain 100% valid under v2 schemas.
- `i18n/*.json` only needs one additional UI key (`"layer_terrain"`) when `future` is removed (already enforced automatically by `scripts/validate.ts`).

### 3.3 Optional Theme Tokens (`themes/*.json`)

Add an optional `terrain` block to `Theme`:

```jsonc
"terrain": {
  "bands": [
    "#dbe8d8",
    "#eef0e2",
    "#eae4d0",
    "#dfd5bc",
    "#d2c4a8",
    "#c7b89c"
  ],
  "opacity": 0.45,
  "stroke": null,
  "strokeWidth": 0.4
}
```

- **`app-light` / `print-color`:** Low-saturation earth tints at moderate opacity (`0.35–0.50`) so `regions` and `routes` remain dominant.
- **`app-dark`:** Subtle dark-slate elevation steps at low opacity (`0.25–0.35`) to preserve night-reading contrast.
- **`print-bw`:** Very light grayscale steps or thin contour lines (`"bands": ["none", ...]`, `"stroke": "#b8b8b8"`, `"strokeWidth": 0.35`) so B&W laser prints stay crisp and legible.
- Because `theme.terrain` is optional, all existing v1 themes continue to validate without modification.

---

## 4. Alternative / Companion Option: Subtle Raster Hillshade

If a future release wants soft shaded relief in addition to (or instead of) contour bands:

- Keep the compiled `.bundle.json` pure vector and store an optional companion grayscale PNG/WebP (`dist/terrain/<map-id>.hillshade.webp`) projected to the exact `viewport` dimensions and `bounds`.
- Reference it via an optional top-level `terrainRaster?: { path: string; opacity: number }` hook on `Bundle` (never required).
- Render it inside the map's `<clipPath>` immediately after `land` with `mix-blend-mode: multiply` (SVG/Web) or `BlendMode.multiply` (Flutter `Canvas.drawImageRect`).
- Consumers that do not bundle the raster file gracefully ignore `terrainRaster` and render flat vector cartography identically to v1.

---

## 5. Size Budget & Parity Checklist for Implementing v2 Terrain

When implementing v2 terrain in a future milestone:

1. **Preserve bundle budgets:** Keep total compiled `.bundle.json` size **`< 150 KB`** and `.svg` size **`< 200 KB`**. Simplify contour polygons aggressively (especially on wide regional maps) and drop tiny sliver polygons below a minimum area threshold.
2. **Keep v1 layouts unchanged by default:** Leave `defaultVisible: false` (or gate via a theme/render option) until visual QA verifies contrast with `regions`, `rivers`, `roads`, and labels across all 4 themes.
3. **Update all consumers in lockstep:**
   - `scripts/lib/schemas.ts` (`LayerRole` + optional `Theme.terrain`)
   - `scripts/build-bundles.ts` (clip contour polygons to `land` and map `bandIndex` -> `fillIndex`)
   - `scripts/lib/render.ts` (render `role === "terrain"` polygons using `theme.terrain`)
   - `flutter_bible_maps` (separate repository: `BibleMapTheme.terrain` + `BibleMapPainter` parity)
   - `i18n/*.json` (`ui.layer_terrain` across all languages)
   - `docs/BUNDLE_FORMAT.md` (document finalized v2 fields)
4. **Verify provenance:** Record every DEM source tile and SHA-256 checksum in `data/physical/` and `SOURCES.md`, and verify `npm run validate` passes.
