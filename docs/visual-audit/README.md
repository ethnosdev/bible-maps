# Comprehensive Visual Audit Plans (All 7 Maps + Shared Engine + Web Demo)

This directory contains **9 turnkey implementation plans** derived from an exhaustive visual and automated Chromium DOM (`getBBox()`) audit of all 7 pre-production maps (`112` default variants + all non-default interactive layer/variant toggles + 84 high-resolution PNG inspections + 7 PDF spot-checks + `web-demo/` code inspection).

Every plan is modeled on [`docs/PHASE_2_6_DESIGN.md`](../PHASE_2_6_DESIGN.md): exact file paths, verbatim edits and analytically verified coordinates (zero collisions across all 4 themes × 4 languages × `all-toggles-strict` in headless Chromium), ordered Work Packages, Done Checks, and Mandatory Visual Verification Gates.

---

## Execution Order (Strict Sequence)

Execute these plans **in exact numerical order**, committing cleanly after each plan passes its Done Checks and Visual Verification Gate:

| Order | Plan File | Scope | Key Outcomes |
| --- | --- | --- | --- |
| **0** | [`OVERALL_PLAN.md`](OVERALL_PLAN.md) | Shared engine (`schemas.ts`, `build-bundles.ts`, `render.ts`, `validate.ts`), all 4 themes (`themes/*.json`), global `i18n` fixes, automated Chromium DOM QC (`scripts/check-layout-dom.ts`), `docs/BUNDLE_FORMAT.md`, Flutter parity checklist | Fixes left graticule clipping, sea/river water halos, soft region label halos, RTL title cartouche width/centering, symmetrical legend padding & wide swatches, alternating scale bar with Arabic-Indic numerals & RTL bidi fix, marker-aware length-scaled `routeArrows`, `print-bw` visual hierarchy overhaul, `app-dark` palette separation, additive `leader` / `byLang` / `inlandBorderOnly` / `importanceOverrides`, and permanent `npm run check:layout` gate |
| **1** | [`nt-palestine.md`](nt-palestine.md) | `maps/nt-palestine.map.json` | Fixes `capernaum`→`chorazin` halo clip, `samaria` & `gaulanitis` road crossings, `mount_carmel` & `qumran` leaders, `bethsaida`/`sea_of_galilee` RTL gap, `all-toggles-strict` collisions (`ephraim`, `emmaus_qubeibeh`, `jerusalem`), Spanish legend width |
| **2** | [`pauls-journeys.md`](pauls-journeys.md) | `maps/pauls-journeys.map.json`, `data/eras/pauls-journeys/{provinces,journey-1,journey-2,journey-3}.geojson` | Moves `galatia` off Lake Tuz & `judea` off Dead Sea, fixes 15+ route/river label collisions, moves `paul_3_return` offshore in Aegean, separates `paul_1_return` from `paul_2_out`, moves scale bar off Cyrenaica shore & bottom frame, updates `legend_site_landmark` |
| **3** | [`exodus.md`](exodus.md) | `maps/exodus.map.json`, `data/eras/exodus/{regions,routes}.geojson` | Fixes `canaan`/`jordan_river` overlap, closes Ammon–Moab & Canaan–Moab polygon slivers, separates coincident `ramses→succoth` routes, curves `dibon→heshbon` off `Mount Nebo`, fixes `mount_hor`/`kir_hareseth`/`on_heliopolis`/`dibon`/`goshen`, fixes scale bar (`100 km`) off Gulf of Suez & bottom frame, enables `print-bw` inner borders |
| **4** | [`twelve-tribes.md`](twelve-tribes.md) | `maps/twelve-tribes.map.json`, `data/eras/twelve-tribes/regions.geojson` | Steps `bethlehem`/`mount_nebo` to Tier 2, fixes `tribe_issachar` Kishon overflow, `succoth_gilead` Jabbok hit, `gilgal` Jordan crossing, `gath`/`bethlehem` head-on pinch, `dan`/`river_yarmuk` Arabic crossings, `tribe_benjamin` Arabic dot overlap, optimizes adjacent tribal `fill_index` values |
| **5** | [`monarchy.md`](monarchy.md) | `maps/monarchy.map.json` | Enables `inlandBorderOnly` on `united_monarchy` (clean coast!), fixes `scythopolis`/`gilgal` Jordan crossings, `shunem` Kishon hit, `ziklag`/`gezer`/`ekron`/`gath` dashed-border hits, `mount_carmel` leader, `dan`/`mahanaim`/`aroer`/`philistia`, raises scale bar & flushes legend to eliminate protruding border stub |
| **6** | [`ancient-near-east.md`](ancient-near-east.md) | `maps/ancient-near-east.map.json` | Uncovers `eridu` marker from Legend box, lifts scale bar off bottom frame, adds sparse `he`/`ar` two-line wrap for `ur` (`אור כשדים`/`أور الكلدانيين`), fixes `beersheba`/`uruk`/`nineveh`/`paddan_aram`/`babylonia`/`cyprus`/`lake_van`/`red_sea`/`aegyptus`/`zoan`/`hebron` |
| **7** | [`ot-empires.md`](ot-empires.md) | `maps/ot-empires.map.json`, `data/eras/ot-empires/exile-babylon.geojson` | Enables `inlandBorderOnly` on all 3 empires, promotes `sardis` to Tier 2, separates Samaria–Riblah exile braiding, trims Legend off Persian Gulf border knot, moves `400 km` scale bar off Red Sea & bottom frame, adds sparse `he`/`ar` wraps for `ur`/`thebes_egypt`, fixes `arbela`/`tigris_river`/`hamath`/`ephesus`/`susa`/`elam`/`judah`/`assyria`/`tarsus`/`lake_van`/`memphis`/`aegyptus` |
| **8** | [`WEB_DEMO_PLAN.md`](WEB_DEMO_PLAN.md) | `web-demo/{index.html,src/main.ts,src/styles.css}`, `i18n/*.json` | Fixes mobile sidebar trap, dead click-to-inspect place toast (`elementFromPoint`), async switch race crashes, `92vw` map clipping, `app-dark` light chrome, wrong cursor, toolbar overlap, localized ARIA/title/fallbacks, RTL `<bdi>` & zoom order, accessibility (`inert`, keyboard nav, `:focus-visible`), lean PNG font-subset embedding & Print button/`@media print` |

