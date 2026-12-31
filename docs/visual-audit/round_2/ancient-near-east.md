# Visual Audit Round 2: `ancient-near-east` (World of the Patriarchs)

**Status:** Approved audit report & implementation plan (ready for execution).  
**Input Notes:** [`docs/visual-audit/round_2/human_check.md`](./human_check.md) (General + `ancient-near-east` sections) + independent visual, cartographic, and i18n inspection of `dist/png/ancient-near-east/*` across all 4 themes (`app-light`, `app-dark`, `print-color`, `print-bw`) and all 4 languages (`en`, `es`, `he`, `ar`).

---

## 1. Audit Report: Answers to Human Questions

### General Notes

1. **Centering region labels when there is plenty of room**
   - Confirmed on `ancient-near-east`: `ELAM` sits high near its northern border (`y = 424.6`), leaving the main open body of Elam empty, and `BABYLONIA`'s leading `B` sits close to the Tigris River in `en`/`es` while its trailing `A` grazes Babylonia's eastern border.
   - **Decision:** Recenter `ELAM` into the wide-open heart of Elam east of the Karkheh River and southeast of Susa, shift `BABYLONIA` slightly up-west into the widest Tigris-to-border pocket (`y ≈ 436`) so it clears the Tigris without overhanging the eastern border, and reposition `PADDAN-ARAM` into the wider northern corridor (see item 4).

2. **Modern / anachronistic water & place names**
   - **`Persian Gulf` → `Lower Sea`:** "Persian Gulf" (*Sinus Persicus*) is post-Patriarchal (classical Greek / Achaemenid era). Bronze Age Akkadian and Sumerian texts called it the **Lower Sea** (*tâmtum šaplītum* / `A.AB.BA SIG.GA`).
     - **Decision:** Add an `"ancient-near-east"` era override rendering **`Lower Sea`** (`Mar Inferior` / `הים התחתון` / `البحر السفلي`) on `ancient-near-east` **only** — leaving `ot-empires` as `"Persian Gulf"` where Achaemenid Persia is depicted.
   - **`Mediterranean Sea` & `Dead Sea`:** Already render biblically as **`Great Sea`** (`Mar Grande` / `הים הגדול` / `البحر الكبير`) and **`Salt Sea`** (`Mar Salado` / `ים המלח` / `بحر الملح`) on `ancient-near-east`.
     - **Decision:** Keep both unchanged for consistency across all OT maps.
   - **`Lake Van` and `Lake Urmia`:** Both are modern names (Turkish *Van*, Persian *Orumiyeh*) with no attested Patriarchal-era names.
     - **Decision:** Exclude `lake_van` and `lake_urmia` labels from `ancient-near-east`.
   - **`Red Sea`:** Keep as standard English/Spanish/Arabic biblical usage (Hebrew already renders `ים סוף`).
   - **`Syrian Desert` (`syrian_desert`):** "Syria" is classical Greco-Roman, and `המדבר הסורי` / `بادية الشام` are modern names with no attested Patriarchal-era equivalent for the interior steppe.
     - **Decision:** Exclude `syrian_desert` from `ancient-near-east` (`region_labels` `filter.excludeIds`), leaving the interior steppe clean.
   - **`Cyprus` (`cyprus`):** Classical Greek (*Kypros*); in the Middle/Late Bronze Age the island was known as **Alashiya** (and biblically as **Kittim** / **Elishah**, Gen 10:4), and it plays no narrative role in the Patriarchs map.
     - **Decision:** Exclude `cyprus` from `ancient-near-east` (`region_labels` `filter.excludeIds`).

### `ancient-near-east`-Specific Questions

3. **`Salem (Jerusalem)` looks too close to `Bethel`**
   - **Confirmed.** The `jerusalem` dot sits at `(415.0, 535.6)` and `bethel` at `(414.8, 526.6)`, but `jerusalem`'s override currently uses `dy: -4`, putting the label baseline at `y = 531.6` (just `5 px` below Bethel's dot).
   - **Fix:** Shift `jerusalem` down to `dy: 4` (baseline `y = 539.6`) so the label aligns directly with its own dot and separates cleanly below `Bethel` while staying well above `Salt Sea` (`y = 564.5`).

