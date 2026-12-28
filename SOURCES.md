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

- **Lakes** (`lakes-ancient.geojson`): all features Natural Earth classes as `Reservoir` are removed. This includes Mingachevir, Habbaniyah, Tharthar, Karakaya and Atatürk. Great Bitter Lake is also removed, because it was a dry salt basin until the Suez Canal opened in 1869. Lake Nasser and Lake Assad are not present in Natural Earth 1:10m lakes. A name-based exclusion list in the script covers them in case a later Natural Earth release adds them. Modern split Dead Sea basins (`lake_dead_sea` and `lake_dead_sea_2`) and Natural Earth's angular Sea of Galilee (`lake_sea_of_galilee`) are replaced by the continuous 1st-century Dead Sea, smooth Sea of Galilee, and Lake Hula polygons from `data/physical/levant-ancient-hydro.geojson`.
- **Rivers** (`rivers-10m.geojson`): only `River` features are kept. Modern canals (Suez Canal, Ismailiya Canal, and others) are removed. Natural Earth's stair-stepped `river_jordan` is removed completely and replaced by the smooth `river_jordan`, Upper Jordan (`river_jordan_upper`), Yarmuk, Jabbok, Arnon, and Kishon from `data/physical/levant-ancient-hydro.geojson`.

### Levant Ancient Hydrography Override (`data/physical/levant-ancient-hydro.geojson`)

- **License:** Public Domain / CC0 (`pd-pre1930` for historic shorelines derived from pre-1930 Survey of Western Palestine continuity merged with Natural Earth 1:10m shoreline; `original-cc0` for schematic biblical river centerlines).
- **Contents:** Continuous 1st-century Dead Sea (`lake_dead_sea`, uniting the north and south basins via the Lynch Strait), smooth Sea of Galilee (`lake_sea_of_galilee`), historic Lake Hula (`lake_hula`, drained in the 1950s), `river_jordan`, `river_jordan_upper`, `river_yarmuk`, `river_jabbok`, `river_arnon`, and `river_kishon`.
- **Applied by:** `npm run fetch:physical` (`scripts/fetch-physical.ts`).
- **Note:** NASA NASADEM 30m (US Government Public Domain) is now auto-downloaded for the Levant via `npm run fetch:levant` and provides the high-resolution Mediterranean coastline and Sea of Galilee shoreline.

## NASA NASADEM 30m (Public Domain)

- **Publisher:** NASA / OpenTopography S3 mirror — <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/>
- **License:** Public Domain (US Government / NASA).
- **Dataset:** `NASADEM_HGT` v001 (1-arcsecond / ~30m GeoTIFF tiles).
- **Fetched by:** `npm run fetch:levant` (`scripts/fetch-nasadem-levant.ts`). Raw `.tif` tiles are cached in `.cache/nasadem/` (gitignored) and never committed.
- **Processing:** Downsampled 4× (~120m grid), Mediterranean ocean classified via west-edge BFS flood-fill (preserving the below-sea-level Jordan Rift Valley), Sea of Galilee extracted via BFS flood-fill around seed `(35.58°E, 32.82°N)`, traced with exact boundary loop extraction (`scripts/lib/marching-squares.ts`), and simplified with `mapshaper` Visvalingam (`interval=250m` for land, `interval=200m` for Sea of Galilee). `data/physical/provenance-nasadem.json` is the machine-readable form of this table.
- **Output:** `data/physical/land-levant-pd.geojson` (and `lake_sea_of_galilee` inside `data/physical/levant-ancient-hydro.geojson`).

| Tile | Download URL | SHA-256 (raw tile) |
| --- | --- | --- |
| `NASADEM_HGT_n30e033.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n30e033.tif> | `deae7cd33eb68164a246b10fbb2a1745cdc398096a24f55604642b66f6f7619b` |
| `NASADEM_HGT_n30e034.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n30e034.tif> | `4df04b2ec70cc99a8da426d3917c7586260cd35cf0da93a9f2730d1310769e9b` |
| `NASADEM_HGT_n30e035.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n30e035.tif> | `2e216c34771e9f95ad162f678791416ab4649c1eb600ed97beb231677ccf6bc5` |
| `NASADEM_HGT_n30e036.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n30e036.tif> | `7e6681db264284112738d51b2e8863b0c9bdf4a82a1c575ae16c5e99895b9ba6` |
| `NASADEM_HGT_n31e033.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n31e033.tif> | `ecbdb478d066b223e4e33e9301aa1c088af2fb0f05ea1d7bbf5c67b7156de74a` |
| `NASADEM_HGT_n31e034.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n31e034.tif> | `94c32e0af843e6eb39cb8d9c8c12a9e0a700c406f17095b15d5e31e5b517466a` |
| `NASADEM_HGT_n31e035.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n31e035.tif> | `5f02b244262667c1cf0c6f3f55f0c75b96eb3db1ff388b7bc782e62f38d40c21` |
| `NASADEM_HGT_n31e036.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n31e036.tif> | `f8ab3d04d2965802c81aea3a5d58694be8bee6028321f4d571e29c72f2daa516` |
| `NASADEM_HGT_n32e034.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n32e034.tif> | `86568f01dd674b36128d1cc2ad9acc99fc1b61293ea0881a4f6f86df48c3885b` |
| `NASADEM_HGT_n32e035.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n32e035.tif> | `a13bf9f7cea729409e0bcb9554b13ac508cad5c4fe9fbb1105f0aeaef1a1fd19` |
| `NASADEM_HGT_n32e036.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n32e036.tif> | `01af12564fdcadda0cd517f8148dddedc0e0e6e2b651f693180ef13302121802` |
| `NASADEM_HGT_n33e035.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n33e035.tif> | `04177b1bff641039bd0a0561025ff651d7c7be7ac64ff0386c5c3bf307a6da6e` |
| `NASADEM_HGT_n33e036.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n33e036.tif> | `578c82b508cd7cff3f510541d8dab67a3a18cabbde2f8edc3c2aad3b671e9317` |
| `NASADEM_HGT_n34e033.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n34e033.tif> | `8fe614fb35be9916e609b01a5ca68afc54eb5d697df3cccba0458c92223dd38a` |
| `NASADEM_HGT_n34e034.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n34e034.tif> | `c2f85d0ccdbbab253590b3791f62f43cae0346a1ed97c75ce86b38af76d4cede` |
| `NASADEM_HGT_n34e035.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n34e035.tif> | `000f2319b3024edbf0edac55f817a75e0b5cacdb02c7eb62d28270269eabcc51` |
| `NASADEM_HGT_n34e036.tif` | <https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/NASADEM_HGT_n34e036.tif> | `9b38de8235c776df7f6a4c48ed8b7df6689d39dfbb8623fcf7fab3459f2b2337` |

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
