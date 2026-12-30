# Overall Visual Audit Plan: Shared Engine, Themes, Schema Extensions & Automated Layout QC

**Audience:** Implementing engineering agent.  
**Execution order:** **Run this plan FIRST**, before any of the 7 per-map plans (`nt-palestine.md` through `ot-empires.md`) or `WEB_DEMO_PLAN.md`.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-7** in exact numerical order. Do **not** skip Done Checks, invent alternate schema keys, add npm dependencies, or import non-CC0 data. Every schema change, renderer edit, theme token, build check, automated Chromium QC script, test update, and Flutter parity item is specified verbatim below.

---

## 0. Why This Plan Exists (Cross-Map Audit Findings)

Across all 7 maps (`112` default variants + all interactive toggle states, audited via headless Chromium HarfBuzz DOM bounding boxes and high-resolution visual inspection of 84 PNGs + 7 PDFs), **10 systemic engine/theme defects** caused problems on multiple or all maps—and would recur on every future map (e.g., city maps, new eras, new languages):

1. **Left-edge graticule ticks clip outside the canvas on all 7 maps** (`x0 = -0.7 px` on `30°N`, `31°N`, `32°N`, `33°N`, `35°N`, `25°N`, `28°N`, `40°N`) because `rotate(-90)` at `x = outerEdge/2 - 1` pushes ascenders left of `x = 0`.
2. **Harsh white sticker halos on sea/lake labels across all 7 maps** in `print-color`, `app-light`, and `print-bw` (`waterLabel.halo` was only set in `app-dark`), while river labels on land still need land-colored halos.
3. **Halo-less `region_labels` slashed by roads, rivers, and empire borders** across `nt-palestine`, `exodus`, `ancient-near-east`, `pauls-journeys`, and `ot-empires` (most severely in `print-bw`).
4. **Title cartouche bloat (`+70–118 px` dead whitespace)** in `ar`, `he`, and `es` on all 7 print maps due to a flat character-count heuristic (`11.6` / `10.5 px/char`) and non-centered RTL alignment.
5. **Legend box padding & symbol defects on all 7 maps:** `lgHeight = 52 + items * 18` leaves `24 px` of empty dead space at the bottom while crowding tall symbols (`refuge` + `mountain`); `28 px` route swatches hide dash-dot differences under the central chevron; `site` diamond is tiny; `refuge` bullseye on map scales inconsistently by importance (`Shechem` oversized vs legend).
6. **Scale bar RTL bidi bug, tick overhang, Arabic numeral mismatch & build-time `fixedBox` bug:**
   - On `exodus` (`he`), `150 ק"מ` and `50 מייל` render in opposite visual orders.
   - On all 7 maps (`he`/`ar`), centering `value unit` on the right tick pushes the number past the end of the bar.
   - On all 7 maps (`ar`), scale bars show Western digits (`0`, `250`, `500`) right next to legends using Eastern Arabic-Indic digits (`٦٦٥`, `٧٢٢`, `١٣–١٤`).
   - `build-bundles.ts` hardcoded `scaleBar` `fixedBox.y1 = sb.y + 36` instead of `+ 48`, allowing 4 of 7 maps (`pauls-journeys`, `exodus`, `ancient-near-east`, `ot-empires`) to slam the miles row against the bottom print frame.
   - `build-bundles.ts` did not check **markers against furniture**, letting `ancient-near-east`'s Legend bisect `eridu`'s marker.
7. **Route directional chevrons buried under city markers and missing on long legs:** `routeArrows()` capped arrows at `3` regardless of polyline length (leaving 65% of `exile_assyria`, all of Malta→Rome, Berea→Corinth, and Exodus return legs arrowless) and placed chevrons directly on top of markers (`jerusalem` 0 px, `zoan` 1.9 px, `pisidian_antioch` 2 px, `babylon` 2.8 px, `rephidim` 1–2 px, `berea` 4 px, `aleppo` 6.2 px, `malta` 8 px).
8. **`print-bw` visual hierarchy breakdown & `app-dark` region fusion:**
   - In `print-bw`, rivers (`#1a1a1a`, `2.0 px`) looked identical to solid routes (`journey_1`) and solid empire borders (`empire_assyria`); overlapping routes lacked white casing; waterline (`opacity: 0.42`, `width: 7`) muddied the Aegean islands; empire fills (`0.09–0.14` on light gray) were invisible; region borders (`0.7 px` `#7a7a7a`) and `#fcfcfc` fills faded into white land.
   - In `app-dark`, `fills[1]` (`#8d7a45`) and `fills[7]` (`#8f7443`) at `0.38` opacity fused `tribe_dan_north` and `tribe_naphtali` completely.
9. **Hardcoded `+5 px` RTL hollow-marker shift (`render.ts:479`)** pushed `cana_kafr_kanna` into roads on `nt-palestine` and pushed `gilgal` across the Jordan River into Transjordan on `twelve-tribes`.
10. **Missing additive layout primitives & automated Chromium DOM QC:** No sparse per-language label overrides (needed when `Ur` is `أور الكلدانيين`), no optional leader lines for dense clusters, no per-map `importanceOverrides`, no inland-only empire border stroking (to stop dashed borders striping coastlines), and no rendered HarfBuzz DOM bounding-box QC gate.

---

## 1. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain:** Never import external non-CC0 assets or libraries.
2. **Zero New Dependencies:** Do not add packages to `package.json`. (`playwright`, `zod`, `d3-geo`, `mapshaper`, `@fontsource/*` are already installed.)
3. **Additive Bundle & Theme Extensions Only:** Every new field in `Bundle` and `Theme` MUST be `.optional()`, so existing consumers and tests remain backwards-compatible until updated.
4. **Size Budgets:** Keep compiled bundles compact (`<= 200 KB` budget ceiling, target `< 150 KB`) and SVGs `<= 250 KB` (target `< 200 KB`). Update `BUNDLE_BUDGET_BYTES` / `SVG_BUDGET_BYTES` in `scripts/validate.ts` only if needed—prefer keeping the current `150 KB` / `200 KB` passing unless a map genuinely exceeds it.
5. **Run Done Checks:** Run every Done Check at the end of each Work Package before proceeding.

