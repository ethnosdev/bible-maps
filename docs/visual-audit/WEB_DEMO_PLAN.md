# Web Demo Visual, UX, RTL, Accessibility & Export Plan (`web-demo/`)

**Audience:** Implementing engineering agent.  
**Execution order:** Execute **after** `OVERALL_PLAN.md` and the 7 per-map plans (or independently after `OVERALL_PLAN.md` once `npm run sync:assets` has updated `web-demo/public/data/`).  
**Rule of execution:** Execute Work Packages **WP-1 through WP-5** in exact numerical order. Do **not** add new npm dependencies. Verify with `npm run typecheck`, `npm run build:web`, and Playwright visual/interaction checks at desktop (`1280×800`), tablet (`900×700`), and mobile (`390×844`) viewports in both `app-light` (`en`) and `app-dark` (`ar`).

---

## 0. Audit Summary (14 Concrete Defects Found in `web-demo/`)

Static inspection of `web-demo/index.html`, `web-demo/src/main.ts`, and `web-demo/src/styles.css` uncovered:
1. **Critical — Mobile sidebar trapped open on initial load** (`styles.css:334-348`): At `<= 760px`, `.sidebar` starts uncollapsed at `z-index: 30` covering `#sidebar-toggle` (`z-index: 10`), with no close button and no backdrop—mobile users cannot see the map.
2. **Critical — Click-to-inspect place toast is completely dead** (`main.ts:436, 499-509`): `stage.setPointerCapture(e.pointerId)` retargets `pointerup`'s `e.target` to `#map-stage`, so `(e.target as Element)?.closest("[data-id]")` is always `null`.
3. **Critical — Async race condition & crash on rapid map/theme/lang switching** (`main.ts:325-346`): `currentMapId`/`currentThemeId`/`currentLang` mutate *before* awaiting `fetchJson`, causing `cache.*.get(...)!` to crash with `undefined` if another render triggers mid-fetch.
4. **Visual — Map SVG clips at 100% zoom on desktop** (`styles.css:306-312`): `.map-canvas svg` uses `max-width: 92vw; max-height: 88vh;` instead of fitting inside `.map-stage` (`100%`), clipping horizontally when the 280 px sidebar is open.
5. **Visual — Wrong cursor across entire map** (`styles.css:314`): `.map-canvas [data-id] { cursor: pointer; }` matches land, rivers, roads, and regions, overriding `.map-stage`'s `grab` cursor everywhere.
6. **Visual — `app-dark` leaves entire UI chrome bright white** (`main.ts:206`, `styles.css:1-10`).
7. **Visual — Floating toolbar overlaps top map title/north arrow & `100vh` mobile browser bar clipping** (`styles.css:29, 179, 234-243`).
8. **UX — Zoom `±` buttons don't scale around viewport center when panned** (`main.ts:360-363`).
9. **RTL & i18n — Untranslated `<title>` & `aria-label`s, missing `en` fallbacks on map titles/place toast, missing Noto Hebrew/Arabic in UI font stack, unisolated RTL toast string, flipped zoom `−`/`+` order in RTL.**
10. **Accessibility — Collapsed desktop sidebar stays keyboard-focusable (`inert` missing), `#sidebar-toggle` lacks `aria-expanded`/`aria-controls`, `#map-stage` `role="img"` hides inline SVG `<title>`, `#toast` lacks `role="status" aria-live="polite"`, no keyboard pan/zoom, no `:focus-visible` ring.**
11. **Export & Print — `exportSvg()` omits embedded fonts; `exportPng()` embeds all unused unicode-range subsets (Cyrillic/Greek/Vietnamese), uses single-occurrence `String.replace` with `$`-substitution hazard, lacks loading/disabled button state, and there is no Print button or `@media print` stylesheet.**

---

## 1. WP-1: Fix Mobile Drawer, Layout Sizing, Dark Chrome & Toolbar Positioning (`web-demo/index.html`, `web-demo/src/styles.css`)

### Files to Edit
- `web-demo/index.html`
- `web-demo/src/styles.css`

### Exact Changes in `web-demo/index.html`
1. Inside `<header class="sidebar-header">`, add a mobile close button:
   ```html
   <div class="sidebar-title-row">
     <h1>
       <span data-ui="app_title">Bible Maps</span>
       <span class="badge">CC0</span>
       <span class="badge badge-preprod" data-ui="preprod_badge">Pre-production</span>
     </h1>
     <button id="sidebar-close" type="button" class="icon-close-btn" aria-label="Close controls">✕</button>
   </div>
   ```
2. Add a backdrop right after `</aside>`:
   ```html
   <div id="sidebar-backdrop" class="sidebar-backdrop" hidden></div>
   ```