4. **`Paddan-Aram` label placement**
   - Currently `paddan_aram` sits at `(685.5, 285.1)` (`dx: 84, dy: -38`). At `y = 285`, the corridor between `abraham_ur_haran` (`x = 621.1`) and Assyria's border (`x = 744.7`) is only `123.6 px` wide, so `PADDAN-ARAM` sits tight against both the route and Assyria's border.
   - **Historical & polygon mismatch:** Historically, biblical Paddan-aram ("plain of Aram", Gen 25:20, 28:2) centered on the **Haran heartland north/east of the Euphrates** (Upper Mesopotamia, between the Balikh and Khabur rivers), whereas the land southwest of the Euphrates (Ugarit, Aleppo, Ebla, Qadesh, Tadmor, Damascus) is western Aram/Syria. However, the current `paddan_aram` polygon in `data/eras/ancient-near-east/regions.geojson` sprawls across all of western Syria down to Damascus, which makes the label look off-center and naturally invites placing it southwest of the Euphrates.
   - **Decision:** Stay historically consistent: trim the `paddan_aram` polygon to the Haran / Upper Mesopotamia heartland north and east of the Euphrates (from Carchemish/Haran down to Mari, leaving coastal Ugarit and western Syria/Damascus neutral warm land) **and** shift `PADDAN-ARAM` slightly **up-left** (`dx: 78, dy: -48` → `(679.5, 275.1)`, `23 px` below `Haran`'s baseline at `y = 241.8`) where `abraham_ur_haran` (`x = 615.9`) and Assyria's border (`x = 744.1`) open to `128.2 px` (centered at `x = 680.0`). *(Moving down-left instead would narrow the corridor to `118 px` and collide with `abraham_ur_haran`, and `splitTwoLines` only splits on spaces, not hyphens.)*

5. **`Elam` label should be more centered**
   - **Confirmed.** Currently `elam` sits at `(1100.5, 424.6)` (`dx: 28, dy: -46`), hugging the upper edge of the Elam polygon (`y = 385.9..636.1`).
   - **Fix:** Shift `elam` down and east into the open center of the polygon (`dx: 68, dy: 52` → `(1140.5, 522.6)`), cleanly **east** of the north-to-south Karkheh River (`x ≤ 1069` at `y = 525`) and southeast of `Susa` (`dot: 1053.5, 497.5`, label ends `x ≈ 1096, y = 501.5`).

6. **Bottom of the `Babylonia` region cutting through the peninsula and little island**
   - **Digitization artifact, not historical.** In `data/eras/ancient-near-east/regions.geojson`, `babylonia`'s southern edge runs `[48.6, 29.8] → [47.6, 29.5] → [46.4, 29.8]`, slicing arbitrarily across **Bubiyan Island** (`45/54` coastal vertices inside), **Warbah Island** (`16/16` vertices inside), and the northern Kuwait peninsula / Ras al-Subiyah (`11/27` vertices inside). *(Failaka Island lies further south at `29.39–29.47°N` and is already outside.)*
   - **Decision:** Route `babylonia`'s southern edge through the **Khor Abdullah water channel** (between Iraq's Al-Faw Peninsula and Warbah/Bubiyan islands) and inland west from the head of the inlet (`~[47.94, 30.11]`), letting `clipToLand: true` hug the Al-Faw shoreline cleanly without leaving an uncolored coastal strip on Al-Faw or touching Bubiyan, Warbah, or the Kuwait peninsula.

---

## 2. Independent Visual Audit Findings (Additional Fixes Locked In)