---

## 2. WP-1: Additive Schema Extensions (`scripts/lib/schemas.ts`)

### Files to Edit
- `scripts/lib/schemas.ts`

### Exact Changes
1. **Extend `LabelOverride`** (~line 22) to allow optional `leader`:
   ```ts
   const LabelOverride = z
     .object({
       anchor: z.enum(["left", "center", "right"]).optional(),
       dx: z.number().default(0),
       dy: z.number().default(0),
       rotation: z.number().min(-90).max(90).optional(),
       twoLine: z.boolean().optional(),
       leader: z.boolean().optional(),
     })
     .strict();
   ```
2. **Extend `MapConfig`** (~line 58):
   - Add `inlandBorderOnly: z.boolean().optional()` inside `layers` item schema (for `role: "empire"` polygon layers clipped to land).
   - Add build-time-only optional fields on `MapConfig` root object:
     ```ts
     importanceOverrides: z.record(z.string(), z.union([z.literal(1), z.literal(2), z.literal(3)])).optional(),
     labelOverridesByLang: z.record(z.string(), z.record(z.string(), LabelOverride)).optional(),
     ```
3. **Extend `Theme`** (~line 138):
   - Add optional `routeCasing` on `Theme` root:
     ```ts
     routeCasing: z.object({ stroke: z.string(), widthAdd: z.number().positive() }).optional(),
     ```
   - Extend `regionLabel` (~line 190) with optional halo tokens:
     ```ts
     regionLabel: z.object({
       fill: z.string(),
       opacity: z.number(),
       letterSpacing: z.number(),
       uppercase: z.boolean().optional(),
       halo: z.string().optional(),
       haloWidth: z.number().optional(),
       haloOpacity: z.number().min(0).max(1).optional(),
     }),
     ```
   - Extend `ui` (~line 197) with optional `leaderStroke`:
     ```ts
     ui: z.object({
       text: z.string(),
       panel: z.string(),
       panelStroke: z.string(),
       panelOpacity: z.number(),
       titlePanel: z.boolean().optional(),
       leaderStroke: z.string().optional(),
     }),
     ```
4. **Extend `Bundle`** (~line 253):
   - Extend `LabelPos` with optional `leader` and sparse `byLang`:
     ```ts
     const LabelPosBase = z.object({
       x: z.number(),
       y: z.number(),
       anchor: Anchor,
       rotation: z.number().optional(),
       twoLine: z.boolean().optional(),
       leader: z.boolean().optional(),
     });

     const LabelPos = LabelPosBase.extend({
       byLang: z.record(z.string(), LabelPosBase.partial()).optional(),
     });
     export type LabelPos = z.infer<typeof LabelPos>;
     ```
   - Extend `LabelFeature` (~line 290) with optional `onWater`:
     ```ts
     const LabelFeature = z.object({
       id: z.string(),
       x: z.number(),
       y: z.number(),
       style: z.enum(["region", "water"]),
       ns: z.enum(["places", "regions"]),
       importance: z.number().int().min(1).max(3).optional(),
       confidence: Confidence.optional(),
       onWater: z.boolean().optional(),
       label: LabelPos,
     });
     ```

### WP-1 Done Check
```sh
npm run typecheck && npm run validate
```
Must exit `0` with zero errors.

---

## 3. WP-2: Compiler Upgrades (`scripts/build-bundles.ts` & `scripts/validate.ts`)

### Files to Edit
- `scripts/build-bundles.ts`
- `scripts/validate.ts`

### Exact Changes in `scripts/build-bundles.ts`
1. **Apply `cfg.importanceOverrides`** when collecting `items` (~line 397):
   ```ts
   const effImportance = cfg.importanceOverrides?.[p.id] ?? p.importance;
   ```
   Use `effImportance` for `minImportance`/`maxImportance` filtering AND store `importance: effImportance` on `PlaceItem` (and therefore on emitted `PointFeature` in the bundle).
   - **Important:** When filtering `minor_places` / `major_places`, evaluate `minImportance` / `maxImportance` against `effImportance` so promoting `sardis` (`3 -> 2`) automatically moves it into `major_places`, and demoting `bethlehem`/`mount_nebo` (`1 -> 2`) keeps them in `major_places` with Tier-2 font and marker sizes.
2. **Fix `fixedBoxes` for `scaleBar` and `legend`** (~line 421–446):
   - Compute `km` and `mi` scale bar lengths *before* building `fixedBoxes` (move the `pick(...)` block above `fixedBoxes`).
   - Update `MAX_LEGEND_HEIGHT` to match WP-3's symmetrical formula:
     ```ts
     const MAX_LEGEND_HEIGHT = 40 + maxLegendRows * 20;
     ```
   - Fix `scaleBar` `fixedBox` to cover the true lower miles bar baseline + descenders + trailing unit label:
     ```ts
     const sbMaxLen = Math.max(km.length, mi.length);
     // inside fixedBoxes:
     {
       x0: fur.scaleBar.x - 10,
       y0: fur.scaleBar.y - 12,
       x1: fur.scaleBar.x + sbMaxLen + 46,
       y1: fur.scaleBar.y + 50,
     },
     ```
   - Add a **scale-bar frame clearance gate**: if `fur.scaleBar.y + 46 > H - FRAME_INSET`, push a warning and increment `collisions` (prevents future maps from clipping scale bars against the bottom print neatline).
3. **Add marker-vs-furniture QC check** (~line 650, right after `underwaterCount`):
   - For every active `PointItem`, check `overlaps(markerBox(it), fb, 1)` for every `fb` in `fixedBoxes` (especially `legend` and `scaleBar`). If hit, increment `collisions` and push `marker ${id} overlaps map furniture`. (Prevents regressions like `eridu` hidden behind the Legend.)