3. Inside `<section class="control-group exports">`, add a **Print** button:
   ```html
   <button id="print-map" type="button" class="btn" data-ui="print_map">Print</button>
   ```
4. Update `#sidebar-toggle` with `aria-expanded="true" aria-controls="sidebar"`.
5. Update `#map-stage`: remove `role="img"` (use `role="region" tabindex="0"` so inline SVG `<title>` remains accessible and keyboard pan/zoom works).
6. Update `#toast`: add `role="status" aria-live="polite"`.

### Exact Changes in `web-demo/src/styles.css`
1. **Include bundled Noto Hebrew & Arabic in UI font stack** (`html, body`):
   ```css
   font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Hebrew", "Noto Sans Arabic", sans-serif;
   ```
2. **Add dark-theme chrome tokens** (applied when `#app` has `.theme-dark`):
   ```css
   .app.theme-dark {
     --bg: #0f1720;
     --surface: #18222e;
     --border: #314052;
     --text: #e6ebf1;
     --muted: #9aa8b8;
     --accent: #d47852;
     --accent-hover: #e08a66;
     --shadow: 0 2px 12px rgba(0, 0, 0, 0.4);
   }
   .app.theme-dark .control-group { border-top-color: #273444; }
   .app.theme-dark .control-group select,
   .app.theme-dark .btn { background: #1f2b3a; color: var(--text); border-color: var(--border); }
   .app.theme-dark .btn:hover { background: #29384a; }
   .app.theme-dark .btn.primary { background: var(--accent); border-color: var(--accent); color: #10171f; }
   .app.theme-dark .zoom-controls,
   .app.theme-dark .tool-btn { background: rgba(24, 34, 46, 0.92); color: var(--text); border-color: var(--border); }
   .app.theme-dark .tool-btn:hover { background: #29384a; }
   .app.theme-dark .preprod-banner { background: #2a2212; border-bottom-color: #855a16; color: #f6d58e; }
   .app.theme-dark .preprod-tag { background: #593e10; color: #fde68a; }
   .app.theme-dark .preprod-link { color: #fcd34d; }
   .app.theme-dark .badge { background: #273444; color: #c5d0dc; }
   .app.theme-dark .badge-preprod { background: #4a3512; color: #fcd34d; border-color: #9a6b1c; }
   ```
3. **Fix `100vh` → `100dvh`** on `.app` and `.viewer`.
4. **Fix collapsed sidebar accessibility** (`.app.sidebar-collapsed .sidebar`): add `visibility: hidden;` (paired with `sidebar.inert = true` in `main.ts`).
5. **Fix map SVG clipping at 100% zoom:**
   - Give `.map-stage` `padding: 52px 16px 16px;` (reserving clean top clearance for `.toolbar` so the floating toolbar NEVER covers the map title or north arrow!).
   - Replace `.map-canvas svg` sizing:
     ```css
     .map-canvas {
       display: flex;
       align-items: center;
       justify-content: center;
       max-width: 100%;
       max-height: 100%;
     }
     .map-canvas svg {
       display: block;
       max-width: 100%;
       max-height: calc(100dvh - 112px);
       width: auto;
       height: auto;
     }
     ```
6. **Fix cursor specificity:** Replace `.map-canvas [data-id] { cursor: pointer; }` with point-layer-only selectors:
   ```css
   .map-canvas g[id="layer-major_places"] [data-id],
   .map-canvas g[id="layer-minor_places"] [data-id],
   .map-canvas g[id="layer-capitals"] [data-id],
   .map-canvas g[id="layer-cities_of_refuge"] [data-id] {
     cursor: pointer;
   }
   ```
7. **Keep `.zoom-controls` `direction: ltr;`** so `−` stays on the left and `+` stays on the right in RTL languages.
8. **Add clear `:focus-visible` ring** across buttons, selects, checkboxes, links, and `#map-stage`:
   ```css
   :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
   ```
9. **Style mobile close button + backdrop & `@media print`:**
   - `.icon-close-btn` hidden on desktop (`display: none`), shown inside `@media (max-width: 760px)`.
   - `.sidebar-backdrop` fixed inset-0 `background: rgba(0, 0, 0, 0.35); z-index: 25;` on mobile when sidebar is open.
   - Add `@media print` rule hiding `.sidebar`, `.preprod-banner`, `.toolbar`, `.toast`, `.sidebar-backdrop`, setting `.app { display: block; height: auto; }`, `.map-stage { padding: 0; background: #fff !important; }`, `.map-canvas { transform: none !important; box-shadow: none; }`, `.map-canvas svg { max-width: 100%; max-height: 100vh; }`.

