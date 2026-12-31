# Public Domain Bible Maps (CC0)

> [!WARNING]
> **Pre-production status — not yet production quality.**
> All 7 core regional maps, the interactive web demo, and downloadable pre-production map packs are available now so reviewers, translators, churches, and developers can preview the project and share feedback. However, the maps have **not yet completed a final visual, cartographic, scholarly, or native-language audit** and should not yet be treated as finished print-ready publications. See [What Needs to Be Done Before Production (v1.0)](#what-needs-to-be-done-before-production-v10) below.

Modular, lightweight, digitally friendly, and print-oriented Bible maps. Every byte in this repository is dedicated to the public domain under [CC0 1.0 Universal](LICENSE). Use, modify, translate, print, or embed them with zero copyright or attribution restrictions.

- **Interactive Web Demo (Pre-production):** https://ethnosdev.github.io/bible-maps/ *(published on release tags or manual workflow dispatch via GitHub Actions)*
- **Pre-production Downloads:** [GitHub Releases](https://github.com/ethnosdev/bible-maps/releases) & [GitHub Actions artifacts](https://github.com/ethnosdev/bible-maps/actions) (compiled `.bundle.json` files, layered SVGs, 300-DPI PNGs, and vector PDFs)
- **Project Specification:** [PROJECT_SPEC.md](PROJECT_SPEC.md)
- **Data Provenance Ledger:** [SOURCES.md](SOURCES.md)
- **Contributing Guide:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Bundle Contract & v2 Terrain Hooks:** [docs/BUNDLE_FORMAT.md](docs/BUNDLE_FORMAT.md) · [docs/TERRAIN_V2.md](docs/TERRAIN_V2.md)

---

## Current Pre-production Atlas (7 Maps)

Every map ships in **4 themes** (`app-light`, `app-dark`, `print-color`, `print-bw`) and **4 languages** (`en`, `es`, `he`, `ar`), compiled into `< 150 KB` pre-projected vector bundles consumed identically by the SVG/PDF/PNG pipeline, the static web demo, and the Flutter package.

| Map ID | Title (English) | Era / Focus | Key Features |
| --- | --- | --- | --- |
| `nt-palestine` | Judea and Galilee in the Time of Jesus | New Testament Levant | NASA NASADEM 30m coastlines, 1st-century regions & roads, `emmaus` & `cana` location variants |
| `pauls-journeys` | Paul's Missionary Journeys | Early Church (Mediterranean) | 18 Roman provinces, 4 toggleable directional journeys (1st, 2nd, 3rd + Voyage to Rome) with distinct B&W dash patterns |
| `exodus` | The Exodus and Wilderness Wanderings | Pentateuch (Egypt–Sinai–Transjordan) | Unified competing route & Mt. Sinai hypotheses (`exodus_south`, `exodus_north`, `exodus_midian`) + shared Transjordan approach |
| `twelve-tribes` | The Twelve Tribes of Israel | Joshua / Settlement of Canaan | 14 tribal territories, toggleable Cities of Refuge bullseye markers (Josh 20), OT era-specific names (*Sea of Chinnereth*, *Salt Sea*, *Jebus*) |
| `monarchy` | The United and Divided Monarchy | Iron Age Kingdoms | 8 kingdoms, toggleable United Monarchy extent overlay, 7 Royal Capital star markers |
| `ancient-near-east` | World of the Patriarchs | Genesis / Fertile Crescent | Continuous ancient Euphrates/Nile channels, 7 borderless cultural regions, toggleable Abraham's Migration route |
| `ot-empires` | Empires of the Old Testament | Assyria, Babylon & Persia | 3 toggleable nested empire overlays, 7 imperial/biblical capital stars, Assyrian & Babylonian exile routes + optional Return from Exile layer |

---

## What Needs to Be Done Before Production (v1.0)

This checklist tracks the remaining work required before removing the pre-production warning and tagging a production `v1.0.0` release:

- [ ] **Comprehensive visual audit of all 7 maps:** Inspect every map across all 4 themes (`app-light`, `app-dark`, `print-color`, `print-bw`) and all 4 languages (`en`, `es`, `he`, `ar`) at 300-DPI PNG and vector PDF to catch any subtle label collisions, awkward wraps, clipped halos, dense-area crowding, legend/scale-bar balance issues, or B&W contrast problems.
- [ ] **Cartographic & historical/scholarly review:** Review ancient coastlines, restored ancient river courses, tribal/kingdom/empire boundaries, road and route paths, place coordinates, confidence tiers (`high` / `moderate` / `disputed` / `traditional`), and competing scholarly hypothesis options.
- [ ] **Native-speaker translation & RTL typography audit:** Proofread biblical place names, era-specific historical names, region names, and UI strings in Spanish (`es`), Hebrew (`he`), and Arabic (`ar`), verifying HarfBuzz/RTL rendering and biblical spelling conventions.
- [ ] **Flutter package parity & testing (separate repo):** Track `flutter_bible_maps` analyzer/test fixes, `CustomPainter` visual parity against the reference SVGs across all 7 maps, themes, and RTL languages, and tap hit-testing / zoom scaling in the separate `flutter_bible_maps` repository.
- [ ] **Web demo & physical print testing:** Test the deployed GitHub Pages web demo across desktop and mobile browsers (pan/zoom, layer/variant toggles, SVG/PNG downloads) and run physical test prints of the PDF exports on color and monochrome laser/inkjet printers.
- [ ] **Pre-release feedback & polish pass:** Address issues reported from pre-production previews, freeze v1.0 bundle/theme contracts, and finalize release packaging.

### Optional Post-v1.0 Enhancements (Not Blocking v1.0)

- [ ] **Additional languages:** Community translations via PR (see [CONTRIBUTING.md](CONTRIBUTING.md#2-adding-a-new-language-via-pull-request)).
- [ ] **City-scale maps:** 1st-century Jerusalem (`jerusalem-nt`: Temple Mount, walls, gates, pools, Golgotha variants), requiring city-scale (meter/foot) schema extensions.
- [ ] **v2 Terrain / elevation layer:** Optional hypsometric contour bands or subtle hillshade using the reserved `terrain` layer hook (see [docs/TERRAIN_V2.md](docs/TERRAIN_V2.md)).

---

## Milestone History

- **Phase 0 & 1 (`nt-palestine`):** CC0 physical data pipeline (Natural Earth 1:10m + NASA NASADEM 30m Levant), Zod/provenance validation, bundle/SVG/Playwright print pipeline, static web demo, and Flutter package.
- **Phase 2.0–2.6 (Core 6-Map Regional Atlas):** Multi-map engine generalization plus `pauls-journeys`, `exodus`, `twelve-tribes`, `monarchy`, `ancient-near-east`, and `ot-empires` (see design docs in `docs/PHASE_2_*_DESIGN.md`).
- **Phase 3 (Pre-production Release Readiness):** GitHub Actions CI, automated GitHub Pages web-demo deployment, pre-production release packaging (`npm run package:release`), `CONTRIBUTING.md`, `docs/TERRAIN_V2.md`, and pre-production notices across the repo and web demo.

---

## Commands

```sh
npm install
npm run fetch:levant     # download NASA NASADEM 30m Levant tiles and build high-res coastline/Galilee
npm run fetch:physical   # download Natural Earth 1:10m data and build data/physical/*.geojson
npm run fetch:i18n       # bootstrap missing translations from Wikidata QIDs (CC0)
npm run build            # compile bundles, render SVGs and sync consumer assets
npm run export:print     # export 300-DPI PNG and vector PDF via Playwright/Chromium
npm run package:release  # build pre-production zip archives in dist/release/
npm run dev              # start the interactive static web demo
npm run audit            # start the local read-only visual audit tool (http://localhost:5174)
npm run build:web        # build the static web demo into web-demo/dist/
npm run check:layout     # run Chromium DOM layout/collision audit across maps
npm run validate         # Zod schemas, CC0 allowlist, provenance and size budgets
npm run typecheck        # TypeScript check
npm test                 # run TypeScript unit tests (node:test)
```

To publish updates intentionally (normal commits to `main` do **not** trigger GitHub Actions):

- **Manual publish (GitHub UI):** Go to **Actions → Publish Maps & Web Demo → Run workflow** on `main` to deploy the web demo (`deploy_pages`) and/or publish a new release by entering a `release_tag` (e.g., `v0.1.0-pre.2`).
- **Tag publish (Git CLI):** Push an annotated `v*` tag (e.g., `git tag -a v0.1.0-pre.2 -m "Pre-production preview" && git push origin v0.1.0-pre.2`) to validate, build print packs, publish the GitHub Release, and deploy the web demo in a single run *(note: deploying GitHub Pages from `v*` tags requires allowing `v*` under Settings → Environments → `github-pages` → Deployment branches and tags)*. Tags containing `-` are automatically marked as GitHub Pre-releases by [`.github/workflows/build.yml`](.github/workflows/build.yml).

---

## Repository Layout

- `data/` — canonical GeoJSON (Natural Earth 1:10m & NASADEM physical layers, `places.geojson`, era layers)
- `i18n/` — decoupled translations (`en`, `es`, `he`, `ar`) with era-specific override support
- `maps/` — declarative map configs for all 7 regional atlas maps (`*.map.json`)
- `themes/` — `app-light`, `app-dark`, `print-color`, `print-bw`
- `scripts/` — build, fetch, validation, release packaging, and rendering pipeline (`scripts/lib/render.ts` is shared with the web demo)
- `docs/` — bundle contract (`BUNDLE_FORMAT.md`), v2 terrain design (`TERRAIN_V2.md`), and per-phase design specs
- `web-demo/` — static Vite + TypeScript viewer and SVG/PNG exporter (deployed to GitHub Pages)
- `audit-tool/` — local-only visual audit studio (`npm run audit`) for dragging/rotating labels, circling map issues, checking `en`/`es`/`he`/`ar` overlaps, and exporting Markdown + annotated PNG reports (see [`audit-tool/README.md`](audit-tool/README.md))
- `.github/workflows/build.yml` — on-demand (`workflow_dispatch` and `v*` tag) validation, print-pack builds, GitHub Pages deploy, and release publishing
- `dist/` — compiled bundles (`dist/bundles/`) and SVGs (`dist/svg/`); generated `dist/png/`, `dist/pdf/`, and `dist/release/` archives are gitignored

*(The companion Flutter `CustomPainter` package, `flutter_bible_maps`, is maintained in a separate repository consuming the same compiled `.bundle.json`, `i18n/`, and `themes/` assets.)*