4. **Emit `leader` and sparse `byLang` on `LabelPos`:**
   - When `ov?.leader` is `true`, set `lp.leader = true`.
   - After placing base `lp`, check `cfg.labelOverridesByLang`: for each `[langCode, langMap]` where `langMap[id]` exists, compute the resolved `{ x, y, anchor, rotation?, twoLine?, leader? }` using `langMap[id]` merged over `ov ?? {}` (with `it.x + dx`, `it.y + dy + (isLabel && !langMulti ? fs * 0.35 : 0)`), and attach it to `lp.byLang[langCode]`.
5. **Compute `onWater` for `water_labels`** (~line 865):
   - When assembling `LabelFeature` with `!isRegion` (`style: "water"`), set `o.onWater = isWater(label.x, label.y - fs * 0.35)` (checking the visual midpoint of the label against `isWater`).
   - Sea/lake labels centered on blue/gray water get `onWater: true`; river labels and shore-adjacent lake labels (`Lake Hula`, `Lake Van`, `Lake Urmia`, `Jordan River`, `Nile River`, `Euphrates River`, `Tigris River`, `Yarmuk R.`, `Jabbok R.`, `Arnon R.`) get `onWater: false`.
6. **Support `inlandBorderOnly` on `role: "empire"` polygon layers** (~line 796):
   - When `layer.role === "empire" && layer.inlandBorderOnly && landFc.features.length > 0 && fc.features.length > 0`:
     Compute the inland-only boundary path using mapshaper (same technique as `includeOuterLandBorders`):
     ```ts
     const ibOut = await ms(
       "-i emp.json land.json combine-files -erase emp target=land -merge-layers target=emp,land force -innerlines -o out.json format=geojson precision=0.0001",
       { "emp.json": JSON.stringify(fc), "land.json": JSON.stringify(landFc) },
     );
     ```
     Store the projected path on `layerObj.innerBorders`! (In WP-3, when an empire layer carries `innerBorders`, `render.ts` fills each polygon with `stroke="none"` and strokes `layer.innerBorders` once—eliminating dashed borders drawn over coastlines!)

### Exact Changes in `scripts/validate.ts`
1. Raise size budgets slightly to accommodate future additive features if needed while still keeping bundles lean:
   ```ts
   const BUNDLE_BUDGET_BYTES = 200 * 1024;
   const SVG_BUDGET_BYTES = 250 * 1024;
   ```
2. Validate `cfg.labelOverridesByLang` keys and `cfg.importanceOverrides` keys against `placeIds` in `checkMapRefsAndI18n()` (same pattern as `cfg.labelOverrides`).

### WP-2 Done Check
```sh
npm run typecheck && npm run validate
```
Must exit `0`. (Do not run `npm run build` yet until WP-3/WP-4 are also in place, or verify with `--allow-warnings` since existing maps still have pre-audit `scaleBar.y` values until the per-map plans run.)

---

## 4. WP-3: Generalized SVG Renderer Upgrades (`scripts/lib/render.ts`)

### Files to Edit
- `scripts/lib/render.ts`
- `scripts/lib/render.test.ts` (update/add unit tests for every new behavior below)

### Exact Changes in `scripts/lib/render.ts`

1. **Helper: Arabic-Indic numeral formatting (`formatNum`) & `resolveLabelPos`:**
   ```ts
   const AR_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"] as const;
   export function formatNum(n: number | string, lang: string): string {
     const s = String(n);
     if (lang !== "ar") return s;
     return s.replace(/\d/g, (d) => AR_DIGITS[Number(d)]!);
   }

   function resolveLabel(base: LabelPos, lang: string): Omit<LabelPos, "byLang"> {
     const ov = base.byLang?.[lang];
     if (!ov) return base;
     return { ...base, ...ov };
   }
   ```

2. **Helper: Script-aware title width estimator (`estimateTitleWidth`):**
   Replace the crude `[...titleStr].length * (rtl ? 10.5 : 11.6) + padX * 2` formula (~line 495):
   ```ts
   export function estimateTitleWidth(title: string, lang: string, fontSize = 21): number {
     let ems = 0;
     for (const ch of title) {
       if (ch === " ") ems += 0.28;
       else if (lang === "ar") ems += 0.37;
       else if (lang === "he") ems += 0.48;
       else if ("iltfjrI.,;:'!|()".includes(ch)) ems += 0.33;
       else if ("MWmw".includes(ch)) ems += 0.82;
       else if (ch >= "A" && ch <= "Z") ems += 0.64;
       else ems += 0.50;
     }
     return Math.round(ems * fontSize);
   }
   ```
   In `innerFurniture()` `#title-cartouche`:
   ```ts
   const padX = 18;
   const estW = Math.max(140, Math.min(W - 150, estimateTitleWidth(titleStr, tr._meta.lang, 21) + padX * 2));
   const boxX = inset + 12;
   const boxY = inset + 12;
   const boxH = 44;
   const tx = Number((boxX + estW / 2).toFixed(1));
   rows.push(
     `<g id="title-cartouche"><rect x="${boxX}" y="${boxY}" width="${estW}" height="${boxH}" rx="4" fill="${ui.panel}" fill-opacity="${ui.panelOpacity}" stroke="${ui.panelStroke}" stroke-width="1"/>` +
       text(titleStr, tx, boxY + 29, "center", 21, ` font-weight="700" fill="${ui.text}"`) +
       `</g>`,
   );
   ```
   And for floating titles (`!ui.titlePanel` in `app-light`/`app-dark`), strengthen halo from `stroke-width="4"` to `stroke-width="5.5"` so coastlines/dotted borders never speckle behind title letters.

