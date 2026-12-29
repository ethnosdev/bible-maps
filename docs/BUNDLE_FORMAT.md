# Bundle Format Specification (`dist/bundles/<id>.bundle.json`)

This document describes the compiled JSON contract produced by `scripts/build-bundles.ts` and validated by `Bundle` in [`scripts/lib/schemas.ts`](../scripts/lib/schemas.ts). It is consumed by the SVG renderer (`scripts/lib/render.ts`), the web demo (`web-demo/`), and the companion `flutter_bible_maps` package (maintained in a separate repository).

---

## Root Object

```jsonc
{
  "id": "nt-palestine",
  "era": "nt-palestine",
  "viewport": { "width": 1000, "height": 1250 },
  "bounds": { "west": 33.8, "east": 36.6, "south": 30.8, "north": 33.7 },
  "scaleMetersPerUnit": 274.12,
  "typography": {
    "place": { "1": 15, "2": 13, "3": 11.5 },
    "region": 17,
    "water": 13.5,
    "marker": { "1": 5, "2": 4, "3": 3 }
  },
  "variants": {
    "emmaus": { "options": ["nicopolis", "qubeibeh", "motza"], "default": "nicopolis" }
  },
  "furniture": {
    "title": { "x": 28, "y": 44 },
    "northArrow": { "x": 946, "y": 76 },
    "scaleBar": {
      "x": 28,
      "y": 1196,
      "km": { "value": 50, "length": 182.4 },
      "mi": { "value": 30, "length": 176.2 }
    },
    "legend": { "x": 748, "y": 1026, "width": 232, "height": 196 },
    "graticuleTicks": [
      { "edge": "left", "pos": 410.5, "label": "32°N" }
    ]
  },
  "legendItems": [
    { "key": "legend_city", "symbol": "city" },
    { "key": "legend_journey_1", "symbol": "route", "group": "journey_1", "direction": "forward" }
  ],
  "layers": [ /* ... */ ]
}
```

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Map identifier matching `maps/<id>.map.json`. |
| `era` | `string` | Era key used to resolve era-specific names in `i18n/*.json`. |
| `viewport` | `{ width: number, height: number }` | SVG/Canvas coordinate space dimensions (origin top-left). |
| `bounds` | `{ west, east, south, north }` | Geographic bounding box (WGS84 degrees). |
| `scaleMetersPerUnit` | `number` | Ground distance in meters represented by 1 viewport unit at the map center. |
| `typography` | `object` | Font sizes by place importance (`1`, `2`, `3`), `region`, `water`, and marker radii (`1`, `2`, `3`). |
| `variants` | `Record<string, { options: string[], default: string }>` | Alternate-hypothesis groups referenced by point or line features. |
| `furniture` | `object` | Precomputed positions and lengths for title, north arrow, scale bar (midpoint tick displays `value / 2` when even), legend box, and optional neatline `graticuleTicks` (`{ edge, pos, label }[]`, rendered on print themes only). |
| `legendItems` | `LegendItem[]` (optional) | Ordered list of legend rows (`{ key, symbol, group?, direction? }`). Supported `symbol` values: `"capital"`, `"city"`, `"town"`, `"site"`, `"refuge"`, `"mountain"`, `"uncertain"`, `"river"`, `"road"`, `"road_uncertain"`, `"region_border"`, `"route"`, `"empire"`. When omitted, renderers fall back to the default 8-item `nt-palestine` legend (`legend_city` through `legend_road_uncertain`). Explicit `symbol: "region_border"` entries are shown only when `theme.regions.stroke` is non-null and any polygon layer carries `innerBorders`; if `theme.regions.stroke` is non-null and `innerBorders` is present without an explicit `region_border` entry, `legend_region_border` is appended automatically. |
| `layers` | `Layer[]` | Ordered stack of layers rendered back-to-front. |

---

## Confidence Values

```ts
type Confidence = "high" | "moderate" | "disputed" | "traditional";
```

