# Contributing to Public Domain Bible Maps (CC0)

> [!WARNING]
> **Pre-production status:** This repository is currently in **pre-production**. The 7 core regional maps are functional previews, but they have not yet passed a final visual, cartographic, or scholarly audit. Contributions—especially visual QA reports, historical/geographic corrections, and new language translations—are warmly welcomed.

By submitting a pull request or contribution to this repository, you agree to dedicate your entire contribution to the public domain under **[CC0 1.0 Universal](LICENSE)** with zero attribution or share-alike restrictions.

---

## 1. Strict 100% CC0 / Public Domain Purity

Every single byte of data, vector geometry, coordinate, translation, script, and rendered asset in this repository **must** be CC0 1.0 or US Public Domain. Never copy, trace, scrape, or adapt coordinates, place lists, polygons, or road networks from non-CC0 sources—even if they are "free" or "open source."

### Allowed Sources (`SOURCE_ALLOWLIST` in [`scripts/validate.ts`](scripts/validate.ts))

| `source` tag | Upstream Dataset | License |
| --- | --- | --- |
| `natural-earth-10m` / `natural-earth-50m` | Natural Earth physical & cultural vectors | Public Domain |
| `nasadem-30m` | NASA NASADEM 30m DEM (US Gov) | Public Domain |
| `srtm-swbd` | NASA SRTM Water Body Data (US Gov) | Public Domain |
| `wikidata-cc0` | Wikidata QIDs, coordinates, multilingual labels | CC0 1.0 |
| `ohm-cc0` | OpenHistoricalMap (only if programmatically verified free of non-CC0 `license` tags) | CC0 1.0 |
| `pd-pre1930` | Pre-1930 public domain historical reference maps (e.g., *Survey of Western Palestine*) | Public Domain |
| `original-cc0` | Original polygons, routes, labels, and curated coordinates authored for this project | CC0 1.0 |

### Strictly Forbidden Sources (Do Not Copy or Trace)

- OpenBible.info Geocoding (CC-BY 4.0 + ODbL)
- Pleiades Ancient Places (CC-BY 3.0)
- Itiner-e Roman Roads (CC-BY 4.0)
- OpenStreetMap / OSM (ODbL 1.0)
- Ancient World Mapping Center / AWMC (ODbL / CC-BY-NC)
- unfoldingWord Bible Maps / Theographic Bible Metadata (CC-BY-SA 4.0)
- GSHHG Coastlines (LGPL)

### Provenance Enforcement

- Every GeoJSON feature under `data/` must include a `properties.source` value from the allowlist above.
- Any upstream physical dataset downloaded into `data/physical/` must record its exact URL, version, and SHA-256 hash in `data/physical/provenance*.json` and [`SOURCES.md`](SOURCES.md).
- `npm run validate` fails automatically if any `source` tag is missing/disallowed or if `SOURCES.md` is out of sync.

---

## 2. Adding a New Language (via Pull Request)

Place names, region names, map titles, and UI strings are completely decoupled from map geometry inside `i18n/<lang>.json`.

### Step-by-Step

1. **Install dependencies:**
   ```sh
   npm install
   ```

2. **Bootstrap from Wikidata CC0 labels (optional starting point):**
   ```sh
   npm run fetch:i18n -- --lang <iso-code>
   ```
   For example, `--lang fr` creates/updates `i18n/fr.json` by querying Wikidata QIDs in `data/places.geojson` (CC0).

3. **Complete all required sections in `i18n/<lang>.json`:**
   Compare against [`i18n/en.json`](i18n/en.json) (the reference key list enforced by `scripts/validate.ts`):
   - `_meta`: Set `lang` (BCP 47 code), `dir` (`"ltr"` or `"rtl"`), and `name` (native language name, e.g., `"Français"`).
   - `maps`: Title for every map ID (`nt-palestine`, `pauls-journeys`, `exodus`, `twelve-tribes`, `monarchy`, `ancient-near-east`, `ot-empires`).
   - `places` & `regions`: Translate every key present in `i18n/en.json`.
     - Use a plain string when the name is identical across all eras (e.g., `"capernaum": "Capernaum"`).
     - Use an object `{ "default": "...", "short": "...", "eras": { "<era>": "..." } }` when a site has era-specific historical names (e.g., *Sea of Chinnereth* in `twelve-tribes` vs. *Sea of Galilee* in `nt-palestine`) or a concise `short` label for variant sites.
   - `ui`: Translate all UI, layer, legend, and variant labels.

4. **Check script & typography support:**
   - **LTR & RTL:** Both SVG (`scripts/lib/render.ts`) and downstream renderers (such as the separate `flutter_bible_maps` package) honor `_meta.dir`. RTL languages render water and uncertain labels upright to avoid synthetic oblique slanting.
   - **Fonts:** Print exports (`scripts/export-print.ts`) and the web demo embed open-licensed `@fontsource/noto-*` fonts for Latin, Hebrew, and Arabic. If your language requires another script (e.g., Devanagari, Cyrillic, Greek, CJK), note the corresponding open-licensed Noto font package in your PR so print exports embed it cleanly.