3. **Smart, Marker-Aware, Length-Scaled `routeArrows()`** (~line 57):
   Add optional `avoidPts: [number, number][] = []` parameter:
   ```ts
   export function routeArrows(
     d: string,
     direction: "forward" | "backward" | "both",
     stroke: string,
     strokeWidth: number,
     avoidPts: [number, number][] = [],
   ): string[]
   ```
   Inside `for (const pts of parsePolylineSubpaths(d))`:
   - Change count formula from `total < 90 ? 1 : total < 240 ? 2 : 3` to:
     ```ts
     if (total < 24) continue;
     const count = Math.max(1, Math.min(8, Math.round(total / 170)));
     ```
   - Add a helper `sampleAt(dist)` returning `{ x, y, deg }` clamped to `[14, total - 14]`, and `isClear(x, y)` checking `avoidPts.every(([px, py]) => Math.hypot(x - px, y - py) >= 18)`.
   - For each target `dist = total * f`: try offsets `[0, 18, -18, 36, -36, 54, -54]` (staying inside `[14, total - 14]`). Draw the chevron at the first clear offset; if none is clear, skip that chevron rather than stamping it on a city marker!
   - Collect all active rendered point coordinates (`activeMarkerPts: [number, number][]`) once at the top of `renderSvg` (from all visible `point` layers matching `variantOk` and `showUncertain`) and pass `activeMarkerPts` into every `routeArrows(...)` call!

4. **Route White Casing in `print-bw` (`theme.routeCasing`)** (~line 368):
   When `isRoute` is true and `theme.routeCasing` is defined, push a solid casing path *before* the route stroke:
   ```ts
   if (isRoute && theme.routeCasing) {
     rows.push(
       `<path data-id="${esc(f.id)}-casing" d="${f.d}" fill="none" stroke="${theme.routeCasing.stroke}" stroke-width="${r1(sw + theme.routeCasing.widthAdd)}" stroke-linecap="round" stroke-linejoin="round"/>`,
     );
   }
   ```
   Also draw a thin white halo (`stroke="${theme.routeCasing.stroke}" stroke-width="${r1(sw + 1.6)}"`) behind each chevron when `theme.routeCasing` is set so chevrons pop cleanly over rivers and borders in B&W.