1. **`aegyptus` eastern edge leaves an uncolored wedge along Egypt's Red Sea coast:** In `data/eras/ancient-near-east/regions.geojson`, `aegyptus`'s eastern edge runs `[32.5, 29.8] → [32.4, 28.6] → [32.3, 27.6] → [32.2, 26.6]`, while Egypt's Red Sea coast bulges east to `32.9°E` (`28.6°N`), `33.5°E` (`27.6°N`), and `33.7°E` (`27.3°N`) — leaving a visible uncolored beige wedge in the bottom-left just west of `Red Sea` (the same digitization bug fixed in Round 2 `exodus`). **Fix:** Route `aegyptus`'s eastern edge down the middle of the Gulf of Suez / Red Sea (matching `data/eras/exodus/regions.geojson`) so `clipToLand: true` fills Egypt cleanly to the entire shoreline with zero bleed onto Sinai.
2. **Polygonal straight-segment region borders:** `ancient-near-east` still uses unsmoothed straight segments on all 7 regions. **Decision:** Enable `"smooth": true` on the `regions` layer (reusing the symmetric quadratic Bézier `Q` engine implemented in Round 2 `exodus`), while keeping cultural regions borderless (`"noInnerBorders": true`).
3. **`BABYLONIA` tight between the Tigris River and eastern border:** At current `(918.9, 448.1)` (`dx: 24, dy: -76`), the Tigris-to-border gap is `103.9 px` (`x = 866.1..970.0`), so `B` sits close to the Tigris while `A` already touches Babylonia's eastern border (shifting straight east would push `A` outside the polygon). **Fix:** Shift `babylonia` slightly **up** into the wider pocket at `y ≈ 436` (`x = 857.2..963.2`, `106.0 px` wide, midpoint `910.2`) using `dx: 18, dy: -88` (tuned cleanly between the Tigris and the smoothed eastern border in `en`/`es`).
4. **Legend diamond label:** Currently `"Fortress or site"` (`legend_site`), though the only diamond markers on this map are `Kadesh-barnea` and `Sodom (?)`. **Fix:** Switch to `"legend_site_landmark"` (`"Site or landmark"`, already translated in all 4 `i18n/*.json` files).
5. **RTL minor label spacing:**
   - **Hebrew & Arabic `Ur` (`אור כשדים`, `أور الكلدانيين`):** Both lines share the left anchor `x = 961.9` (`text-anchor="end"` in `dir="rtl"`, extending rightward), putting the second line (`y = 586.6`) right across from `Eridu`'s dot (`948.2, 585.3`). **Fix:** Nudge `labelOverridesByLang.{he,ar}.ur` slightly east and up (`dx: 12, dy: -2`) to clear `Eridu` cleanly while checking clearance from `Uruk`.
   - **Arabic `Nineveh` (`نينوى`):** Bottom stroke grazes the curved Tigris bend. **Fix:** Add `labelOverridesByLang.ar.nineveh` (`anchor: "center", dx: 0, dy: -16`).
   - **Arabic `Gaza` (`غزة`):** Currently at `dx: -10, dy: 8` (`y = 557.4`), grazing/clipping the descending `abraham_canaan_egypt` route (`(376.2, 549.4) → (355.8, 560.9)`). **Fix:** Add `labelOverridesByLang.ar.gaza` (`anchor: "right", dx: -10, dy: 0`, baseline `y = 549.4`, clearing both the route below and `Hebron` above).

---

## 3. Implementation Plan

### WP-1: Region Geometry Fixes (`data/eras/ancient-near-east/regions.geojson`)

1. **`babylonia` southern edge (Khor Abdullah water channel):**
   - Preserve the shared `babylonia`/`elam` edge (`[47.8, 30.8] → [48.6, 29.8]`), and replace `[48.6, 29.8], [47.6, 29.5], [46.4, 29.8], [45.2, 30.4]` with a Khor Abdullah channel path running south of Iraq's Al-Faw Peninsula and north of Bubiyan/Warbah islands, then inland west from the inlet head:
     `[48.6, 29.8], [48.52, 29.89], [48.35, 29.92], [48.18, 30.008], [48.09, 30.035], [48.03, 30.025], [47.968, 29.998], [47.956, 30.055], [47.945, 30.108], [47.2, 30.25], [46.4, 30.3], [45.2, 30.4]`
   - Verified against `land-10m.geojson`: `0` vertices inside on Failaka, Warbah, Bubiyan, and the Kuwait peninsula; Al-Faw mainland west of the `babylonia`/`elam` border stays fully colored; `Ur` (`[46.10, 30.96]`) and `Eridu` (`[46.00, 30.82]`) remain comfortably inside `babylonia`.