---

## Rules for Implementing Agents

1. **Always execute `OVERALL_PLAN.md` first.** Plans 1–7 assume the schema extensions (`leader`, `byLang`, `importanceOverrides`, `inlandBorderOnly`), theme updates, renderer upgrades, and `npm run check:layout` script from `OVERALL_PLAN.md` already exist.
2. **Never use `--allow-warnings` after Plan 7.** Starting from Plan 1 onward, each individual map must pass `npm run build:bundles -- <map>` with zero warnings. After Plan 7 completes, full `npm run build` must succeed with zero warnings across all 7 maps.
3. **Verify visually, not just programmatically.** Automated Chromium DOM checks (`npm run check:layout`) guarantee zero text/marker/furniture/frame overlaps, but always open the regenerated PNGs listed in each plan's Visual Verification Gate to confirm crisp cartographic harmony.
4. **Keep the repository 100% CC0.** Never pull geometry or names from non-CC0 datasets, and never add external npm dependencies.

---

## Final Cross-Map Regression Gate (Run After Plan 8)

Once all 9 plans (`0` through `8`) are implemented, run the full atlas verification suite:

```sh
npm run typecheck
npm test
npm run validate
npm run build
npm run check:layout
npm run export:print
npm run build:web
```

Confirm:
- [ ] `npm run build` compiles all 7 bundles cleanly with **0 warnings** and **0 collisions**.
- [ ] `npm run check:layout` reports **0 errors** across all **112 default variants** + all **non-default `all-toggles-strict` variants**.
- [ ] `npm run validate` passes all Zod schemas, CC0 allowlists, provenance hashes, i18n key parity, and bundle/SVG budgets.
- [ ] `npm run export:print` regenerates all 112 PNGs (300 DPI) and 112 vector PDFs cleanly with embedded Noto fonts.
- [ ] `npm run build:web` builds `web-demo/dist/` cleanly and passes mobile + desktop smoke checks.
- [ ] Open `README.md` and check off **"Comprehensive visual audit of all 7 maps"** only after the user reviews the final exported plates.
- [ ] Follow the **Flutter Parity Checklist** in [`OVERALL_PLAN.md`](OVERALL_PLAN.md#explicit-flutter-parity-checklist-flutter_bible_maps--separate-repo) in the companion `flutter_bible_maps` repository.
