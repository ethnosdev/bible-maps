# SOURCES.md — Data Provenance Ledger

Every upstream dataset used in this repository must be Public Domain or CC0 and must be listed here with its exact URL, version, and license verification. `npm run validate` fails if a file under `data/physical/` is not documented in this ledger. It also fails if any feature has a `source` value outside the CC0 allowlist (see `scripts/validate.ts`).

## Natural Earth 1:10m (Public Domain)

- **Publisher:** Natural Earth — <https://www.naturalearthdata.com/>
- **License:** Public Domain. Natural Earth's terms of use state: "All versions of Natural Earth raster + vector map data found on this website are in the public domain. You may use the maps in any manner, including modifying the content and design, electronic dissemination, and offline use. Attribution is not required." (<https://www.naturalearthdata.com/about/terms-of-use/>)
- **Version:** 5.1.2, fetched as GeoJSON from the official `nvkelso/natural-earth-vector` repository (maintained by Natural Earth's author), tag `v5.1.2`.
- **Fetched by:** `npm run fetch:physical` (`scripts/fetch-physical.ts`)
- **Processing:** Clipped to the Biblical-world bounding box (west 10°E, south 22°N, east 55°E, north 46°N) with `mapshaper`. Properties were reduced to `id`, `name` and `source`. Coordinates were rounded to 4 decimals. `data/physical/provenance.json` is the machine-readable form of this table.

| Output file | Natural Earth file | Download URL | SHA-256 (raw download) |
| --- | --- | --- | --- |
| `data/physical/land-10m.geojson` | `ne_10m_land` | <https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_land.geojson> | `1ac90796408bc6ad6911d69448485d3c4dbf2190370080368a09976e1c9f7416` |
| `data/physical/rivers-10m.geojson` | `ne_10m_rivers_lake_centerlines` | <https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_rivers_lake_centerlines.geojson> | `bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a` |
| `data/physical/lakes-ancient.geojson` | `ne_10m_lakes` | <https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_lakes.geojson> | `2d036f53dedec578001c5c30c2959ee7d4eebc1306900fa4367c49929ec8f2d9` |
| `data/physical/modern-borders.geojson` | `ne_10m_admin_0_countries` | <https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries.geojson> | `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255` |

### Ancient-water adjustments

- **Lakes** (`lakes-ancient.geojson`): all features Natural Earth classes as `Reservoir` are removed. This includes Mingachevir, Habbaniyah, Tharthar, Karakaya and Atatürk. Great Bitter Lake is also removed, because it was a dry salt basin until the Suez Canal opened in 1869. Lake Nasser and Lake Assad are not present in Natural Earth 1:10m lakes. A name-based exclusion list in the script covers them in case a later Natural Earth release adds them.
- **Rivers** (`rivers-10m.geojson`): only `River` features are kept. Modern canals (Suez Canal, Ismailiya Canal, and others) are removed.
- **Not yet adjusted:** the land layer and the Dead Sea use modern shorelines. Historic Dead Sea and Lake Hula shorelines will be handled with pre-1930 public-domain references in a later phase.

## Planned sources (not yet imported)

| Source | License | Intended use |
| --- | --- | --- |
| NASA SRTM Water Body Data (SWBD) | Public Domain (US Government) | High-detail shorelines for Galilee, the Dead Sea and the Levant coast. |
| Wikidata | CC0 | Place QIDs, coordinates and multilingual labels. |
| OpenHistoricalMap | CC0 by default, only after per-element license filtering | Optional historical features. |
| Pre-1930 public-domain maps | US Public Domain | Historical reference only. |

## Forbidden sources

Never import data from these, even if they are described as open or free. See `PROJECT_SPEC.md` section 3.

OpenBible.info geocoding, Pleiades, Itiner-e, OpenStreetMap, Ancient World Mapping Center (AWMC), unfoldingWord Bible Maps / Theographic Bible Metadata, GSHHG.