2. **`aegyptus` eastern edge (Gulf of Suez / Red Sea):**
   - Replace `[32.4, 31.8], [32.6, 30.8], [32.5, 29.8], [32.4, 28.6], [32.3, 27.6], [32.2, 26.6]` with the mid-water Gulf of Suez / Red Sea edge verified in `exodus`:
     `[32.4, 31.8], [32.48, 30.55], [32.55, 29.95], [32.63, 29.5], [32.86, 29.0], [33.15, 28.5], [33.56, 28.1], [33.8, 27.5], [34.15, 27.0], [34.3, 26.5]`
   - Verified against `land-10m.geojson`: 100% of Egypt's Red Sea shoreline inside `aegyptus`, 0 Sinai vertices inside.
3. **`paddan_aram` polygon (trimmed to Upper Mesopotamia / north-east of the Euphrates):**
   - Replace the sprawling western-Syria ring with the Upper Mesopotamia heartland bounded on the west/southwest by the Euphrates (from Carchemish through the Great Bend down to Mari) while preserving the exact shared edges with `assyria` (`[41.7, 37.25] → [42.05, 36.4] → [42.1, 35.4] → [41.9, 34.1]`) and meeting `hatti` at `[37.8, 37.65]` and `babylonia` at `[41.9, 34.1]`:
     `[[37.8,37.65],[39.2,37.65],[40.5,37.5],[41.7,37.25],[42.05,36.4],[42.1,35.4],[41.9,34.1],[41.3,34.4],[40.89,34.55],[40.4,35.15],[39.8,35.65],[39.1,35.85],[38.55,35.88],[38.25,36.45],[38.03,36.84],[37.87,37.3],[37.8,37.65]]`
   - Keeps `Haran`, `Carchemish`, and `Mari` cleanly inside/along `paddan_aram` with zero overlap against `hatti`, `assyria`, `babylonia`, or `canaan`, and passes `checkRegionLabelContainment` for `PADDAN-ARAM` at `(679.5, 275.1)`.

### WP-2: Historical Naming & i18n Updates (`i18n/en.json`, `es.json`, `he.json`, `ar.json`)

Convert `"persian_gulf"` from a plain string to a `NameEntry` object with an `"ancient-near-east"` era override in all 4 languages (leaving default `"Persian Gulf"` intact for `ot-empires`):

1. **`i18n/en.json`:** `{ "default": "Persian Gulf", "eras": { "ancient-near-east": "Lower Sea" } }`
2. **`i18n/es.json`:** `{ "default": "Golfo Pérsico", "eras": { "ancient-near-east": "Mar Inferior" } }`
3. **`i18n/he.json`:** `{ "default": "המפרץ הפרסי", "eras": { "ancient-near-east": "הים התחתון" } }`
4. **`i18n/ar.json`:** `{ "default": "الخليج الفارسي", "eras": { "ancient-near-east": "البحر السفلي" } }`

*(Keep `mediterranean_sea` as `Great Sea` / `Mar Grande` / `הים הגדול` / `البحر الكبير`, `dead_sea` as `Salt Sea` / `Mar Salado` / `ים המלח` / `بحر الملح`, and `red_sea` unchanged.)*

### WP-3: Map Config, Smoothing, Exclusions & Label Positioning (`maps/ancient-near-east.map.json`)

1. **`regions` layer:**
   - Add `"smooth": true` (enables symmetric quadratic Bézier `Q` corner rounding).
   - Keep `"noInnerBorders": true` (borderless cultural regions).
2. **`water_labels` layer:**
   - Add `"excludeIds": ["lake_van", "lake_urmia"]` inside **`"filter"`** (`"filter": { "categories": ["water_label"], "excludeIds": ["lake_van", "lake_urmia"] }`).
   - Remove `lake_van` and `lake_urmia` entries from `labelOverrides`.
3. **`region_labels` layer & `qc`:**
   - Add `"excludeIds": ["syrian_desert", "cyprus"]` inside **`"filter"`** (`"filter": { "categories": ["region_label"], "excludeIds": ["syrian_desert", "cyprus"] }`).
   - Remove `syrian_desert` and `cyprus` from `labelOverrides`, and remove `"cyprus"` from `qc.regionLabelAllowOffshoreIds` (leaving `["canaan"]`).
4. **`legendItems`:**
   - Replace `{ "key": "legend_site", "symbol": "site" }` with `{ "key": "legend_site_landmark", "symbol": "site" }`.