### WP-1 Done Check
```sh
npm run build:web
```
Must build cleanly with zero Vite/CSS errors.

---

## 2. WP-2: Fix Pointer Click-to-Inspect, Async State Races, Dark Mode Sync & Keyboard Navigation (`web-demo/src/main.ts`)

### Files to Edit
- `web-demo/src/main.ts`

### Exact Changes
1. **Fix async race condition on rapid map/theme/lang changes:**
   Add a monotonically increasing `let requestSeq = 0;` guard:
   - In `selectMap(id)`: fetch `const bundle = await getBundle(id)` **before** assigning `currentMapId = id`. If `seq !== requestSeq`, return early (discarding stale responses).
   - In `themeSelect` and `langSelect` change handlers: await `getTheme(nextTheme)` / `getI18n(nextLang)` **before** mutating `currentThemeId` / `currentLang`, guarded by `requestSeq`.
2. **Fix dark-mode chrome synchronization inside `render()`:**
   ```ts
   appEl.classList.toggle("theme-dark", currentThemeId === "app-dark");
   ```
3. **Fix mobile initial collapsed state, close button, backdrop & `inert`:**
   - On `init()`, if `window.matchMedia("(max-width: 760px)").matches`, call `setSidebarCollapsed(true)`.
   - Implement `setSidebarCollapsed(collapsed: boolean)` that toggles `.sidebar-collapsed`, sets `sidebarEl.inert = collapsed`, updates `sidebarToggle.setAttribute("aria-expanded", String(!collapsed))`, and toggles `sidebarBackdrop.hidden = collapsed || !isMobile()`.
   - Wire `#sidebar-close`, `#sidebar-backdrop`, and `Escape` key to `setSidebarCollapsed(true)`.
4. **Fix broken click-to-inspect toast (`pointerdown` + `pointerup`):**
   - Do **not** rely on `e.target` after `setPointerCapture`. In `endPointer`, resolve the clicked element via `document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-id]")` (after releasing capture or directly via `elementFromPoint`, which ignores pointer capture retargeting!).
   - Add English fallback when resolving `entry`: `const entry = tr.places[id] ?? en?.places[id];`.
   - Format toast with `<bdi>` isolation using DOM nodes (`toast.replaceChildren(...)`) instead of raw `${name} (${id})` so RTL names don't scramble parentheses.
5. **Fix `zoomBy()` to scale around viewport center:**
   ```ts
   const zoomBy = (factor: number) => {
     const nextScale = Math.min(10, Math.max(0.5, scale * factor));
     const ratio = nextScale / scale;
     panX *= ratio;
     panY *= ratio;
     scale = nextScale;
     applyTransform();
   };
   ```
6. **Add keyboard navigation on `#map-stage`:**
   - Arrow keys pan by `±48 px`, `+`/`=` zooms in (`1.25`), `-` zooms out (`1 / 1.25`), `0` resets view.

### WP-2 Done Check
```sh
npm run typecheck && npm run build:web
```
Must exit `0`.

---

## 3. WP-3: Localize UI Chrome & Fallbacks (`web-demo/src/main.ts`, `i18n/*.json`)

### Files to Edit
- `i18n/en.json`, `i18n/es.json`, `i18n/he.json`, `i18n/ar.json`
- `web-demo/src/main.ts`

### Exact Changes
1. Add missing UI localization keys to all 4 `i18n/*.json` files:
   - `en`: `"print_map": "Print"`, `"exporting": "Exporting…"`, `"aria_controls": "Map controls"`, `"aria_toggle_controls": "Toggle controls"`, `"aria_close_controls": "Close controls"`, `"aria_zoom_in": "Zoom in"`, `"aria_zoom_out": "Zoom out"`, `"aria_zoom_reset": "Reset view"`, `"aria_map_stage": "Interactive Bible map"`
   - `es`: `"print_map": "Imprimir"`, `"exporting": "Exportando…"`, `"aria_controls": "Controles del mapa"`, `"aria_toggle_controls": "Mostrar u ocultar controles"`, `"aria_close_controls": "Cerrar controles"`, `"aria_zoom_in": "Acercar"`, `"aria_zoom_out": "Alejar"`, `"aria_zoom_reset": "Restablecer vista"`, `"aria_map_stage": "Mapa bíblico interactivo"`
   - `he`: `"print_map": "הדפסה"`, `"exporting": "מייצא…"`, `"aria_controls": "בקרי המפה"`, `"aria_toggle_controls": "הצג או הסתר בקרים"`, `"aria_close_controls": "סגור בקרים"`, `"aria_zoom_in": "הגדלה"`, `"aria_zoom_out": "הקטנה"`, `"aria_zoom_reset": "איפוס תצוגה"`, `"aria_map_stage": "מפת מקרא אינטראקטיבית"`
   - `ar`: `"print_map": "طباعة"`, `"exporting": "جارٍ التصدير…"`, `"aria_controls": "عناصر تحكم الخريطة"`, `"aria_toggle_controls": "إظهار أو إخفاء عناصر التحكم"`, `"aria_close_controls": "إغلاق عناصر التحكم"`, `"aria_zoom_in": "تكبير"`, `"aria_zoom_out": "تصغير"`, `"aria_zoom_reset": "إعادة ضبط العرض"`, `"aria_map_stage": "خريطة كتابية تفاعلية"`
