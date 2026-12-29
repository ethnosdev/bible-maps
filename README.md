# Public Domain Bible Maps (CC0)

Modular, lightweight, print-ready Bible maps. Every byte in this repository is dedicated to the public domain under [CC0 1.0 Universal](LICENSE). Use, modify, translate, print, or embed them with no attribution required.

See [PROJECT_SPEC.md](PROJECT_SPEC.md) for the full design and phased plan, and [SOURCES.md](SOURCES.md) for data provenance.

## Status

- **Phase 1 complete (`nt-palestine` v1 frozen):** Judea and Galilee in the Time of Jesus with NASA NASADEM 30m coastlines, Wikidata-verified places, 4 themes × 4 languages (`en`, `es`, `he`, `ar`), SVG/PNG/PDF exports, interactive web demo, and Flutter widget package.
- **Phase 2.0–2.1 complete (`pauls-journeys`):** Generalized multi-map engine (`role`, `legendItems`, `routeDashes`, `empireColors`, `includeIds`, configurable QC gates) and Paul's Missionary Journeys (1st, 2nd, 3rd journeys + Voyage to Rome as toggleable directional layers across all 4 themes and 4 languages). See [docs/PHASE_2_1_DESIGN.md](docs/PHASE_2_1_DESIGN.md) and [PROJECT_SPEC.md](PROJECT_SPEC.md#10-phased-implementation-plan) for the Phase 2 rollout order.
- **Phase 2.2 complete (`exodus`):** The Exodus and Wilderness Wanderings with unified competing route & Mount Sinai hypotheses (`exodus_south` / Jebel Musa, `exodus_north` / Jebel Helal, `exodus_midian` / Jabal al-Lawz) plus shared Transjordan journey to Canaan, era-specific naming (`Rabbah`), distinct color + B&W dash patterns, and full 4-language / Flutter parity. See [docs/PHASE_2_2_DESIGN.md](docs/PHASE_2_2_DESIGN.md).
- **Phase 2.3 complete (`twelve-tribes`):** The Twelve Tribes of Israel reusing NASA NASADEM 30m Levant coastlines and ancient hydrography (including the Kishon River), 14 tribal territories (East/West Manasseh, Dan South/North, Simeon enclave in Judah) with borderless color fills and inland dotted boundaries in `print-bw`, dedicated toggleable Cities of Refuge bullseye markers (Josh 20), OT era-specific naming (`Sea of Chinnereth`, `Salt Sea`, `Great Sea`, `Jebus (Jerusalem)`, `Dan (Laish)`, `Beth-shan`, `Ashdod`, `Acco`, `Rabbah`), and full 4-language / Flutter parity. See [docs/PHASE_2_3_DESIGN.md](docs/PHASE_2_3_DESIGN.md).
- **Phase 2.4 complete (`monarchy`):** The United and Divided Monarchy reusing NASA NASADEM 30m Levant coastlines (`33.8°E–36.7°E`, `30.25°N–33.75°N`), 8 Iron Age kingdoms (Israel, Judah, Philistia, Phoenicia, Aram, Ammon, Moab, Edom) with borderless color fills and inland dotted borders in `print-bw`, independently toggleable United Monarchy extent overlay (David & Solomon, default ON), 7 Royal Capital 5-pointed star markers (`Jerusalem`, `Samaria`, `Damascus`, `Tyre`, `Rabbah`, `Kir-hareseth`, `Bozrah`), OT era-specific naming (`Samaria`, `Rabbah`, `Beth-shan`, `Ashdod`, `Acco`, `Sea of Chinnereth`, `Salt Sea`, `Great Sea`), and full 4-language / Flutter / web click-inspection parity. See [docs/PHASE_2_4_DESIGN.md](docs/PHASE_2_4_DESIGN.md).
- **Phase 2.5 complete (`ancient-near-east`):** World of the Patriarchs (`1250 × 800`, Egypt/Nile Delta to Elam/Persian Gulf, Hattusa & Mount Ararat to the Red Sea) with restored continuous Natural Earth Euphrates/Murat/Nile reservoir channels, 7 soft borderless cultural regions (`Egypt`, `Canaan`, `Paddan-aram`, `Hatti`, `Assyria`, `Babylonia`, `Elam`) leaving the Syrian & Arabian deserts neutral to highlight the Fertile Crescent, toggleable dashed directional Abraham's Migration route (`Ur → Haran → Canaan → Egypt`), OT era-specific naming (`Salem (Jerusalem)`, `Salt Sea`, `Great Sea`), uncertain Genesis landmarks (`Mount Ararat (?)`, `Sodom (?)`), and full 4-language / Flutter parity. See [docs/PHASE_2_5_DESIGN.md](docs/PHASE_2_5_DESIGN.md).
- **Phase 2.6 complete (`ot-empires`):** Empires of the Old Testament (`1250 × 780`, Lydia/Sardis & Egypt/Thebes to Media/Ecbatana & Persis/Persepolis; offline Natural Earth BBOX expanded to `6°E–62°E`) with 3 independently toggleable nested empire polygon layers (`Persian Empire c. 500 BC`, `Assyrian Empire c. 665 BC`, `Babylonian Empire c. 560 BC`) styled with light fills and distinct dotted/solid/dashed borders, 7 Imperial & Biblical Capital 5-pointed star markers (`Jerusalem`, `Samaria`, `Nineveh`, `Babylon`, `Susa`, `Ecbatana`, `Persepolis`), toggleable directional `Assyrian Exile (722 BC)` and `Babylonian Exile (586 BC)` routes plus an optional interactive `Return from Exile (538–445 BC)` layer, OT era-specific naming (`Samaria`, `Great Sea`), and full 4-language / Flutter parity — completing the 6-map Phase 2 core regional atlas. See [docs/PHASE_2_6_DESIGN.md](docs/PHASE_2_6_DESIGN.md).

## Commands

```sh
npm install
npm run fetch:levant     # download NASA NASADEM 30m Levant tiles and build high-res coastline/Galilee
npm run fetch:physical   # download Natural Earth 1:10m data and build data/physical/*.geojson
npm run fetch:i18n       # bootstrap missing translations from Wikidata QIDs (CC0)
npm run build            # compile bundles, render SVGs and sync consumer assets
npm run export:print     # export 300-DPI PNG and vector PDF via Playwright/Chromium
npm run dev              # start the interactive static web demo
npm run build:web        # build the static web demo into web-demo/dist/
npm run validate         # Zod schemas, CC0 allowlist, provenance and size budgets
npm run typecheck        # TypeScript check
npm test                 # run TypeScript unit tests (node:test)
```

## Layout

- `data/` — canonical GeoJSON (Natural Earth 1:10m physical layers, `places.geojson`, era layers)
- `i18n/` — decoupled translations (`en`, `es`, `he`, `ar`) with era-specific override support
- `maps/` — declarative map configs (`nt-palestine.map.json`)
- `themes/` — `app-light`, `app-dark`, `print-color`, `print-bw`
- `scripts/` — build, fetch, validation and rendering pipeline (`scripts/lib/render.ts` is shared with the web demo)
- `web-demo/` — static Vite + TypeScript viewer and SVG/PNG exporter
- `packages/flutter_bible_maps/` — zero-dependency Flutter `CustomPainter` package and example app
- `dist/` — compiled bundles (`dist/bundles/`) and SVGs (`dist/svg/`); print PNGs/PDFs are generated into `dist/png/` and `dist/pdf/` (gitignored)