5. **`labelOverrides`:**
   - **`jerusalem`:** `{ "anchor": "left", "dx": 9, "dy": 4 }` (aligns `Salem (Jerusalem)` with its dot, cleanly below `Bethel`).
   - **`paddan_aram`:** `{ "anchor": "center", "dx": 78, "dy": -48 }` (places `PADDAN-ARAM` at `(679.5, 275.1)`, centered in the wider `128.2 px` corridor between `abraham_ur_haran` and Assyria's border, `23 px` below `Haran`).
   - **`elam`:** `{ "anchor": "center", "dx": 68, "dy": 52 }` (centers `ELAM` at `(1140.5, 522.6)` inside the open body of Elam east of the Karkheh River and southeast of `Susa`).
   - **`babylonia`:** `{ "anchor": "center", "dx": 18, "dy": -88 }` (places `BABYLONIA` at `(912.9, 436.1)` in the widest `106 px` Tigris-to-border pocket so it clears the Tigris without overhanging the eastern border).
6. **`labelOverridesByLang`:**
   - **`he.ur`:** `{ "anchor": "left", "dx": 12, "dy": -2, "twoLine": true }`.
   - **`ar.ur`:** `{ "anchor": "left", "dx": 12, "dy": -2, "twoLine": true }`.
   - **`ar.nineveh`:** `{ "anchor": "center", "dx": 0, "dy": -16 }`.
   - **`ar.gaza`:** `{ "anchor": "right", "dx": -10, "dy": 0 }`.
7. **Unit tests (`scripts/lib/render.test.ts`):**
   - Update `"Phase 2.5: ancient-near-east..."` to assert `Lower Sea` (`البحر السفلي`) on `ancient-near-east`, confirm `ot-empires` still renders `Persian Gulf`, and verify excluded modern labels (`Lake Van`, `Lake Urmia`, `Syrian Desert`, `Cyprus`) do not appear.

---

## 4. Verification Checklist (for Execution Phase)

Once approved for implementation, run in this order (rebuilding the bundle *before* running `npm test`):

```sh
npm run typecheck
npm run build:bundles -- ancient-near-east
npm run render:svg
npm run validate
npm test
npm run check:layout -- --map ancient-near-east
npm run export:print -- --map ancient-near-east
```

Visually inspect `app-light.{en,es,he,ar}.png`, `app-dark.en.png`, `print-color.en.png`, and `print-bw.en.png`:

- [ ] `Persian Gulf` renders as `Lower Sea` (`Mar Inferior` / `הים התחתון` / `البحر السفلي`) on `ancient-near-east` while `ot-empires` remains `Persian Gulf`.
- [ ] `Great Sea`, `Salt Sea`, and `Red Sea` remain intact; `Lake Van`, `Lake Urmia`, `Syrian Desert`, and `Cyprus` labels are gone.
- [ ] `Salem (Jerusalem)` aligns with its own dot, cleanly separated below `Bethel`.
- [ ] `PADDAN-ARAM` sits cleanly inside the trimmed Upper Mesopotamia polygon (north/east of the Euphrates), well clear of both `abraham_ur_haran` and Assyria's border across all 4 languages.
- [ ] `ELAM` sits centrally inside the open body of Elam (east of the Karkheh River and southeast of `Susa`).
- [ ] `BABYLONIA` clears the Tigris River in `en` and `es` without overhanging Babylonia's eastern border.
- [ ] `Babylonia`'s southern edge hugs Iraq's Al-Faw shoreline cleanly without slicing across Bubiyan Island, Warbah Island, or the Kuwait peninsula.
- [ ] `Egypt` (`aegyptus`) fills cleanly to the entire western Red Sea coast with no uncolored coastal wedge and zero bleed onto Sinai.
- [ ] Region polygons render with smooth, organic quadratic Bézier (`Q`) curves and remain borderless (`noInnerBorders: true`).
- [ ] Legend displays `"Site or landmark"` across all 4 languages.
- [ ] Hebrew/Arabic `Ur` (`אור כשדים` / `أور الكلدانيين`) clears `Eridu` and `Uruk`, Arabic `Nineveh` (`نينوى`) clears the Tigris River, and Arabic `Gaza` (`غزة`) clears `abraham_canaan_egypt`.