5. **Inland-only Empire Borders (`layer.role === "empire"` + `layer.innerBorders`)** (~line 278):
   - When `layer.role === "empire"`:
     - If `layer.innerBorders` is present, draw each polygon feature with `fill="${fill}" fill-opacity="${op}" stroke="none"`, then draw ONE border path after the loop:
       ```ts
       `<path data-id="${esc(layer.id)}-border" d="${layer.innerBorders}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`
       ```
     - Otherwise keep the existing filled + stroked polygon rendering unchanged.

6. **Water Label & Region Label Halo Upgrades** (~line 395–425):
   - Resolve `const lbl = resolveLabel(f.label, tr._meta.lang);`.
   - **Region labels (`isRegion`):** If `theme.regionLabel.halo` is defined, append:
     ```ts
     const rHalo = theme.regionLabel.halo
       ? ` stroke="${theme.regionLabel.halo}" stroke-width="${theme.regionLabel.haloWidth ?? 2.4}" stroke-opacity="${theme.regionLabel.haloOpacity ?? 0.72}" stroke-linejoin="round" paint-order="stroke"`
       : "";
     ```
     Include `${rHalo}` on the region `<text>` element.
   - **Water labels (`!isRegion`):**
     ```ts
     const waterHalo = f.onWater === false ? theme.label.halo : (theme.waterLabel.halo ?? theme.background);
     ```
     Pass `waterHalo` to `haloAttrs(theme.waterLabel.fill, waterHalo)`. (Oceans/seas/lakes get water-matched halos; rivers and overland lake labels get land-matched halos!)

7. **Point Markers, Standard Refuge Radius, Leader Lines & Removal of `+5 px` RTL Hack** (~line 440–490):
   - **City of Refuge uniform radius:** Change `const outerR = Number((r + 2.6).toFixed(1));` to always use `const baseR = ty.marker["2"]; const outerR = Number((baseR + 2.6).toFixed(1)); const innerR = Number(Math.max(1.8, baseR * 0.65).toFixed(1));` so all 6 Cities of Refuge match the legend 1:1.
   - **Remove the `+5 px` RTL hollow hack:** Replace:
     ```ts
     const labelX = rtl && hollow && f.label.anchor === "left" ? Number((f.label.x + 5).toFixed(1)) : f.label.x;
     ```
     with `const lbl = resolveLabel(f.label, tr._meta.lang);` and use `lbl.x`, `lbl.y`, `lbl.anchor`, `lbl.rotation`, `lbl.twoLine` directly!
   - **Optional Leader Line (`lbl.leader`):** When `lbl.leader === true`, draw a crisp hairline connector from the marker edge (offset by `r + 2` toward the label) to the label anchor edge (`lx = lbl.x + (lbl.anchor === "right" ? 2 : lbl.anchor === "left" ? -2 : 0)`, `ly = lbl.y - size * 0.3`):
     ```ts
     if (lbl.leader) {
       const lx = lbl.anchor === "right" ? lbl.x + 2 : lbl.anchor === "left" ? lbl.x - 2 : lbl.x;
       const ly = lbl.y - size * 0.3;
       const dxL = lx - f.x;
       const dyL = ly - f.y;
       const dist = Math.hypot(dxL, dyL);
       const startPad = r + 2.5;
       if (dist > startPad + 3) {
         const sx = f.x + (dxL / dist) * startPad;
         const sy = f.y + (dyL / dist) * startPad;
         const lStroke = theme.ui.leaderStroke ?? theme.ui.text;
         markers.push(
           `<line data-id="${esc(f.id)}-leader" x1="${r1(sx)}" y1="${r1(sy)}" x2="${r1(lx)}" y2="${r1(ly)}" stroke="${theme.label.halo}" stroke-width="2.2" stroke-linecap="round"/>` +
           `<line data-id="${esc(f.id)}-leader-core" x1="${r1(sx)}" y1="${r1(sy)}" x2="${r1(lx)}" y2="${r1(ly)}" stroke="${lStroke}" stroke-width="0.75" stroke-opacity="0.7" stroke-linecap="round"/>`,
         );
       }
     }
     ```

8. **Split Two-Tone North Arrow** (~line 515):
   Upgrade the solid arrowhead to a classic atlas half-filled / half-hollow north arrow:
   ```ts
   rows.push(
     `<g id="north-arrow">` +
       `<path d="M${nx},${ny - 28} L${nx},${ny + 6} L${nx - 10},${ny + 14} Z" fill="${ui.text}" stroke="${ui.text}" stroke-width="1" stroke-linejoin="round"/>` +
       `<path d="M${nx},${ny - 28} L${nx + 10},${ny + 14} L${nx},${ny + 6} Z" fill="${ui.panel}" stroke="${ui.text}" stroke-width="1" stroke-linejoin="round"/>` +
       text(names.ui("north_letter"), nx, ny - 34, "center", 14, ` font-weight="700"${haloAttrs(ui.text)}`) +
       `</g>`,
   );
   ```

9. **Classic Alternating Scale Bar + RTL Bidi Fix + Arabic-Indic Numerals** (~line 520):
   Replace `bar(...)` inside `innerFurniture()`:
   ```ts
   const langCode = tr._meta.lang;
   const bar = (y: number, len: number, value: number, unit: string): string => {
     const x = sb.x;
     const half = len / 2;
     const bh = 4;
     const midLabel =
       value % 2 === 0
         ? text(formatNum(value / 2, langCode), x + half, y + 15, "center", 11, haloAttrs(ui.text))
         : "";
     return (
       `<rect x="${x}" y="${y - bh}" width="${r1(half)}" height="${bh}" fill="${ui.text}" stroke="${ui.text}" stroke-width="0.9"/>` +
       `<rect x="${r1(x + half)}" y="${y - bh}" width="${r1(half)}" height="${bh}" fill="${ui.panel}" stroke="${ui.text}" stroke-width="0.9"/>` +
       `<path d="M${x},${y - bh - 3} L${x},${y} M${r1(x + half)},${y - bh - 2} L${r1(x + half)},${y} M${r1(x + len)},${y - bh - 3} L${r1(x + len)},${y}" fill="none" stroke="${ui.text}" stroke-width="1.2"/>` +
       text(formatNum(0, langCode), x, y + 15, "center", 11, haloAttrs(ui.text)) +
       midLabel +
       text(formatNum(value, langCode), x + len, y + 15, "center", 11, haloAttrs(ui.text)) +
       `<text x="${r1(x + len + 16)}" y="${y + 15}" text-anchor="start" direction="ltr" font-size="11"${haloAttrs(ui.text)}>${esc(unit)}</text>`
     );
   };
   ```
   - Notice why this is bulletproof across ALL 4 languages (`en`, `es`, `he`, `ar`):
     - Every numeric tick (`0`, `value/2`, `value`) sits **dead-center** under its exact tick mark in localized digits (`٠`, `٢٥٠`, `٥٠٠` for Arabic).
     - The unit (`km`, `mi`, `ק"מ`, `מייל`, `كم`, `ميل`) sits cleanly to the right of the final tick with explicit `direction="ltr"` anchor, completely eliminating Hebrew `150 ק"מ` vs `50 מייל` bidi inversion AND RTL tick overhang!

10. **Legend Panel Symmetrical Padding, Row Pitch `20`, Wider Swatches (`±17`) & Balanced Symbols** (~line 540–665):
    - Change `lgRowPitch = 20` and `lgHeight = 40 + items.length * lgRowPitch`.
    - Shift `symX = rtl ? lg.x + lg.width - 30 : lg.x + 30`, `txtX = rtl ? lg.x + lg.width - 58 : lg.x + 58`, `titleX = rtl ? lg.x + lg.width - 14 : lg.x + 14`.
    - Place legend title at `lgY + 24`, row `i` symbol center at `lgY + 46 + i * lgRowPitch`, text baseline at `cy + 4`.
    - Widen all line/route/river/road/border legend swatches from `±14` to `±17` (`cx - 17` to `cx + 17`).
    - On `symbol === "route"`:
      - If `theme.routeCasing`, draw the white casing line first (`strokeWidth: sw + theme.routeCasing.widthAdd`).
      - Shift the route legend chevron from `cx - 2..cx + 3` to `cx + 5..cx + 10` (or `cx - 10..cx - 5` when `direction === "backward"`) so the left 22 px of the swatch clearly reveals the full dash-dot cadence (`8 4` vs `8 3 1.5 3`) in B&W!
    - Balance `site` diamond (`const h = Math.max(ty.marker["3"], 3.0) * 1.3;`) and `mountain` triangle (`cy - 5.5` to `cy + 4`, `±5.8` half-width).
    - On `symbol === "uncertain"`: draw hollow circle at `cx - 6` (or `cx + 6` in RTL) plus tiny `?` / `؟` (`font-size="10" font-weight="700"`) beside it at `cx + 7` (or `cx - 7` in RTL) so readers immediately connect hollow diamonds/triangles/bullseyes with `(?)`/`(؟)`.

11. **Fix Left/Right Graticule Tick Clipping (`frameFurniture`)** (~line 680):
    Replace the left and right tick `<text>` lines:
    ```ts
    if (t.edge === "left") {
      const lx = r1(outerEdge / 2);
      tickParts.push(
        `<line x1="${outerEdge}" y1="${t.pos}" x2="${outerEdge - 3.5}" y2="${t.pos}" stroke="${stroke}" stroke-width="0.8"/>`,
        `<text x="${lx}" y="${t.pos}" text-anchor="middle" dominant-baseline="central" font-size="8.5" transform="rotate(-90 ${lx} ${t.pos})" ${tAttr}>${esc(t.label)}</text>`,
      );
    } else if (t.edge === "right") {
      const rx = W - outerEdge;
      const lx = r1(W - outerEdge / 2);
      tickParts.push(
        `<line x1="${rx}" y1="${t.pos}" x2="${rx + 3.5}" y2="${t.pos}" stroke="${stroke}" stroke-width="0.8"/>`,
        `<text x="${lx}" y="${t.pos}" text-anchor="middle" dominant-baseline="central" font-size="8.5" transform="rotate(90 ${lx} ${t.pos})" ${tAttr}>${esc(t.label)}</text>`,
      );
    } else if (t.edge === "top") {
      tickParts.push(
        `<line x1="${t.pos}" y1="${outerEdge}" x2="${t.pos}" y2="${outerEdge - 3.5}" stroke="${stroke}" stroke-width="0.8"/>`,
        `<text x="${t.pos}" y="${r1(outerEdge / 2)}" text-anchor="middle" dominant-baseline="central" font-size="8.5" ${tAttr}>${esc(t.label)}</text>`,
      );
    } else if (t.edge === "bottom") {
      const by = H - outerEdge;
      tickParts.push(
        `<line x1="${t.pos}" y1="${by}" x2="${t.pos}" y2="${by + 3.5}" stroke="${stroke}" stroke-width="0.8"/>`,
        `<text x="${t.pos}" y="${r1(H - outerEdge / 2)}" text-anchor="middle" dominant-baseline="central" font-size="8.5" ${tAttr}>${esc(t.label)}</text>`,
      );
    }
    ```
    With `outerEdge = 18.5` and `font-size="8.5"` centered at `9.25`, every graticule label sits cleanly inside `[4.5, 14.0]` on all 4 edges with **zero clipping**.

### WP-3 Done Check
Update/add unit tests in `scripts/lib/render.test.ts` covering `formatNum`, `estimateTitleWidth`, `routeArrows` marker avoidance & length scaling, `onWater` halo selection, `regionLabel.halo`, `leader` lines, `byLang` label resolution, `routeCasing`, `inlandBorderOnly` empire border path, and centered graticule ticks, then run:
```sh
npm run typecheck && npm test
```
All unit tests must pass.

---

## 5. WP-4: Theme & Global i18n Upgrades (`themes/*.json`, `i18n/*.json`)

### Files to Edit
- `themes/print-color.json`
- `themes/print-bw.json`
- `themes/app-light.json`
- `themes/app-dark.json`
- `i18n/en.json`, `i18n/es.json`, `i18n/he.json`, `i18n/ar.json`

### Exact Theme Edits

1. **`themes/print-color.json`**:
   - Update `waterLabel`:
     ```json
     "waterLabel": { "fill": "#1f5f8a", "halo": "#b9d7ea" },
     ```
   - Update `regionLabel`:
     ```json
     "regionLabel": { "fill": "#3d3626", "opacity": 0.80, "letterSpacing": 3.5, "uppercase": true, "halo": "#fcf9ee", "haloWidth": 2.4, "haloOpacity": 0.72 },
     ```
   - Update `ui`: add `"leaderStroke": "#4a4335"`.

2. **`themes/app-light.json`**:
   - Update `waterLabel`:
     ```json
     "waterLabel": { "fill": "#2d6d94", "halo": "#cde2ee" },
     ```
   - Update `regionLabel`:
     ```json
     "regionLabel": { "fill": "#544b3a", "opacity": 0.80, "letterSpacing": 3.5, "uppercase": true, "halo": "#f7f2e7", "haloWidth": 2.4, "haloOpacity": 0.72 },
     ```
   - Update `ui`: add `"leaderStroke": "#554e42"`.

3. **`themes/app-dark.json`**:
   - Improve `regions` fill separation & opacity (fixes `tribe_dan_north` vs `tribe_naphtali` fusion and dark-mode kingdom contrast):
     ```json
     "regions": {
       "fills": ["#8f5a49", "#948046", "#587d52", "#786e58", "#6f598a", "#8a536b", "#946846", "#4b7b84", "#467068", "#806d52"],
       "opacity": 0.45,
       "stroke": null,
       "strokeWidth": 0,
       "strokeDash": ""
     },
     ```
   - Slightly differentiate `exile_assyria` (`#f08c6e` -> `#f2746b`) from `empire_assyria.stroke` (`#eb896e` -> `#d97c4a`) and boost `empire_persia.opacity` from `0.16` to `0.20` so Persia stands out cleanly on dark land.
   - Update `regionLabel`:
     ```json
     "regionLabel": { "fill": "#cfd6e0", "opacity": 0.78, "letterSpacing": 3.5, "uppercase": true, "halo": "#2a333f", "haloWidth": 2.4, "haloOpacity": 0.75 },
     ```
   - Update `ui`: add `"leaderStroke": "#b8c3d1"`.

4. **`themes/print-bw.json`** (Comprehensive B&W publication hierarchy overhaul):
   - Soften `waterline` so Aegean islands aren't smudged:
     ```json
     "waterline": { "stroke": "#8f8f8f", "width": 5, "opacity": 0.24 },
     ```
   - Lighten `rivers` so solid black routes and empire borders never masquerade as rivers:
     ```json
     "rivers": { "stroke": "#5a5a5a", "strokeWidth": 1.6, "tributaryWidth": 1.0 },
     ```
   - Strengthen `regions` fills & borders (eliminate `#fcfcfc` invisible white fills and faint `0.7px` borders):
     ```json
     "regions": {
       "fills": ["#dcdcdc", "#f2f2f2", "#d4d4d4", "#eaeaea", "#e0e0e0", "#f0f0f0", "#d8d8d8", "#e6e6e6", "#d0d0d0", "#ececec"],
       "opacity": 1.0,
       "stroke": "#555555",
       "strokeWidth": 0.85,
       "strokeDash": "2 3"
     },
     ```
   - Add `routeCasing`:
     ```json
     "routeCasing": { "stroke": "#ffffff", "widthAdd": 2.0 },
     ```
   - Update `routeDashes` so NO routes or empire borders on the same map share similar cadences:
     ```json
     "routeDashes": {
       "journey_1": "",
       "journey_2": "8 4",
       "journey_3": "2 3",
       "voyage_rome": "10 3 1.8 3",
       "exodus_south": "7 3.5",
       "exodus_north": "2 3",
       "exodus_midian": "9 3 1.8 3",
       "exodus_canaan": "",
       "patriarchs_route": "7 3.5",
       "exile_assyria": "4 2.5",
       "exile_babylon": "10 3 1.8 3",
       "return_exiles": "2 3"
     },
     ```
   - Strengthen `empireColors` so stacked empires and legend swatches are unmistakably legible in B&W:
     ```json
     "empireColors": {
       "empire_assyria": { "fill": "#8c8c8c", "stroke": "#111111", "opacity": 0.17, "dash": "", "strokeWidth": 2.0 },
       "empire_babylon": { "fill": "#666666", "stroke": "#000000", "opacity": 0.13, "dash": "9 4", "strokeWidth": 2.1 },
       "empire_persia": { "fill": "#b0b0b0", "stroke": "#222222", "opacity": 0.16, "dash": "2 3", "strokeWidth": 2.0 },
       "united_monarchy": { "fill": "#777777", "stroke": "#111111", "opacity": 0.08, "dash": "8 4", "strokeWidth": 2.2 }
     },
     ```
   - Update `regionLabel` & `waterLabel` & `ui`:
     ```json
     "regionLabel": { "fill": "#222222", "opacity": 0.88, "letterSpacing": 3.5, "uppercase": true, "halo": "#ffffff", "haloWidth": 2.6, "haloOpacity": 0.78 },
     "waterLabel": { "fill": "#111111", "halo": "#c8c8c8" },
     "ui": { "text": "#000000", "panel": "#ffffff", "panelStroke": "#222222", "panelOpacity": 1, "titlePanel": true, "leaderStroke": "#222222" },
     ```

### Exact Global `i18n` Fixes
1. **`i18n/ar.json`**:
   - Fix `regions.cyrenaica`: change `"القيروان"` (Kairouan, Tunisia) to `"برقة"`.
   - Fix `places.jerusalem.eras`: add `"pauls-journeys": "أورشليم"`.
2. **`i18n/es.json`**:
   - Fix `ui.legend_town`: change `"Ciudad o población"` to `"Ciudad o pueblo"` (consistent with `legend_city: "Ciudad o pueblo principal"`).
3. **Add `ui.legend_site_landmark` to all 4 `i18n/*.json` files** (used by `pauls-journeys` so Malta, Samothrace, and Fair Havens aren't called "Fortress or site"):
   - `i18n/en.json`: `"legend_site_landmark": "Site or landmark"`
   - `i18n/es.json`: `"legend_site_landmark": "Sitio o lugar"`
   - `i18n/he.json`: `"legend_site_landmark": "אתר או ציון דרך"`
   - `i18n/ar.json`: `"legend_site_landmark": "موقع أو معلم"`

### WP-4 Done Check
```sh
npm run validate && npm test
```
Must exit `0`.

---

## 6. WP-5: Automated Chromium DOM Layout QC Gate (`scripts/check-layout-dom.ts`)

### Why This Is Needed
`scripts/build-bundles.ts` uses an approximate character-width heuristic (`0.6 * fs`), which missed left graticule clipping, title cartouche bloat, scale-bar bottom-frame clipping, `eridu` bisected by the Legend, and multi-language `all-toggles-strict` collisions. Adding a real Playwright/Chromium HarfBuzz DOM bounding-box check protects all 7 maps AND every future map.

### Files to Create / Edit
- **Create:** `scripts/check-layout-dom.ts`
- **Edit:** `package.json` — add `"check:layout": "tsx scripts/check-layout-dom.ts"` to `"scripts"`.

### Exact Specification for `scripts/check-layout-dom.ts`
- Accepts optional CLI filters `--map <id>`, `--theme <id>`, `--lang <code>`, and `--strict-warnings`.
- Loads the exact `@fontsource/*` `.woff2` fonts identically to `scripts/export-print.ts` (asserting `document.fonts.check` passes).
- Renders:
  1. Every `dist/svg/<map>/<theme>.<lang>.svg` matching the CLI filters (all 112 default variants by default).
  2. For each map, also renders `all-toggles-strict` (`visibleLayers = all non-future layers`, `variants = all -> "all"`, `showUncertain: true`, `strictCertainty: true`) on `print-color` across all 4 languages (`en`, `es`, `he`, `ar`).
- Inside Chromium (`page.evaluate`, defining `window.__name = (f) => f` in the HTML wrapper so `tsx` works cleanly), measures exact transformed OBBs (`getBBox()` + `getCTM()` relative to `<svg>`) and fails (non-zero exit) on ANY of:
  1. `graticule-clip`: any `#graticule-ticks text` outside `[0, W] × [0, H]`.
  2. `title-overflow`: any `#title-cartouche text` overflowing its `<rect>` by `> 0.5 px`, or floating title clipping frame inset.
  3. `title-bloat`: `#title-cartouche` box wider than `textW + 65 px` (warn or error under `--strict-warnings`).
  4. `legend-overflow`: any `#legend text` overflowing `#legend rect` by `> 0.5 px`.
  5. `scalebar-clip`: `#scale-bar` extending within `< 4 px` of print frame inset or outside `[inset, W-inset] × [inset, H-inset]`.
  6. `furniture-overlap`: any two of `#title-cartouche`/`floating-title`, `#north-arrow`, `#scale-bar`, `#legend` overlapping by `> 0.5 px`.
  7. `marker-furniture`: any point marker `<g data-id>` overlapping any furniture box by `> 0.5 px`.
  8. `label-overlap`: any two non-region map labels overlapping (SAT polygon depth `> 0.8 px`).
  9. `label-marker`: any non-region map label overlapping any point marker (with `1.0 px` marker pad, depth `> 0.8 px`).
  10. `label-furniture`: any map label overlapping any furniture box (`> 0.8 px`).
  11. `label-frame-clip`: any map label extending outside `[inset + 2, W - inset - 2] × [inset + 2, H - inset - 2]` by `> 0.8 px`.

### WP-5 Done Check
```sh
npm run typecheck && npm run check:layout -- --map nt-palestine --theme print-color --lang en
```
Verify the script executes cleanly, loads all embedded Noto fonts, and prints structured per-map results (note: remaining per-map furniture/label issues on other maps will reach `0` as each per-map plan is executed).

---

## 7. WP-6: Update Contract Docs (`docs/BUNDLE_FORMAT.md`) & Flutter Parity Checklist

### Files to Edit
- `docs/BUNDLE_FORMAT.md`

### Exact Updates to `docs/BUNDLE_FORMAT.md`
Document every additive field introduced in WP-1 through WP-4 so TypeScript and Dart remain 1:1:
1. `LabelPos.leader?: boolean` and `LabelPos.byLang?: Record<string, Partial<LabelPos>>` (resolution order: merge `byLang[lang]` over base `LabelPos`).
2. `LabelFeature.onWater?: boolean` (when `false`, water labels use `theme.label.halo`; when `true`/omitted, use `theme.waterLabel.halo ?? theme.background`).
3. `PolygonLayer.innerBorders` on `role: "empire"` layers (fill polygons unstroked + stroke `innerBorders` once).
4. `Theme.routeCasing?: { stroke, widthAdd }`, `Theme.regionLabel.{halo?, haloWidth?, haloOpacity?}`, `Theme.ui.leaderStroke?`.
5. Updated Legend sizing contract (`lgRowPitch = 20`, `lgHeight = 40 + itemCount * 20`, `symX = ±30`, `txtX = ±58`, title at `lgY + 24`, row `i` at `lgY + 46 + i * 20`, `±17` line swatches, offset route legend chevron, uniform `ty.marker["2"]` refuge radius).
6. Updated Scale Bar & North Arrow & Graticule contract (classic alternating 4 px bar, localized Arabic-Indic digits `٠–٩`, separate trailing unit label, two-tone split north arrow, `dominant-baseline="central"` graticule centering at `outerEdge / 2`).
7. Updated `routeArrows` contract (length-scaled count `clamp(round(total/170), 1, 8)` + `18 px` marker-clearance nudging).
8. Updated `#title-cartouche` width estimation (`estimateTitleWidth`) and horizontal centering (`anchor = "center"`).

### Explicit Flutter Parity Checklist (`flutter_bible_maps` — Separate Repo)
When updating the companion `flutter_bible_maps` repository to consume bundles built after this audit, mirror these exact 9 items in `BibleMapPainter` / `models.dart`:
- [ ] **Schema models:** Parse optional `LabelPos.leader`, `LabelPos.byLang`, `LabelFeature.onWater`, `Theme.routeCasing`, `Theme.regionLabel.{halo, haloWidth, haloOpacity}`, and `Theme.ui.leaderStroke`.
- [ ] **Label resolution & RTL hack removal:** Resolve `label.byLang?[lang]` merged onto `label`; remove any hardcoded `+5` RTL hollow-marker `x` nudge.
- [ ] **Leader lines:** When `label.leader == true`, draw haloed `0.75` px hairline from marker edge (`r + 2.5`) to label anchor edge (`±2`).
- [ ] **Water & region halos:** Use `onWater == false ? theme.label.halo : (theme.waterLabel.halo ?? theme.background)` on water labels; draw optional soft `regionLabel.halo` behind region labels.
- [ ] **Empire inland borders & route casing:** On `role == "empire"`, if `innerBorders != null`, draw fills with no stroke and draw `innerBorders` once. On `role == "route"`, if `theme.routeCasing != null`, paint casing path + chevron halo beneath the route stroke.
- [ ] **Smart `routeArrows`:** Scale chevron count `clamp(round(total / 170), 1, 8)` and nudge chevrons `±18/36/54` px to maintain `>= 18` px clearance from active point markers.
- [ ] **Uniform refuge radius:** Use `typography.marker["2"]` for all `role == "refuge"` bullseyes (matching legend).
- [ ] **Furniture parity:** Mirror updated legend (`pitch = 20`, `height = 40 + N * 20`, `±17` swatches, `?`/`؟` beside hollow uncertain icon), classic alternating scale bar with Arabic-Indic digits & separate trailing unit, split two-tone north arrow, centered title cartouche, and centered `outerEdge / 2` graticule ticks.
- [ ] **Visual parity test:** Re-run `flutter analyze && flutter test` and compare golden renders against `dist/svg/*/*.svg`.

---

## 8. WP-7: Final Overall Verification Gate

Run:
```sh
npm run typecheck
npm test
npm run validate
npm run build:bundles -- --allow-warnings
npm run render:svg
npm run sync:assets
```
*(Note: `--allow-warnings` is expected ONLY before the 7 per-map plans fix the 4 legacy scale-bar `y` positions and `ancient-near-east` `eridu`/legend overlap. Once all 7 per-map plans complete, `npm run build` MUST pass with zero warnings and without `--allow-warnings`.)*

Spot-check one rebuilt map (`npm run export:print -- --map ot-empires --theme print-bw --lang en --format png` and `--lang ar`) to confirm:
- Graticule ticks sit cleanly centered inside the white outer margin (`0` left-edge clipping).
- Sea/lake labels have smooth water-matched halos instead of white cutout stickers.
- `print-bw` rivers (`#5a5a5a`) visually separate cleanly from solid black routes and empire borders, and route casings separate overlapping lines.
- Title cartouche is snugly centered in both `en` and `ar`, scale bar shows classic alternating bar + Arabic-Indic digits in `ar`, and legend padding is symmetrical.

Commit WP-1..WP-7 cleanly before starting Map Plan 1 (`docs/visual-audit/nt-palestine.md`).