When `strictCertainty` is enabled, features with `"disputed"` or `"traditional"` confidence are rendered with hollow/dashed styling and uncertain label tags (`name?` if `name` already ends with `)`, otherwise `name (?)`). Uncertainty punctuation is localized: Arabic (`lang === "ar"`) uses `؟` (`U+061F`); all other languages use `?`.

Italic styling on uncertain places and water labels applies to LTR scripts only; RTL scripts (`dir === "rtl"`, e.g. Arabic and Hebrew) render upright to avoid synthesized faux-oblique slanting.

## Localized Name Entries (`NameEntry`)

Entries in `i18n/*.json` (`places` and `regions`) may be a plain string or an object:

```jsonc
{
  "default": "Cana (Kafr Kanna)",
  "short": "Cana",
  "eras": { "ot": "..." }
}
```

- `default`: Full display name (used when `"all"` variants are shown or when `short` is omitted).
- `short` (optional): Concise default label used for variant places when a single variant is active.
- `eras` (optional): Era-specific overrides keyed by `bundle.era`.

---

## Label Positioning (`LabelPos`)

```jsonc
{
  "x": 512.4,
  "y": 640.2,
  "anchor": "left",
  "rotation": -86,
  "twoLine": true
}
```

### Physical `Anchor` Semantics

`anchor` uses **physical screen coordinates**, independent of text direction (`ltr` or `rtl`):

| Value | Meaning | SVG `text-anchor` (LTR) | SVG `text-anchor` (RTL) |
| --- | --- | --- | --- |
| `"left"` | Left edge of text starts at `x`. | `"start"` | `"end"` |
| `"center"` | Text is horizontally centered on `x`. | `"middle"` | `"middle"` |
| `"right"` | Right edge of text ends at `x`. | `"end"` | `"start"` |

Using physical coordinates avoids mental inversion when rendering Arabic and Hebrew labels.

### `rotation` (optional)

Optional rotation angle in **degrees clockwise** around `(x, y)` (e.g., `-86` rotates text nearly vertically upward along the Jordan River). Omitted or `0` means horizontal text.

### `twoLine` (optional) and Exact `splitTwoLines` Rule

When `twoLine === true`, both TypeScript and Dart renderers MUST split text using the identical algorithm:

1. Trim `raw`. If it contains no space (`" "`), return `[text]`.
2. If `text` contains `" ("` (a space immediately before an opening parenthesis, with non-empty text before it):
   - Let `tail = text.slice(parenIdx + 1).trim()` and `head = text.slice(0, parenIdx).trim()`.
   - If `tail` is `"(?)"` or `"(؟)"` (a bare uncertainty marker): if `head` contains no space, return `[text]` (keep single-word uncertain names like `"Cana (?)"` or `"قانا (؟)"` on one line); otherwise fall through to step 3.
   - For any other parenthetical qualifier, split at `parenIdx` so the qualifier stays intact on line 2 (e.g., `"Cana (Kafr Kanna)?"` -> `["Cana", "(Kafr Kanna)?"]`).
3. Otherwise, split at the space index closest to `text.length / 2`.
4. Compute `lineHeight = fontSize * 1.15`.
5. Place line 1 baseline at `y - lineHeight * 0.45` and line 2 baseline at `y + lineHeight * 0.55`.

---

## Layer Kinds

Every layer has `id: string`, `kind`, and `defaultVisible: boolean`.

### 1. `background`
```jsonc
{ "id": "water_bg", "kind": "background", "defaultVisible": true }
```
Fills the entire viewport rectangle with `theme.background`.

### 2. `polygon`
```jsonc
{
  "id": "regions",
  "kind": "polygon",
  "role": "regions",
  "defaultVisible": true,
  "future": false,
  "innerBorders": "M...",
  "features": [
    { "id": "judea", "d": "M...", "confidence": "high", "fillIndex": 5 }
  ]
}
```
- `d`: SVG path data string in viewport coordinates.
- `role` (optional): `"regions" | "empire"`. Selects region fill + optional `innerBorders` styling, or empire overlay styling from `theme.empireColors[layer.id]`.
- `innerBorders` (optional): Interior-only shared boundary path generated by mapshaper `-innerlines` (omits coastlines and outer map edges). When a map config sets `includeOuterLandBorders: true` (for partial-coverage region maps like `twelve-tribes`), `innerBorders` also includes inland frontiers against neutral land while still omitting coastlines and outer map frame edges. Used when `theme.regions.stroke` is non-null (e.g., `print-bw` soft dotted boundaries `"1.5 3"`) so boundaries never double-stroke coastlines.
- `fillIndex` (optional): Index into `theme.regions.fills` (modulo length).
- `confidence` (optional): Controls border visibility/styling.
- `future` (optional): Marks placeholder layers (e.g. `terrain` — see [`TERRAIN_V2.md`](TERRAIN_V2.md) for the backwards-compatible v2 terrain hook specification).

