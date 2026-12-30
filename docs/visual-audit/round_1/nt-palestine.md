# Visual Audit Plan 1 of 7: `nt-palestine` (Judea and Galilee in the Time of Jesus)

**Audience:** Implementing engineering agent.  
**Prerequisite:** `docs/visual-audit/OVERALL_PLAN.md` MUST be implemented and committed first.  
**Scope:** Map-specific fixes for `maps/nt-palestine.map.json` only. Do **not** modify any other `maps/*.map.json`, `themes/*.json`, or `scripts/*` files.

---

## 0. Audit Findings Summary

### Resolved Automatically by `OVERALL_PLAN.md`
- Left-edge graticule ticks (`31°N`, `32°N`, `33°N`) clipping at `x0 = -0.7 px`.
- Harsh white halos on `Mediterranean Sea`, `Sea of Galilee`, and `Dead Sea` (now water-matched via `onWater: true`).
- Missing halo on `region_labels` (now soft haloed so roads/borders never slash across `SAMARIA`, `GAULANITIS`, etc.).
- Hardcoded `+5 px` RTL hollow-marker shift pushing `cana_kafr_kanna` (`قانا (؟)` / `קנה (?)`) into `via_maris_galilee`.
- Title cartouche asymmetric horizontal padding (`+48–55 px` trailing whitespace) and bottom-heavy Legend padding (`24 px`).
- RTL scale bar right-tick overhang (`50 ק"מ`, `50 كم`) and Arabic Western digits (`0, 25, 50` → `٠, ٢٥, ٥٠`).

### Remaining Map-Specific Defects Addressed Below
1. **Critical — `capernaum` halo clipping `chorazin` dot** (all 4 themes, all 4 languages): `capernaum` (`dy: -1`) halo bites into the lower-left edge of `chorazin`'s dot (`627, 351.4`).
2. **Critical — `samaria` region label straddling `ridge_route`** (all 4 themes, all 4 languages): `dx: 38, dy: 64` places `SAMARIA`/`שומרון`/`السامرة` straight over the heavy north–south road.
3. **Critical — `gaulanitis` (`GAULANÍTIDE`) crossed by `decapolis_road` in Spanish** (`print-color.es`, `print-bw.es`).
4. **Critical — `mount_carmel` straddling both `coastal_road_north` and the Mediterranean coastline** (all 4 themes, all 4 languages).
5. **Critical — `qumran` severely detached (`dy: 18`) from its diamond marker**, crowding the Dead Sea shoreline and `Herodium` (all 4 themes, all 4 languages).
6. **Critical — `bethsaida` vs `sea_of_galilee` near-collision (~1–2 px gap) in `he`/`ar`** (`בית צידה` / `ים הגליל`, `بيت صيدا` / `بحر الجليل`).
7. **Critical — `all-toggles-strict` collisions** (detected by Chromium DOM audit):
   - `ephraim("Ephraim ?")` overlaps `jordan_river("Jordan River")` by `3.1 px`.
   - `emmaus_qubeibeh("Emmaus (Qubeibeh)?")` overlaps `lydda("Lydda")` by `1.3 px`.
   - `jerusalem` grazes `emmaus_motza`'s marker by `0.8 px`.
8. **Moderate — Road crossings & crowding:** `nain` crosses `via_maris_galilee`; `scythopolis` crosses `ridge_route`; `sychar` crowds `mount_gerizim`; `legend` right margin tight in Spanish (`width: 270` → `280`); `scaleBar.y` (`1178` → `1168`) for extra bottom print-frame margin.

---

## 1. WP-1: Update `labelOverrides` and `furniture` in `maps/nt-palestine.map.json`

### Files to Edit
- `maps/nt-palestine.map.json`

### Exact Edits to `labelOverrides`
Replace/insert the following exact entries inside `"labelOverrides"` (keep all unlisted overrides untouched):

