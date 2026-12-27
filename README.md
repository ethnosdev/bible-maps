# Public Domain Bible Maps (CC0)

Modular, lightweight, print-ready Bible maps. Every byte in this repository is dedicated to the public domain under [CC0 1.0 Universal](LICENSE). Use, modify, translate, print, or embed them with no attribution required.

See [PROJECT_SPEC.md](PROJECT_SPEC.md) for the full design and phased plan, and [SOURCES.md](SOURCES.md) for data provenance.

## Status

Phase 0: repository scaffolding and physical data pipeline.

## Commands

```sh
npm install
npm run fetch:physical   # download Natural Earth 1:10m data and build data/physical/*.geojson
npm run validate         # schema, CC0 source allowlist and file-size checks
```