### 3. `line`
```jsonc
{
  "id": "routes",
  "kind": "line",
  "role": "route",
  "defaultVisible": true,
  "features": [
    {
      "id": "paul_1_land",
      "d": "M...",
      "confidence": "moderate",
      "group": "journey_1",
      "variant": "standard",
      "direction": "forward",
      "riverClass": "major"
    }
  ]
}
```
- `d`: SVG path data string (`M`/`L` polylines in viewport coordinates).
- `role` (optional): `"route"`. Renders the layer using route stroke width (`>= 2`), `theme.routeColors[key]`, and `theme.routeDashes[key]`, where `key` resolves from `feature.variant` (when present in `routeColors` or `routeDashes`), else `feature.group`, else `layer.id`.
- `confidence` (optional): `"disputed"` or `"traditional"` uses `theme.roads.uncertainDash`.
- `group` (optional): Variant group ID (for filtering) and/or route color key in `theme.routeColors`.
- `variant` (optional): Variant option within `group`.
- `direction` (optional): `"forward" | "backward" | "both"`. Renders 1–3 evenly spaced V-shaped chevron arrowheads as pure path geometry along the polyline (no SVG `<marker>`).
- `riverClass` (optional): `"major" | "tributary"`. Selects stroke width on the `rivers` layer (`theme.rivers.tributaryWidth` for tributaries, defaulting to `theme.rivers.strokeWidth * 0.65`).

### 4. `point`
```jsonc
{
  "id": "major_places",
  "kind": "point",
  "defaultVisible": true,
  "features": [
    {
      "id": "jerusalem",
      "x": 500.1,
      "y": 720.4,
      "category": "city",
      "importance": 1,
      "confidence": "high",
      "group": "emmaus",
      "variant": "nicopolis",
      "label": { "x": 491.1, "y": 724.4, "anchor": "right" }
    }
  ]
}
```
- `role` (optional): `"refuge" | "capital"`. `"refuge"` renders a double-ring bullseye marker for Cities of Refuge; `"capital"` renders a 5-pointed star marker with bold `typography.place["1"]` text. Both compose with hollow styling when `confidence` is uncertain (`"disputed"` or `"traditional"`).
- `category`: `"city" | "town" | "site" | "mountain"`.
- `importance`: `1` (major), `2` (secondary), `3` (minor).
- `group` / `variant` (optional): Controls visibility under active `variants`.
- `label`: `LabelPos`.

### 5. `label`
```jsonc
{
  "id": "region_labels",
  "kind": "label",
  "defaultVisible": true,
  "features": [
    {
      "id": "judea",
      "x": 480.0,
      "y": 760.0,
      "style": "region",
      "ns": "regions",
      "importance": 3,
      "confidence": "high",
      "label": { "x": 446.0, "y": 754.0, "anchor": "center" }
    }
  ]
}
```
- `style`: `"region" | "water"`.
- `ns`: i18n namespace (`"places"` or `"regions"`).
- `importance` (optional): `1 | 2 | 3`. On water labels, `importance: 3` renders at `0.8 × typography.water` (used for tributaries and minor lakes).
- `label`: `LabelPos`.

---

## Theme Styling Extensions

Themes (`themes/<theme>.json`) support the following optional tokens for print-grade and dark-mode parity across SVG and Flutter renderers:

### `waterline` (optional)

```jsonc
"waterline": { "stroke": "#79aed0", "width": 7, "opacity": 0.32 }
```