| Key | Old Value | New Exact Value | Reason |
| --- | --- | --- | --- |
| `"sea_of_galilee"` | `{ "anchor": "center", "dx": 22, "dy": -6, "twoLine": true }` | `{ "anchor": "center", "dx": 22, "dy": 4, "twoLine": true }` | Opens clean 8+ px gap below `bethsaida` in `he`/`ar` |
| `"gaulanitis"` | `{ "anchor": "center", "dx": -14, "dy": -24 }` | `{ "anchor": "center", "dx": -30, "dy": -24 }` | Clears `decapolis_road` for Spanish `GAULANÍTIDE` |
| `"samaria"` | `{ "anchor": "center", "dx": 38, "dy": 64 }` | `{ "anchor": "center", "dx": -26, "dy": 10 }` | Places `SAMARIA` in open hill country clear of `ridge_route` & `antipatris` |
| `"mount_carmel"` | `{ "anchor": "right", "dx": -9, "dy": 6, "twoLine": true }` | `{ "anchor": "right", "dx": -15, "dy": -2, "twoLine": true, "leader": true }` | Moves cleanly offshore with crisp leader line; clears coastal road & shoreline |
| `"chorazin"` | `{ "anchor": "right", "dx": -8, "dy": -10 }` | `{ "anchor": "right", "dx": -8, "dy": -12 }` | Opens space above `capernaum` |
| `"capernaum"` | `{ "anchor": "right", "dx": -9, "dy": -1 }` | `{ "anchor": "right", "dx": -9, "dy": 4 }` | Eliminates halo bite on `chorazin` dot |
| `"magdala"` | `{ "anchor": "right", "dx": -8, "dy": 0 }` | `{ "anchor": "right", "dx": -8, "dy": 4 }` | Keeps even vertical spacing below `capernaum` |
| `"tiberias"` | `{ "anchor": "right", "dx": -8, "dy": 3 }` | `{ "anchor": "right", "dx": -8, "dy": 5 }` | Keeps even vertical spacing below `magdala` |
| `"hippos"` | `{ "anchor": "left", "dx": 8, "dy": 6 }` | `{ "anchor": "left", "dx": 8, "dy": 10 }` | Keeps clearance below lowered `sea_of_galilee` |
| `"cana_kafr_kanna"` | `{ "anchor": "left", "dx": 7, "dy": 7, "twoLine": true }` | `{ "anchor": "left", "dx": 7, "dy": 8, "twoLine": true }` | Clean clearance in default & all-variants modes (after RTL `+5px` hack removal) |
| `"scythopolis"` | `{ "anchor": "right", "dx": -9, "dy": 4 }` | `{ "anchor": "center", "dx": -2, "dy": -12 }` | Clears `ridge_route` and `pella` in all 4 languages |
| `"nain"` | `{ "anchor": "right", "dx": -8, "dy": 4 }` | `{ "anchor": "center", "dx": 0, "dy": 16 }` | Clears `via_maris_galilee` and `mount_tabor` |
| `"sychar"` | `{ "anchor": "left", "dx": 8, "dy": -2 }` | `{ "anchor": "left", "dx": 8, "dy": -5 }` | Relieves vertical crowding with `mount_gerizim` |
| `"ephraim"` | *(absent — auto-placed)* | `{ "anchor": "right", "dx": -8, "dy": 4 }` | Fixes `all-toggles-strict` `3.1 px` overlap with `jordan_river` |
| `"emmaus_qubeibeh"` | `{ "anchor": "center", "dx": -12, "dy": -24, "twoLine": true }` | `{ "anchor": "center", "dx": 4, "dy": -24, "twoLine": true }` | Fixes `all-toggles-strict` `1.3 px` overlap with `lydda` |
| `"jerusalem"` | `{ "anchor": "right", "dx": -9, "dy": 10 }` | `{ "anchor": "right", "dx": -9, "dy": 13 }` | Clears `emmaus_motza` marker in `all-toggles-strict` |
| `"bethany"` | `{ "anchor": "left", "dx": 7, "dy": 4 }` | `{ "anchor": "left", "dx": 7, "dy": 0 }` | Gives room above `qumran` |
| `"qumran"` | `{ "anchor": "right", "dx": -7, "dy": 18 }` | `{ "anchor": "right", "dx": -9, "dy": 8, "leader": true }` | Fixes severe marker detachment & Dead Sea shore crowding |

### Exact Edits to `furniture`
Change:
```json
  "furniture": {
    "title": { "x": 38, "y": 54 },
    "northArrow": { "x": 936, "y": 86 },
    "scaleBar": { "x": 42, "y": 1178, "kmChoices": [10, 20, 25, 50, 100] },
    "legend": { "x": 694, "y": 1002, "width": 270, "height": 214 }
  }
```
to:
```json
  "furniture": {
    "title": { "x": 38, "y": 54 },
    "northArrow": { "x": 936, "y": 86 },
    "scaleBar": { "x": 42, "y": 1168, "kmChoices": [10, 20, 25, 50, 100] },
    "legend": { "x": 684, "y": 1002, "width": 280, "height": 214 }
  }
```

### WP-1 Done Check
```sh
npm run build:bundles -- nt-palestine
npm run render:svg
npm run validate
npm run check:layout -- --map nt-palestine
```
Must exit `0` with **0 collisions**, **0 all-variant collisions**, and **0 Chromium DOM errors** across all 16 default variants and all 4 `all-toggles-strict` variants.

---

## 2. WP-2: Re-Export Print Assets & Mandatory Visual Verification Gate

Run:
```sh
npm run export:print -- --map nt-palestine
```
Open and visually inspect at high resolution:
- `dist/png/nt-palestine/print-color.en.png`
- `dist/png/nt-palestine/print-color.es.png`
- `dist/png/nt-palestine/print-color.he.png`
- `dist/png/nt-palestine/print-color.ar.png`
- `dist/png/nt-palestine/print-bw.en.png`
- `dist/png/nt-palestine/app-dark.ar.png`

Verify every item:
- [ ] `Capernaum` halo no longer bites into `Chorazin`'s marker dot in any language.
- [ ] `SAMARIA` / `שומרון` / `السامرة` sits cleanly in open hill country clear of `ridge_route`.
- [ ] Spanish `GAULANÍTIDE` sits cleanly clear of `decapolis_road`.
- [ ] `Mount Carmel` sits cleanly offshore with a crisp hairline leader to its triangle.
- [ ] `Qumran` sits close to its diamond marker with a crisp leader line, well clear of `Herodium` and the Dead Sea shore.
- [ ] `Bethsaida` and `Sea of Galilee` have comfortable vertical separation in `he` and `ar`.
- [ ] `Nain` and `Scythopolis` sit cleanly off `via_maris_galilee` and `ridge_route`.
- [ ] Legend (`width: 280`) gives Spanish `Ubicación incierta o tradicional` comfortable right margin; scale bar has generous bottom margin.

Commit `maps/nt-palestine.map.json` and rebuilt `dist/bundles/nt-palestine.bundle.json` / `dist/svg/nt-palestine/*.svg` cleanly before starting Plan 2 (`pauls-journeys.md`).