2. In `updateUiText()` (`web-demo/src/main.ts`):
   - Update `document.title = `${tr.maps[currentMapId]?.title ?? en?.maps[currentMapId]?.title ?? currentMapId} — ${uiLabel("app_title")}`;`
   - Update `mapSelect` options with English fallback: `tr.maps[opt.value]?.title ?? en?.maps[opt.value]?.title ?? opt.value`.
   - Localize `aria-label` attributes on `#sidebar`, `#sidebar-toggle`, `#sidebar-close`, `#zoom-in`, `#zoom-out`, `#zoom-reset`, and `#map-stage` from `uiLabel("aria_*")`.

### WP-3 Done Check
```sh
npm run validate && npm run typecheck && npm run build:web
```
Must exit `0`.

---

## 4. WP-4: Fix SVG/PNG Font Embedding, Safe XML Injection & Print Button (`web-demo/src/main.ts`)

### Files to Edit
- `web-demo/src/main.ts`

### Exact Changes
1. **Filter `@font-face` rules by relevant unicode-range subsets** inside `buildEmbeddedFontCss()`:
   - Skip rules whose `unicode-range` is exclusively Cyrillic (`U+0301`, `U+0400-045F`), Greek (`U+0370-03FF`), or Vietnamese (`U+0102-0103`, `U+1EA0-1EF9`) — keep only Latin (`U+0000-00FF`, `U+0100-02AF`), Hebrew (`U+0590-05FF`), and Arabic (`U+0600-06FF`, `U+FB50-FDFF`, `U+FE70-FEFF`) subsets needed for the active language! This cuts embedded font blob size by ~65% and speeds up PNG export dramatically.
2. **Fix string replacement & XML injection hazards:**
   - Replace `text = text.replace(rawUrl, dataUrl)` with `text = text.split(rawUrl).join(dataUrl)` (handles multiple occurrences and avoids `$` backreference corruption).
   - Wrap `<style><![CDATA[${fontCss}]]></style>` safely when injecting into the SVG using a function replacer: `rawSvg.replace(/(<svg[^>]*>)/, (m) => `${m}<style><![CDATA[${fontCss}]]></style>`)`.
3. **Add loading/disabled state on `#download-png` and `#download-svg`:**
   - Offer embedded-font SVG option or keep `#download-svg` clean & fast (note: standard lightweight SVG `< 200 KB` for vector editing is desirable—keep `#download-svg` lightweight without base64 fonts so downloaded SVGs stay compact, and document this clearly; disable `#download-png` with `uiLabel("exporting")` text during async font loading + canvas rasterization, restoring in `finally`).
4. **Wire `#print-map` button:**
   ```ts
   printMapBtn.addEventListener("click", () => window.print());
   ```

### WP-4 Done Check
```sh
npm run typecheck && npm run build:web
```
Must exit `0`.

---

## 5. WP-5: Automated Playwright Smoke & Visual Verification Gate

Start Vite preview (`npm run preview:web`) or test `web-demo/dist/` with a quick Playwright verification covering:
1. **Desktop `1280×800` (`app-light` `en` & `app-dark` `ar`):**
   - Full map SVG fits inside `#map-stage` with zero horizontal/vertical clipping and zero toolbar overlap over the title or north arrow.
   - Switching to `app-dark` switches sidebar, toolbar, and preprod banner to dark chrome.
   - Clicking a city marker (e.g., `jerusalem`) displays the `#toast` with the localized city name!
   - Rapidly switching maps (`ancient-near-east` → `pauls-journeys` → `nt-palestine`) produces zero console errors.
2. **Mobile `390×844` (`app-light` `en`):**
   - Sidebar starts collapsed so the map is immediately visible.
   - Clicking `#sidebar-toggle` opens the drawer + backdrop; clicking `#sidebar-close` or the backdrop closes it cleanly.
3. **Exports:** Clicking `#download-svg` and `#download-png` triggers valid non-empty downloads with zero console errors.

Commit cleanly once all checks pass.