When present, both SVG and Flutter renderers draw a **3-step feathered waterline** behind the filled `land` layer polygons with stroke widths / opacities `[width * 2.8, opacity * 0.28]`, `[width * 1.8, opacity * 0.55]`, and `[width * 0.9, opacity]`, fading gently into open water without extra geometry.

### `routeDashes` (optional)

```jsonc
"routeDashes": {
  "journey_1": "",
  "journey_2": "8 4",
  "journey_3": "2.5 3",
  "voyage_rome": "8 3 1.5 3"
}
```

Maps a route style key (`feature.variant` if styled, else `feature.group ?? layer.id`) to an SVG `stroke-dasharray` pattern (empty string `""` for solid). When present for a route key, a non-empty `routeDashes` pattern takes precedence over `roads.uncertainDash` so competing uncertain routes (such as Exodus hypotheses) keep distinct patterns matching the legend across all themes. Used by `print-bw` so overlapping journeys remain distinguishable without color.

### `empireColors` (optional)

```jsonc
"empireColors": {
  "empire_assyria": { "fill": "#d99b7c", "stroke": "#8f3d1e", "opacity": 0.34, "dash": "7 3.5", "strokeWidth": 1.5 }
}
```

Maps a polygon layer ID with `role: "empire"` (and legend items with `symbol: "empire"`) to its fill, stroke, opacity, optional border dash pattern, and optional `strokeWidth` (defaults to `1.5`).

### `roads.casing` & `roads.casingWidth` (optional)

```jsonc
"roads": {
  "stroke": "#ffffff",
  "strokeWidth": 0.9,
  "casing": "#444444",
  "casingWidth": 2.3,
  "dash": null,
  "uncertainDash": "4.5 3"
}
```

When both `casing` and `casingWidth` are set (e.g. `print-bw`), solid roads are rendered in two passes (outer `casing` behind inner `stroke` core) and uncertain roads render as a single dashed path in `casing` color so roads remain unmistakable from solid black rivers.

### `waterLabel.halo` (optional)

Overrides `theme.label.halo` for water labels (used by `app-dark` to match lake fill `#172431` and avoid dark-rectangle artifacts on lakes).

### `ui.titlePanel` (optional)

When `true`, the map title renders inside a crisp bordered cartouche panel (`#title-cartouche`) anchored inside the top-left neatline margin.

### `frame.outerBg` & `frame.double` (optional)

- `outerBg`: Fills the outer paper margin outside the `<clipPath>` / `clipRect` inset (e.g. `"#ffffff"` on print themes). Map layers and inside-frame furniture are clipped strictly to the neatline inset; `#layer-frame` and outer-margin `graticuleTicks` draw outside the clip on all four edges.
- `double`: When `true` (and `inset >= 6`), draws a thinner outer neatline `3.5` units outside the primary frame line.

### Legend Panel Sizing Contract

Both SVG (`scripts/lib/render.ts`) and Flutter (`BibleMapPainter`) anchor the legend panel to `furniture.legend.y + furniture.legend.height` (its bottom edge) using a row pitch of `18` viewport units:
- `legendHeight = 52 + itemCount * 18` works dynamically for any map's `legendItems` count (`196` for 8 items; `214` for 9 items when `theme.regions.stroke != null` adds `legend_region_border`).
- `legendTop = legendBottom - legendHeight`.
- Legend title baseline sits at `legendTop + 23`; row `i` symbol center sits at `legendTop + 42 + i * 18` with text baseline at `cy + 4`.
- `scripts/build-bundles.ts` computes the worst-case legend row count from `cfg.legendItems` (plus `1` when a `regions` layer has interior borders without an explicit `region_border` item) during label placement so optional legend rows can never cover map labels.

---

## Variant Filtering

Both **point** and **line** features obey the same visibility predicate given active selections `variants: Record<string, string>`:

- If a feature has no `group` or no `variant`, it is always shown.
- Look up `selected = variants[group] ?? bundle.variants[group]?.default`.
- If `selected === "all"`, show the feature.
- Otherwise, show the feature only if `feature.variant === selected`.
