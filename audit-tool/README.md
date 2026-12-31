# Local Visual Audit Tool (`audit-tool/`)

A local-only Vite + TypeScript studio for visually auditing the compiled Bible maps and producing actionable reports for fixing agents or contributors. **It never modifies original map, data, theme, or i18n files.**

---

## Launch

Make sure bundles are compiled (`npm run build`), then run:

```sh
npm run audit
```

Open **http://localhost:5174/**. The dev server reads live from `dist/bundles/`, `maps/`, `themes/`, and `i18n/` and writes reports strictly under `docs/visual-audit/reports/` (gitignored).

---

## Controls & Shortcuts

| Mode / Action | Shortcut / Gesture |
| --- | --- |
| **Edit Labels** (default) | `V` or `Esc` — click/drag any place, region, or water label to move it; drag empty canvas to pan |
| **Rotate Selected Label** | Drag the blue knob above the selected label (`-90°` to `+90°`; hold `Shift` to snap in `5°` steps) or edit the angle in the inspector |
| **Red Circle / Ellipse** | `C` — drag to draw (`Shift` for a perfect circle; single click for a default circle) |
| **Freehand Red Markup** | `F` — drag to draw irregular shapes (e.g., coastlines, peninsulas, borders) |
| **Pan / Zoom** | Two-finger scroll (or scroll wheel) to pan, `Space` + drag, or middle-click drag; trackpad pinch or `Cmd/Ctrl` + scroll to zoom; `Cmd/Ctrl + +` / `−` / `0` (or **Fit**) |
| **Undo / Redo** | `Cmd/Ctrl + Z` / `Cmd/Ctrl + Shift + Z` |
| **Delete Selected Circle** | `Delete` or `Backspace` |

---

## Label Inspector & RTL / Multi-Language Safety

- **Exact `dx` / `dy` math:** Computes offsets matching `maps/<id>.map.json` (including the single-line region/water baseline offset in `scripts/build-bundles.ts`).
- **Auto physical anchor (RTL-safe):** Dragging a place label across its marker automatically flips its physical `anchor` (`left` / `center` / `right`) so Hebrew, Arabic, and Spanish strings grow away from the dot rather than over it. Toggle **Lock** (or click an anchor button) to override manually. Labels with `leader: true` stay on `left` or `right` so leader lines never cut through text.
- **Global vs. Per-Language Scope:** Edits default to **Global (`labelOverrides`)**, or switch to **Only `<lang>` (`labelOverridesByLang`)** when a tweak is only needed for one language.
- **4-Language Mini-Preview & Scanner:** Selecting a label renders a cropped `en` / `es` / `he` / `ar` preview with live collision badges. Click **Check All Languages** in the top bar to scan all moved labels on the current map using real browser DOM bounding boxes (`getBBox()` + `getCTM()`).

---

## Multi-Map Sessions & Report Output

- **One session can span multiple maps.** Draft changes auto-save continuously in browser `localStorage`.
- Clicking **Save Report** writes everything in the current session into **one folder** under `docs/visual-audit/reports/<folder>/` (folder name editable in the left sidebar):
  - `report.md` — summary table, session-wide notes, per-map sections with copy-ready `labelOverrides` / `labelOverridesByLang` JSON, before/after diff tables, multi-language collision warnings, and numbered red-circle notes enriched with view settings, SVG viewport coordinates, inverse-projected `(lat, lon)`, and enclosed/nearby feature IDs.
  - `<map-id>.<theme>.<lang>.png` — 2× annotated PNG screenshot for each unique view that has edits or circles (showing moved labels, faint blue ghost arrows from original positions, and numbered red circles/freehand strokes).
  - `session.json` — raw session state so you can reopen and resume the audit anytime via **Load**.
- **Separate reports per map:** Click **New** after saving (or change the **Save Folder** name) before auditing the next map.