5. **Rebuild, validate, and visually check:**
   ```sh
   npm run build
   npm run validate
   npm test
   npm run export:print -- --lang <iso-code> --format png
   ```
   Inspect the generated PNGs under `dist/png/` (especially dense clusters like Jerusalem/Bethlehem and Galilee, plus legend widths) for any clipped or colliding labels, and open `npm run dev` to verify the web demo UI in your language.

6. **Open a Pull Request:**
   Commit `i18n/<lang>.json` and the rebuilt `dist/svg/*/*.<lang>.svg` files. Never commit `dist/png/` or `dist/pdf/` (they are gitignored and generated in CI).

---

## 3. Proposing & Authoring a New Map

Before authoring a new map, open a GitHub Issue describing the biblical era, geographic extent, scholarly scope, key layers, and any competing hypotheses so we can align on design before writing geometry.

### Architectural Rules

- **Single-scale, lightweight vectors:** No slippy tiles or tile servers. Target **`< 150 KB`** per compiled `.bundle.json` and **`< 200 KB`** per exported `.svg` (enforced by `npm run validate`).
- **Data-first source of truth:** Never hand-edit output SVGs in `dist/svg/`. All outputs must compile deterministically from `data/`, `i18n/`, `themes/`, and `maps/<id>.map.json`.
- **First-class uncertainty:** Tag every place, border, and route with `confidence` (`"high"`, `"moderate"`, `"disputed"`, or `"traditional"`), and use `alternate_group` / `variant` for competing scholarly hypotheses.
- **Keep `nt-palestine` and existing maps regression-free:** Shared edits to `data/places.geojson`, `scripts/`, or `themes/` must not break existing maps.

### Authoring Workflow

1. **Reuse physical base layers:** Use `data/physical/land-levant-pd.geojson` (NASA NASADEM 30m) + `data/physical/levant-ancient-hydro.geojson` for zoomed-in Levant maps, or Natural Earth 1:10m (`data/physical/land-10m.geojson`, `rivers-10m.geojson`, `lakes-ancient.geojson`, `modern-borders.geojson`) for regional/Mediterranean/ANE maps.
2. **Add or reuse places in `data/places.geojson`:**
   - Reuse existing feature IDs whenever a site already exists; simply append the new `era` to its `eras` array.
   - For new sites, cross-check coordinates against Wikidata CC0 (`wikidata_qid`), assign `category`, `importance` (`1`–`3`), `confidence`, and `source`.
3. **Author era layers in `data/eras/<era>/*.geojson`:**
   - Every feature requires a unique `id` and an allowlisted `source` (typically `"original-cc0"`).
4. **Create `maps/<id>.map.json`:**
   - Define `viewport`, `bounds`, `projection` (`conicConformal` or `albers`), `simplification`, `typography`, `layers` (include the `terrain` future placeholder between `land` and `regions`), `legendItems`, `furniture`, `qc`, and any `labelOverrides`.
   - See existing map configs in `maps/` and [`docs/BUNDLE_FORMAT.md`](docs/BUNDLE_FORMAT.md) for all supported fields.
5. **Add translations to all `i18n/*.json` files:**
   - Add the map title under `maps.<id>`, any new place/region names, and any new `layer_*`, `legend_*`, or `variant_*` keys under `ui` across every language file (`en`, `es`, `he`, `ar`, etc.).
6. **Build, inspect QC metrics, and add tests:**
   ```sh
   npm run build
   npm run validate
   npm run typecheck
   npm test
   npm run build:web
   ```
   - Review the QC output printed by `build-bundles.ts` (`collisions`, `underwater`, `roadWaterHits`, etc.) and resolve collisions using `labelOverrides`.
   - Add regression tests in `scripts/lib/render.test.ts`.
   - If you add a new bundle or theme capability, mirror it in `scripts/lib/render.ts`, `web-demo/`, and [`docs/BUNDLE_FORMAT.md`](docs/BUNDLE_FORMAT.md) (and note any downstream update needed in the separate `flutter_bible_maps` repository).
7. **Export and visually inspect PNGs:**
   ```sh
   npm run export:print -- --map <id> --format png
   ```
   Check `print-color`, `print-bw`, `app-light`, and `app-dark` across LTR and RTL languages before opening your PR.

---

## 4. Reporting Visual, Cartographic, or Translation Issues

Because the project is in **pre-production**, bug reports are especially valuable. When filing an issue, please include:

- **Map ID, theme, and language** (e.g., `monarchy` / `print-bw` / `he`)
- **Screenshot or exported SVG/PNG** highlighting the issue
- **Category:** label overlap/clipping, coastline/river/border inaccuracy, historical/scholarly question, translation/RTL shaping, or web/Flutter rendering bug

### Local Visual Audit Tool

For detailed visual QA across one or multiple maps, you can run the local read-only visual audit studio:

```sh
npm run audit
```

Open `http://localhost:5174/` to drag/rotate labels, toggle `anchor`/`twoLine`/`leader`, draw numbered red circles or freehand marks with notes/questions, check `en`/`es`/`he`/`ar` collisions, and save a combined report (`report.md`, annotated PNGs, and reloadable `session.json`) to `docs/visual-audit/reports/<folder>/` without modifying original map files. See [`audit-tool/README.md`](audit-tool/README.md) for full controls and workflow details.

---

## 5. Pull Request Checklist

Before requesting review, verify all checks pass locally:

```sh
npm run validate
npm run typecheck
npm test
npm run build:web
```
