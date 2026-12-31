import "@fontsource/noto-sans/400.css";
import "@fontsource/noto-sans/600.css";
import "@fontsource/noto-sans/700.css";
import "@fontsource/noto-sans/400-italic.css";
import "@fontsource/noto-sans-hebrew/400.css";
import "@fontsource/noto-sans-hebrew/600.css";
import "@fontsource/noto-sans-hebrew/700.css";
import "@fontsource/noto-sans-arabic/400.css";
import "@fontsource/noto-sans-arabic/600.css";
import "@fontsource/noto-sans-arabic/700.css";
import "@fontsource/noto-serif/400.css";
import "@fontsource/noto-serif/600.css";
import "@fontsource/noto-serif/700.css";
import "@fontsource/noto-serif/400-italic.css";
import "@fontsource/noto-serif-hebrew/400.css";
import "@fontsource/noto-serif-hebrew/600.css";
import "@fontsource/noto-serif-hebrew/700.css";
import "@fontsource/noto-naskh-arabic/400.css";
import "@fontsource/noto-naskh-arabic/600.css";
import "@fontsource/noto-naskh-arabic/700.css";

import { renderSvg, type RenderOptions } from "../../scripts/lib/render.js";
import type { Anchor, Bundle, I18n, Theme } from "../../scripts/lib/schemas.js";
import {
  fetchBundle,
  fetchI18n,
  fetchManifest,
  fetchTheme,
  listSavedReports,
  loadReportSession,
  saveReport,
} from "./api.js";
import { AuditCanvas, type CanvasMode } from "./canvas.js";
import { scanRenderedSvgCollisions } from "./collision.js";
import { annotationBBox, clampRotation, dxDyToSvgXY, extractLabelMetas, isActuallyMultiLine, num1 } from "./geometry.js";
import { getEffectiveLabelEdit, patchBundleWithEdits } from "./patch-bundle.js";
import { compileFullReport } from "./report.js";
import { AuditStore, countMapFindings } from "./state.js";
import type { AnnotationTag, CollisionHit, LabelEdit, LabelScope, Manifest, ViewContext } from "./types.js";

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

// Topbar
const modeEditBtn = el<HTMLButtonElement>("mode-edit");
const modeCircleBtn = el<HTMLButtonElement>("mode-circle");
const modeFreehandBtn = el<HTMLButtonElement>("mode-freehand");
const undoBtn = el<HTMLButtonElement>("undo-btn");
const redoBtn = el<HTMLButtonElement>("redo-btn");
const ghostsToggle = el<HTMLInputElement>("ghosts-toggle");
const zoomOutBtn = el<HTMLButtonElement>("zoom-out");
const zoomInBtn = el<HTMLButtonElement>("zoom-in");
const zoomFitBtn = el<HTMLButtonElement>("zoom-fit");
const zoomLevelEl = el<HTMLSpanElement>("zoom-level");
const checkLangsBtn = el<HTMLButtonElement>("check-langs-btn");
const openLoadBtn = el<HTMLButtonElement>("open-load-btn");
const newSessionBtn = el<HTMLButtonElement>("new-session-btn");
const saveReportBtn = el<HTMLButtonElement>("save-report-btn");
const findingCountEl = el<HTMLSpanElement>("finding-count");

// Left sidebar
const mapSelect = el<HTMLSelectElement>("map-select");
const themeSelect = el<HTMLSelectElement>("theme-select");
const langSelect = el<HTMLSelectElement>("lang-select");
const mapBadgesEl = el<HTMLDivElement>("map-badges");
const uncertainToggle = el<HTMLInputElement>("uncertain-toggle");
const strictToggle = el<HTMLInputElement>("strict-toggle");
const variantListEl = el<HTMLDivElement>("variant-list");
const layerListEl = el<HTMLDivElement>("layer-list");
const mapNoteIdEl = el<HTMLSpanElement>("map-note-id");
const mapNoteInput = el<HTMLTextAreaElement>("map-note");
const sessionNoteInput = el<HTMLTextAreaElement>("session-note");
const reportFolderInput = el<HTMLInputElement>("report-folder");

// Center stage
const stageEl = el<HTMLDivElement>("map-stage");
const canvasEl = el<HTMLDivElement>("map-canvas");
const hintBarEl = el<HTMLDivElement>("hint-bar");
const toastEl = el<HTMLDivElement>("toast");

// Right sidebar — Label inspector
const labelRevertBtn = el<HTMLButtonElement>("label-revert-btn");
const labelEmptyEl = el<HTMLDivElement>("label-empty");
const labelFormEl = el<HTMLDivElement>("label-form");
const lblNameEl = el<HTMLElement>("lbl-name");
const lblIdEl = el<HTMLElement>("lbl-id");
const lblKindPill = el<HTMLSpanElement>("lbl-kind-pill");
const scopeGlobalBtn = el<HTMLButtonElement>("scope-global");
const scopeLangBtn = el<HTMLButtonElement>("scope-lang");
const scopeLangCodeEl = el<HTMLSpanElement>("scope-lang-code");
const lblDxInput = el<HTMLInputElement>("lbl-dx");
const lblDyInput = el<HTMLInputElement>("lbl-dy");
const lblAnchorLock = el<HTMLInputElement>("lbl-anchor-lock");
const anchorGroupEl = el<HTMLDivElement>("anchor-group");
const lblRotResetBtn = el<HTMLButtonElement>("lbl-rot-reset");
const lblRotRange = el<HTMLInputElement>("lbl-rot-range");
const lblRotInput = el<HTMLInputElement>("lbl-rot");
const lblTwoLine = el<HTMLInputElement>("lbl-twoline");
const lblLeaderWrap = el<HTMLLabelElement>("lbl-leader-wrap");
const lblLeader = el<HTMLInputElement>("lbl-leader");
const lblNoteInput = el<HTMLTextAreaElement>("lbl-note");
const langPreviewGrid = el<HTMLDivElement>("lang-preview-grid");

// Right sidebar — Collision check
const collisionSection = el<HTMLElement>("collision-section");
const collisionCloseBtn = el<HTMLButtonElement>("collision-close-btn");
const collisionSummary = el<HTMLDivElement>("collision-summary");
const collisionList = el<HTMLUListElement>("collision-list");

// Right sidebar — Annotations & Edited labels
const annCountEl = el<HTMLSpanElement>("ann-count");
const annEmptyEl = el<HTMLDivElement>("ann-empty");
const annListEl = el<HTMLDivElement>("ann-list");
const editedCountEl = el<HTMLSpanElement>("edited-count");
const editedEmptyEl = el<HTMLDivElement>("edited-empty");
const editedListEl = el<HTMLUListElement>("edited-list");

// Load modal
const loadModal = el<HTMLDivElement>("load-modal");
const loadModalClose = el<HTMLButtonElement>("load-modal-close");
const loadReportList = el<HTMLDivElement>("load-report-list");

const store = new AuditStore();

let manifest: Manifest;
let currentMapId = "";
let currentThemeId = "app-light";
let currentLang = "en";
let visibleLayers = new Set<string>();
let variants: Record<string, string> = {};
let showUncertain = true;
let strictCertainty = false;

let currentBundle: Bundle | null = null;
let currentTheme: Theme | null = null;
let currentI18n: I18n | null = null;
let enI18n: I18n | null = null;
const allI18n = new Map<string, I18n>();

let selectedLabelId: string | null = null;
let selectedAnnId: string | null = null;
let inspectorScope: LabelScope = "global";
let toastTimer: number | undefined;
let switchSeq = 0;

function showToast(msg: string, ms = 3200): void {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, ms);
}

function getViewContext(): ViewContext {
  return {
    theme: currentThemeId,
    lang: currentLang,
    visibleLayers: [...visibleLayers],
    variants: { ...variants },
    showUncertain,
    strictCertainty,
  };
}

function getRenderOptions(): RenderOptions {
  return {
    visibleLayers,
    variants,
    showUncertain,
    strictCertainty,
  };
}

const canvas = new AuditCanvas(stageEl, canvasEl, {
  onSelectLabel(labelId) {
    selectedLabelId = labelId;
    if (labelId) {
      selectedAnnId = null;
      const md = store.getMapData(currentMapId);
      inspectorScope = md?.langEdits[currentLang]?.[labelId] ? currentLang : "global";
    }
    refreshRightPanels();
  },
  onSelectAnnotation(annId) {
    selectedAnnId = annId;
    if (annId) selectedLabelId = null;
    refreshRightPanels();
  },
  onCommitLabelEdit(labelId, edit) {
    const scope = labelId === selectedLabelId ? inspectorScope : "global";
    store.setLabelEdit(currentMapId, labelId, scope, edit, getViewContext());
  },
  onCreateAnnotation(ann) {
    const created = store.addAnnotation(currentMapId, ann);
    selectedLabelId = null;
    selectedAnnId = created.id;
    canvas.setSelection(null, created.id);
    refreshRightPanels();
    // Focus the new annotation's note input so user can type immediately
    window.requestAnimationFrame(() => {
      const ta = annListEl.querySelector<HTMLTextAreaElement>(
        `textarea[data-ann-note="${CSS.escape(created.id)}"]`,
      );
      ta?.focus();
    });
  },
  onUpdateAnnotation(annId, updater) {
    store.updateAnnotation(currentMapId, annId, updater, true);
  },
  onZoomChange(s) {
    zoomLevelEl.textContent = `${Math.round(s * 100)}%`;
  },
  getViewContext,
});

function setCanvasMode(mode: CanvasMode): void {
  canvas.setMode(mode);
  modeEditBtn.classList.toggle("active", mode === "edit");
  modeCircleBtn.classList.toggle("active", mode === "circle");
  modeFreehandBtn.classList.toggle("active", mode === "freehand");
  if (mode === "edit") {
    hintBarEl.textContent =
      "Edit mode: Drag any label to move · Drag blue knob to rotate (Shift = 5°) · Scroll or drag empty space to pan · Pinch or ⌘/Ctrl+scroll to zoom";
  } else if (mode === "circle") {
    hintBarEl.textContent =
      "Circle mode: Drag to draw red ellipse (Shift = circle, click = default) · Scroll or Space+drag to pan · Pinch or ⌘/Ctrl+scroll to zoom · Esc for Edit";
  } else {
    hintBarEl.textContent =
      "Freehand mode: Drag to draw red markup · Scroll or Space+drag to pan · Pinch or ⌘/Ctrl+scroll to zoom · Esc for Edit";
  }
}

function renderMapCanvas(): void {
  if (!currentBundle || !currentI18n || !currentTheme) return;
  const mapData = store.getMapData(currentMapId);
  canvas.setSelection(selectedLabelId, selectedAnnId);
  canvas.render(currentBundle, currentI18n, enI18n ?? undefined, currentTheme, mapData, getRenderOptions());
}

function refreshHeaderAndLeft(): void {
  undoBtn.disabled = !store.canUndo();
  redoBtn.disabled = !store.canRedo();
  findingCountEl.textContent = String(store.totalFindings());

  const session = store.getSession();
  if (sessionNoteInput.value !== session.sessionNote) sessionNoteInput.value = session.sessionNote;
  if (reportFolderInput.value !== session.reportFolder) reportFolderInput.value = session.reportFolder;

  const mapData = store.getMapData(currentMapId);
  mapNoteIdEl.textContent = currentMapId;
  const nextMapNote = mapData?.generalNote ?? "";
  if (mapNoteInput.value !== nextMapNote) mapNoteInput.value = nextMapNote;

  // Update map dropdown labels with live finding counts
  for (const opt of Array.from(mapSelect.options)) {
    const id = opt.value;
    const c = countMapFindings(session.maps[id]);
    opt.textContent = c.total > 0 ? `${id} (${c.total})` : id;
  }

  const c = countMapFindings(mapData);
  mapBadgesEl.replaceChildren();
  if (c.globalLabels > 0) {
    const sp = document.createElement("span");
    sp.className = "pill blue";
    sp.textContent = `${c.globalLabels} global label${c.globalLabels === 1 ? "" : "s"}`;
    mapBadgesEl.appendChild(sp);
  }
  if (c.langLabels > 0) {
    const sp = document.createElement("span");
    sp.className = "pill warn";
    sp.textContent = `${c.langLabels} lang-specific`;
    mapBadgesEl.appendChild(sp);
  }
  if (c.annotations > 0) {
    const sp = document.createElement("span");
    sp.className = "pill red";
    sp.textContent = `${c.annotations} circle${c.annotations === 1 ? "" : "s"}`;
    mapBadgesEl.appendChild(sp);
  }
}

function refreshLabelInspector(): void {
  if (!selectedLabelId || !currentBundle || !currentI18n) {
    labelEmptyEl.hidden = false;
    labelFormEl.hidden = true;
    labelRevertBtn.hidden = true;
    return;
  }
  const metas = extractLabelMetas(currentBundle, currentI18n, enI18n ?? undefined, {
    variants,
    strictCertainty,
  });
  const meta = metas.get(selectedLabelId);
  if (!meta) {
    labelEmptyEl.hidden = false;
    labelFormEl.hidden = true;
    labelRevertBtn.hidden = true;
    return;
  }

  const mapData = store.getMapData(currentMapId);
  const { edit, source } = getEffectiveLabelEdit(meta, mapData, currentLang);
  if (source === "lang") inspectorScope = currentLang;
  else if (source === "global") inspectorScope = "global";

  labelEmptyEl.hidden = true;
  labelFormEl.hidden = false;
  labelRevertBtn.hidden = source === "original";

  lblNameEl.textContent = meta.displayName;
  lblIdEl.textContent = meta.id;
  lblKindPill.textContent = meta.style;

  scopeLangCodeEl.textContent = currentLang;
  scopeGlobalBtn.classList.toggle("active", inspectorScope === "global");
  scopeLangBtn.classList.toggle("active", inspectorScope !== "global");

  lblDxInput.value = String(num1(edit.dx));
  lblDyInput.value = String(num1(edit.dy));
  lblAnchorLock.checked = Boolean(edit.anchorLocked);
  for (const btn of Array.from(anchorGroupEl.querySelectorAll<HTMLButtonElement>("button[data-anchor]"))) {
    btn.classList.toggle("active", btn.dataset.anchor === edit.anchor);
  }

  const rot = edit.rotation ?? 0;
  lblRotRange.value = String(rot);
  lblRotInput.value = String(rot);
  lblTwoLine.checked = Boolean(edit.twoLine);
  lblLeaderWrap.hidden = meta.kind !== "point";
  lblLeader.checked = Boolean(edit.leader);
  if (lblNoteInput.value !== (edit.note ?? "")) lblNoteInput.value = edit.note ?? "";

  renderFourLangPreview(meta.id);
}

function renderFourLangPreview(labelId: string): void {
  if (!currentBundle || !currentTheme || !enI18n) return;
  const mapData = store.getMapData(currentMapId);
  const opts = getRenderOptions();
  langPreviewGrid.replaceChildren();

  for (const langInfo of manifest.languages) {
    const tr = allI18n.get(langInfo.code);
    if (!tr) continue;
    const metas = extractLabelMetas(currentBundle, tr, enI18n, {
      variants,
      strictCertainty,
    });
    const meta = metas.get(labelId);
    if (!meta) continue;
    const { edit } = getEffectiveLabelEdit(meta, mapData, langInfo.code);
    const multi = isActuallyMultiLine(meta.displayName, edit.twoLine);
    const pos = dxDyToSvgXY(meta, edit.dx, edit.dy, multi);

    const patched = patchBundleWithEdits(currentBundle, mapData, tr, enI18n, {
      variants,
      strictCertainty,
    });
    const rawSvg = renderSvg(patched, tr, currentTheme, { ...opts, furniture: false }, enI18n);
    // Zoom viewBox tightly around the label + its anchor point
    const cx = (pos.x + meta.baseX) / 2;
    const cy = (pos.y + meta.baseY) / 2;
    const vw = 210;
    const vh = 105;
    const vx = num1(cx - vw / 2);
    const vy = num1(cy - vh / 2);
    const croppedSvg = rawSvg.replace(
      /viewBox="[^"]+"/,
      `viewBox="${vx} ${vy} ${vw} ${vh}"`,
    );

    const hits = scanRenderedSvgCollisions(
      currentBundle,
      mapData,
      tr,
      enI18n,
      currentTheme,
      opts,
      new Set([labelId]),
    );

    const card = document.createElement("button");
    card.type = "button";
    card.className = `lang-card${langInfo.code === currentLang ? " active-lang" : ""}`;
    card.title = hits.length
      ? hits.map((h) => h.detail).join("\n")
      : `Switch canvas to ${langInfo.name} (${langInfo.code})`;
    card.addEventListener("click", () => {
      if (currentLang !== langInfo.code) {
        langSelect.value = langInfo.code;
        void switchLanguage(langInfo.code);
      }
    });

    const head = document.createElement("div");
    head.className = "lang-card-head";
    const codeSpan = document.createElement("span");
    codeSpan.textContent = `${langInfo.code.toUpperCase()} · ${langInfo.dir.toUpperCase()}`;
    const badge = document.createElement("span");
    badge.className = `pill ${hits.length > 0 ? "red" : "ok"}`;
    badge.textContent = hits.length > 0 ? `${hits.length} hit${hits.length === 1 ? "" : "s"}` : "OK";
    head.append(codeSpan, badge);

    const body = document.createElement("div");
    body.className = "lang-card-svg";
    body.innerHTML = croppedSvg;

    card.append(head, body);
    langPreviewGrid.appendChild(card);
  }
}

function refreshAnnotationsList(): void {
  const mapData = store.getMapData(currentMapId);
  const anns = mapData?.annotations ?? [];
  annCountEl.textContent = String(anns.length);
  annEmptyEl.hidden = anns.length > 0;
  annListEl.replaceChildren();

  for (const ann of anns) {
    const card = document.createElement("div");
    card.className = `ann-card${ann.id === selectedAnnId ? " selected" : ""}`;

    const head = document.createElement("div");
    head.className = "ann-card-head";

    const left = document.createElement("div");
    left.style.display = "flex";
    left.style.alignItems = "center";
    left.style.gap = "6px";
    left.style.cursor = "pointer";
    left.addEventListener("click", () => {
      selectedLabelId = null;
      selectedAnnId = ann.id;
      const box = annotationBBox(ann);
      canvas.setSelection(null, ann.id);
      canvas.centerOnPoint(box.cx, box.cy, 1.3);
      refreshRightPanels();
    });

    const numEl = document.createElement("span");
    numEl.className = "ann-num";
    numEl.textContent = String(ann.number);

    const metaSpan = document.createElement("span");
    metaSpan.className = "ann-meta";
    metaSpan.textContent = `${ann.kind === "ellipse" ? "Circle" : "Freehand"} · ${ann.view.theme} · ${ann.view.lang}`;
    left.append(numEl, metaSpan);

    const right = document.createElement("div");
    right.style.display = "flex";
    right.style.alignItems = "center";
    right.style.gap = "4px";

    const tagSelect = document.createElement("select");
    tagSelect.style.width = "auto";
    tagSelect.style.padding = "2px 5px";
    tagSelect.style.fontSize = "11px";
    for (const [val, label] of [
      ["issue", "Issue"],
      ["question", "Question"],
      ["historical", "Historical"],
    ] as [AnnotationTag, string][]) {
      const o = document.createElement("option");
      o.value = val;
      o.textContent = label;
      o.selected = ann.tag === val;
      tagSelect.appendChild(o);
    }
    tagSelect.addEventListener("change", () => {
      store.updateAnnotation(
        currentMapId,
        ann.id,
        (prev) => ({ ...prev, tag: tagSelect.value as AnnotationTag }),
        true,
      );
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "mini-btn danger-ghost";
    delBtn.textContent = "✕";
    delBtn.title = "Delete annotation";
    delBtn.addEventListener("click", () => {
      if (selectedAnnId === ann.id) selectedAnnId = null;
      store.deleteAnnotation(currentMapId, ann.id);
    });

    right.append(tagSelect, delBtn);
    head.append(left, right);

    const ta = document.createElement("textarea");
    ta.rows = 2;
    ta.placeholder = "Describe the map problem or ask a question...";
    ta.value = ann.note;
    ta.dataset.annNote = ann.id;
    ta.addEventListener("focus", () => {
      if (selectedAnnId !== ann.id) {
        selectedLabelId = null;
        selectedAnnId = ann.id;
        canvas.setSelection(null, ann.id);
      }
    });
    ta.addEventListener("input", () => {
      store.updateAnnotation(currentMapId, ann.id, (prev) => ({ ...prev, note: ta.value }), false);
    });

    card.append(head, ta);
    annListEl.appendChild(card);
  }
}

function refreshEditedLabelsList(): void {
  const mapData = store.getMapData(currentMapId);
  const items: { id: string; scope: LabelScope; edit: LabelEdit }[] = [];
  if (mapData) {
    for (const [id, edit] of Object.entries(mapData.globalEdits)) {
      items.push({ id, scope: "global", edit });
    }
    for (const [lang, rec] of Object.entries(mapData.langEdits)) {
      for (const [id, edit] of Object.entries(rec)) {
        items.push({ id, scope: lang, edit });
      }
    }
  }
  items.sort((a, b) => a.id.localeCompare(b.id) || a.scope.localeCompare(b.scope));

  editedCountEl.textContent = String(items.length);
  editedEmptyEl.hidden = items.length > 0;
  editedListEl.replaceChildren();

  for (const item of items) {
    const li = document.createElement("li");
    li.className = `item-row${item.id === selectedLabelId ? " selected" : ""}`;

    const main = document.createElement("div");
    main.className = "item-row-main";
    const title = document.createElement("div");
    title.style.display = "flex";
    title.style.alignItems = "center";
    title.style.gap = "5px";
    const code = document.createElement("strong");
    code.textContent = item.id;
    const scopePill = document.createElement("span");
    scopePill.className = `pill ${item.scope === "global" ? "blue" : "warn"}`;
    scopePill.textContent = item.scope === "global" ? "global" : item.scope;
    title.append(code, scopePill);

    const sub = document.createElement("div");
    sub.className = "item-row-sub";
    const parts = [`${item.edit.anchor}`, `dx:${item.edit.dx}`, `dy:${item.edit.dy}`];
    if (item.edit.rotation) parts.push(`${item.edit.rotation}°`);
    if (item.edit.twoLine) parts.push("2L");
    if (item.edit.leader) parts.push("leader");
    if (item.edit.note?.trim()) parts.push(`"${item.edit.note.trim()}"`);
    sub.textContent = parts.join(" · ");
    main.append(title, sub);

    main.addEventListener("click", () => {
      void jumpToLabel(item.id, item.scope === "global" ? currentLang : item.scope);
    });

    const revBtn = document.createElement("button");
    revBtn.type = "button";
    revBtn.className = "mini-btn danger-ghost";
    revBtn.textContent = "↺";
    revBtn.title = "Revert this edit";
    revBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      store.revertLabelEdit(currentMapId, item.id, item.scope);
    });

    li.append(main, revBtn);
    editedListEl.appendChild(li);
  }
}

function refreshRightPanels(): void {
  refreshLabelInspector();
  refreshAnnotationsList();
  refreshEditedLabelsList();
}

function refreshAll(): void {
  refreshHeaderAndLeft();
  renderMapCanvas();
  refreshRightPanels();
}

async function jumpToLabel(labelId: string, targetLang?: string): Promise<void> {
  if (targetLang && targetLang !== currentLang) {
    langSelect.value = targetLang;
    await switchLanguage(targetLang);
  }
  selectedLabelId = labelId;
  selectedAnnId = null;
  const mapData = store.getMapData(currentMapId);
  inspectorScope = mapData?.langEdits[currentLang]?.[labelId] ? currentLang : "global";
  canvas.setSelection(labelId, null);
  if (currentBundle && currentI18n) {
    const metas = extractLabelMetas(currentBundle, currentI18n, enI18n ?? undefined, {
      variants,
      strictCertainty,
    });
    const meta = metas.get(labelId);
    if (meta) {
      const { edit } = getEffectiveLabelEdit(meta, mapData, currentLang);
      const pos = dxDyToSvgXY(meta, edit.dx, edit.dy, isActuallyMultiLine(meta.displayName, edit.twoLine));
      canvas.centerOnPoint(pos.x, pos.y, 1.5);
    }
  }
  refreshRightPanels();
}

function commitInspectorPatch(mutator: (prev: LabelEdit) => LabelEdit): void {
  if (!selectedLabelId || !currentBundle || !currentI18n) return;
  const metas = extractLabelMetas(currentBundle, currentI18n, enI18n ?? undefined, {
    variants,
    strictCertainty,
  });
  const meta = metas.get(selectedLabelId);
  if (!meta) return;
  const mapData = store.getMapData(currentMapId);
  const { edit } = getEffectiveLabelEdit(meta, mapData, currentLang);
  const next = mutator(edit);
  store.setLabelEdit(currentMapId, selectedLabelId, inspectorScope, next, getViewContext());
}

function rebuildLayerControls(bundle: Bundle): void {
  layerListEl.replaceChildren();
  for (const layer of bundle.layers) {
    if (layer.kind === "polygon" && layer.future) continue;
    const row = document.createElement("label");
    row.className = "checkbox-row";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = visibleLayers.has(layer.id);
    cb.addEventListener("change", () => {
      if (cb.checked) visibleLayers.add(layer.id);
      else visibleLayers.delete(layer.id);
      store.setLastView(currentMapId, getViewContext());
      renderMapCanvas();
    });
    const span = document.createElement("span");
    span.textContent = layer.id;
    row.append(cb, span);
    layerListEl.appendChild(row);
  }
}

function rebuildVariantControls(bundle: Bundle): void {
  variantListEl.replaceChildren();
  for (const [group, info] of Object.entries(bundle.variants)) {
    const wrap = document.createElement("div");
    const lbl = document.createElement("label");
    lbl.className = "field-label";
    lbl.textContent = `Variant: ${group}`;
    const sel = document.createElement("select");
    for (const optVal of [...info.options, "all"]) {
      const o = document.createElement("option");
      o.value = optVal;
      o.textContent = optVal;
      o.selected = variants[group] === optVal;
      sel.appendChild(o);
    }
    sel.addEventListener("change", () => {
      variants[group] = sel.value;
      store.setLastView(currentMapId, getViewContext());
      renderMapCanvas();
      refreshLabelInspector();
    });
    wrap.append(lbl, sel);
    variantListEl.appendChild(wrap);
  }
}

async function selectMap(id: string): Promise<void> {
  const seq = ++switchSeq;
  const bundle = await fetchBundle(id);
  if (seq !== switchSeq) return;
  currentMapId = id;
  currentBundle = bundle;
  selectedLabelId = null;
  selectedAnnId = null;
  collisionSection.hidden = true;

  const savedView = store.getMapData(id)?.lastView;
  visibleLayers = new Set(
    savedView?.visibleLayers ?? bundle.layers.filter((l) => l.defaultVisible).map((l) => l.id),
  );
  variants = savedView?.variants
    ? { ...savedView.variants }
    : Object.fromEntries(Object.entries(bundle.variants).map(([k, v]) => [k, v.default]));
  showUncertain = savedView?.showUncertain ?? true;
  strictCertainty = savedView?.strictCertainty ?? false;
  uncertainToggle.checked = showUncertain;
  strictToggle.checked = strictCertainty;

  rebuildLayerControls(bundle);
  rebuildVariantControls(bundle);
  refreshAll();
  canvas.fitToStage();
}

async function switchTheme(themeId: string): Promise<void> {
  const seq = ++switchSeq;
  const theme = await fetchTheme(themeId);
  if (seq !== switchSeq) return;
  currentThemeId = themeId;
  currentTheme = theme;
  store.setLastView(currentMapId, getViewContext());
  renderMapCanvas();
  refreshLabelInspector();
}

async function switchLanguage(lang: string): Promise<void> {
  const seq = ++switchSeq;
  const tr = await fetchI18n(lang);
  if (seq !== switchSeq) return;
  allI18n.set(lang, tr);
  currentLang = lang;
  currentI18n = tr;
  store.setLastView(currentMapId, getViewContext());
  if (selectedLabelId) {
    const md = store.getMapData(currentMapId);
    inspectorScope = md?.langEdits[currentLang]?.[selectedLabelId] ? currentLang : "global";
  }
  renderMapCanvas();
  refreshRightPanels();
}

async function runAllLanguageCheck(): Promise<void> {
  if (!currentBundle || !currentTheme || !enI18n) return;
  const mapData = store.getMapData(currentMapId);
  const editedIds = new Set<string>([
    ...Object.keys(mapData?.globalEdits ?? {}),
    ...Object.values(mapData?.langEdits ?? {}).flatMap((r) => Object.keys(r)),
  ]);
  const targetIds =
    editedIds.size > 0
      ? editedIds
      : selectedLabelId
        ? new Set([selectedLabelId])
        : new Set(extractLabelMetas(currentBundle, currentI18n!, enI18n).keys());

  checkLangsBtn.disabled = true;
  checkLangsBtn.textContent = "Checking...";
  try {
    await document.fonts.ready;
    const hits: CollisionHit[] = [];
    const opts = getRenderOptions();
    for (const langInfo of manifest.languages) {
      const tr = allI18n.get(langInfo.code) ?? (await fetchI18n(langInfo.code));
      allI18n.set(langInfo.code, tr);
      hits.push(
        ...scanRenderedSvgCollisions(currentBundle, mapData, tr, enI18n, currentTheme, opts, targetIds),
      );
    }

    collisionSection.hidden = false;
    const scopeLabel =
      editedIds.size > 0
        ? `${editedIds.size} edited label${editedIds.size === 1 ? "" : "s"}`
        : selectedLabelId
          ? `selected label "${selectedLabelId}"`
          : `all ${targetIds.size} labels`;
    collisionSummary.textContent =
      hits.length === 0
        ? `0 collisions across en/es/he/ar for ${scopeLabel}.`
        : `${hits.length} collision warning${hits.length === 1 ? "" : "s"} across en/es/he/ar for ${scopeLabel}:`;

    collisionList.replaceChildren();
    for (const h of hits) {
      const li = document.createElement("li");
      li.className = "item-row";
      const main = document.createElement("div");
      main.className = "item-row-main";
      const rowHead = document.createElement("div");
      rowHead.style.display = "flex";
      rowHead.style.gap = "5px";
      rowHead.style.alignItems = "center";
      const lp = document.createElement("span");
      lp.className = "pill red";
      lp.textContent = h.lang.toUpperCase();
      const idStrong = document.createElement("strong");
      idStrong.textContent = h.labelId;
      rowHead.append(lp, idStrong);
      const sub = document.createElement("div");
      sub.className = "item-row-sub";
      sub.textContent = h.detail;
      main.append(rowHead, sub);
      li.appendChild(main);
      li.addEventListener("click", () => {
        void jumpToLabel(h.labelId, h.lang);
      });
      collisionList.appendChild(li);
    }
    showToast(hits.length === 0 ? "All 4 languages clean!" : `Found ${hits.length} cross-language overlap(s)`);
  } finally {
    checkLangsBtn.disabled = false;
    checkLangsBtn.textContent = "Check All Languages";
  }
}

async function handleSaveReport(): Promise<void> {
  const folderName = reportFolderInput.value.trim();
  if (!/^[a-zA-Z0-9._-]+$/.test(folderName)) {
    showToast("Folder name may only use letters, digits, ., _, and -");
    reportFolderInput.focus();
    return;
  }
  store.setReportFolder(folderName);
  const session = store.getSession();
  if (store.totalFindings() === 0) {
    showToast("Nothing to save yet — adjust a label, draw a circle, or add a note first.");
    return;
  }

  saveReportBtn.disabled = true;
  const origLabel = saveReportBtn.innerHTML;
  try {
    await document.fonts.ready;
    const compiled = await compileFullReport(
      session,
      manifest.languages.map((l) => l.code),
      currentMapId,
      getViewContext(),
      (msg) => {
        saveReportBtn.textContent = msg;
      },
    );
    saveReportBtn.textContent = "Writing files...";
    const res = await saveReport({
      folderName,
      reportMd: compiled.reportMd,
      sessionJson: session,
      images: compiled.images,
    });
    showToast(`Saved ${res.files.length} file(s) to ${res.dir}/`, 5000);
  } catch (err) {
    showToast(`Save failed: ${err instanceof Error ? err.message : String(err)}`, 5000);
  } finally {
    saveReportBtn.disabled = false;
    saveReportBtn.innerHTML = origLabel;
    findingCountEl.textContent = String(store.totalFindings());
  }
}

async function openLoadModal(): Promise<void> {
  loadModal.hidden = false;
  loadReportList.innerHTML = `<div class="muted">Loading saved reports...</div>`;
  try {
    const reports = await listSavedReports();
    const loadable = reports.filter((r) => r.hasSession);
    if (loadable.length === 0) {
      loadReportList.innerHTML = `<div class="muted">No saved sessions found in docs/visual-audit/reports/ yet.</div>`;
      return;
    }
    loadReportList.replaceChildren();
    for (const r of loadable) {
      const row = document.createElement("div");
      row.className = "item-row";
      const main = document.createElement("div");
      main.className = "item-row-main";
      const name = document.createElement("strong");
      name.textContent = r.folder;
      const sub = document.createElement("div");
      sub.className = "item-row-sub";
      sub.textContent = `Updated ${new Date(r.updatedAt).toLocaleString()}`;
      main.append(name, sub);

      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "mini-btn";
      loadBtn.textContent = "Open";
      loadBtn.addEventListener("click", async () => {
        try {
          const loaded = await loadReportSession(r.folder);
          store.loadSession(loaded);
          loadModal.hidden = true;
          const firstAudited = Object.values(loaded.maps).find((m) => countMapFindings(m).total > 0)?.mapId;
          if (firstAudited && manifest.maps.includes(firstAudited)) {
            mapSelect.value = firstAudited;
            await selectMap(firstAudited);
          } else {
            refreshAll();
          }
          showToast(`Loaded session "${r.folder}"`);
        } catch (err) {
          showToast(`Load failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      });

      row.append(main, loadBtn);
      loadReportList.appendChild(row);
    }
  } catch (err) {
    loadReportList.innerHTML = `<div class="muted">Error: ${String(err)}</div>`;
  }
}

function wireControls(): void {
  modeEditBtn.addEventListener("click", () => setCanvasMode("edit"));
  modeCircleBtn.addEventListener("click", () => setCanvasMode("circle"));
  modeFreehandBtn.addEventListener("click", () => setCanvasMode("freehand"));

  undoBtn.addEventListener("click", () => store.undo());
  redoBtn.addEventListener("click", () => store.redo());
  ghostsToggle.addEventListener("change", () => canvas.setShowGhosts(ghostsToggle.checked));

  zoomOutBtn.addEventListener("click", () => canvas.zoomBy(1 / 1.25));
  zoomInBtn.addEventListener("click", () => canvas.zoomBy(1.25));
  zoomFitBtn.addEventListener("click", () => canvas.fitToStage());

  checkLangsBtn.addEventListener("click", () => void runAllLanguageCheck());
  collisionCloseBtn.addEventListener("click", () => {
    collisionSection.hidden = true;
  });

  saveReportBtn.addEventListener("click", () => void handleSaveReport());
  openLoadBtn.addEventListener("click", () => void openLoadModal());
  loadModalClose.addEventListener("click", () => {
    loadModal.hidden = true;
  });
  loadModal.addEventListener("click", (e) => {
    if (e.target === loadModal) loadModal.hidden = true;
  });

  newSessionBtn.addEventListener("click", () => {
    if (store.totalFindings() > 0 && !window.confirm("Clear all unsaved edits and start a fresh audit session?")) {
      return;
    }
    selectedLabelId = null;
    selectedAnnId = null;
    store.resetSession();
    showToast("Started a fresh audit session");
  });

  mapSelect.addEventListener("change", () => void selectMap(mapSelect.value));
  themeSelect.addEventListener("change", () => void switchTheme(themeSelect.value));
  langSelect.addEventListener("change", () => void switchLanguage(langSelect.value));

  uncertainToggle.addEventListener("change", () => {
    showUncertain = uncertainToggle.checked;
    store.setLastView(currentMapId, getViewContext());
    renderMapCanvas();
  });
  strictToggle.addEventListener("change", () => {
    strictCertainty = strictToggle.checked;
    store.setLastView(currentMapId, getViewContext());
    renderMapCanvas();
    refreshLabelInspector();
  });

  mapNoteInput.addEventListener("input", () => store.setMapGeneralNote(currentMapId, mapNoteInput.value));
  sessionNoteInput.addEventListener("input", () => store.setSessionNote(sessionNoteInput.value));
  reportFolderInput.addEventListener("input", () => store.setReportFolder(reportFolderInput.value));

  // Label inspector controls
  labelRevertBtn.addEventListener("click", () => {
    if (!selectedLabelId) return;
    store.revertLabelEdit(currentMapId, selectedLabelId, inspectorScope);
    showToast(`Reverted ${selectedLabelId} (${inspectorScope})`);
  });

  scopeGlobalBtn.addEventListener("click", () => {
    if (!selectedLabelId || inspectorScope === "global" || !currentBundle || !currentI18n) return;
    const prevScope = inspectorScope;
    inspectorScope = "global";
    const mapData = store.getMapData(currentMapId);
    const existing = mapData?.langEdits[prevScope]?.[selectedLabelId];
    if (existing) {
      store.moveLabelEditScope(currentMapId, selectedLabelId, prevScope, "global", existing);
    } else {
      refreshLabelInspector();
    }
  });

  scopeLangBtn.addEventListener("click", () => {
    if (!selectedLabelId || inspectorScope === currentLang || !currentBundle || !currentI18n) return;
    const prevScope = inspectorScope;
    inspectorScope = currentLang;
    const mapData = store.getMapData(currentMapId);
    const existing = prevScope === "global" ? mapData?.globalEdits[selectedLabelId] : mapData?.langEdits[prevScope]?.[selectedLabelId];
    if (existing) {
      store.moveLabelEditScope(currentMapId, selectedLabelId, prevScope, currentLang, existing);
    } else {
      refreshLabelInspector();
    }
  });

  lblDxInput.addEventListener("change", () => {
    const v = Number(lblDxInput.value);
    if (Number.isFinite(v)) commitInspectorPatch((p) => ({ ...p, dx: num1(v) }));
  });
  lblDyInput.addEventListener("change", () => {
    const v = Number(lblDyInput.value);
    if (Number.isFinite(v)) commitInspectorPatch((p) => ({ ...p, dy: num1(v) }));
  });

  lblAnchorLock.addEventListener("change", () => {
    commitInspectorPatch((p) => ({ ...p, anchorLocked: lblAnchorLock.checked }));
  });

  for (const btn of Array.from(anchorGroupEl.querySelectorAll<HTMLButtonElement>("button[data-anchor]"))) {
    btn.addEventListener("click", () => {
      const anchor = btn.dataset.anchor as Anchor;
      commitInspectorPatch((p) => ({ ...p, anchor, anchorLocked: true }));
    });
  }

  const applyRot = (val: number) => {
    const r = clampRotation(val);
    commitInspectorPatch((p) => ({ ...p, rotation: r === 0 ? undefined : r }));
  };
  lblRotRange.addEventListener("input", () => {
    lblRotInput.value = lblRotRange.value;
  });
  lblRotRange.addEventListener("change", () => applyRot(Number(lblRotRange.value)));
  lblRotInput.addEventListener("change", () => applyRot(Number(lblRotInput.value)));
  lblRotResetBtn.addEventListener("click", () => applyRot(0));

  lblTwoLine.addEventListener("change", () => {
    commitInspectorPatch((p) => ({ ...p, twoLine: lblTwoLine.checked || undefined }));
  });
  lblLeader.addEventListener("change", () => {
    commitInspectorPatch((p) => ({ ...p, leader: lblLeader.checked || undefined }));
  });

  lblNoteInput.addEventListener("change", () => {
    const text = lblNoteInput.value.trim();
    commitInspectorPatch((p) => ({ ...p, note: text || undefined }));
  });

  // Global keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    const target = e.target as HTMLElement | null;
    const inInput =
      target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      if (inInput) return;
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
      return;
    }

    if ((e.metaKey || e.ctrlKey) && (e.key === "=" || e.key === "+" || e.code === "Equal")) {
      e.preventDefault();
      canvas.zoomBy(1.25);
      return;
    }
    if ((e.metaKey || e.ctrlKey) && (e.key === "-" || e.key === "_" || e.code === "Minus")) {
      e.preventDefault();
      canvas.zoomBy(1 / 1.25);
      return;
    }
    if ((e.metaKey || e.ctrlKey) && (e.key === "0" || e.code === "Digit0")) {
      e.preventDefault();
      canvas.fitToStage();
      return;
    }

    if (inInput) {
      if (e.key === "Escape") target.blur();
      return;
    }

    if (e.key.toLowerCase() === "v" || e.key === "Escape") {
      setCanvasMode("edit");
    } else if (e.key.toLowerCase() === "c") {
      setCanvasMode("circle");
    } else if (e.key.toLowerCase() === "f") {
      setCanvasMode("freehand");
    } else if (e.key === "=" || e.key === "+") {
      e.preventDefault();
      canvas.zoomBy(1.25);
    } else if (e.key === "-") {
      e.preventDefault();
      canvas.zoomBy(1 / 1.25);
    } else if ((e.key === "Delete" || e.key === "Backspace") && selectedAnnId) {
      e.preventDefault();
      const id = selectedAnnId;
      selectedAnnId = null;
      store.deleteAnnotation(currentMapId, id);
    }
  });
}

async function init(): Promise<void> {
  manifest = await fetchManifest();
  if (manifest.maps.length === 0) {
    showToast("No compiled bundles found in dist/bundles/. Run npm run build first.", 8000);
    return;
  }

  // Populate selects
  for (const id of manifest.maps) {
    const o = document.createElement("option");
    o.value = id;
    o.textContent = id;
    mapSelect.appendChild(o);
  }
  for (const t of manifest.themes) {
    const o = document.createElement("option");
    o.value = t;
    o.textContent = t;
    themeSelect.appendChild(o);
  }
  for (const l of manifest.languages) {
    const o = document.createElement("option");
    o.value = l.code;
    o.textContent = `${l.name} (${l.code})`;
    langSelect.appendChild(o);
  }

  // Preload all i18n dictionaries so 4-language mini-previews are instant
  await Promise.all(
    manifest.languages.map(async (l) => {
      const tr = await fetchI18n(l.code);
      allI18n.set(l.code, tr);
    }),
  );
  enI18n = allI18n.get("en") ?? (await fetchI18n("en"));
  currentLang = manifest.languages.some((l) => l.code === "en") ? "en" : manifest.languages[0]!.code;
  currentI18n = allI18n.get(currentLang)!;
  langSelect.value = currentLang;

  currentThemeId = manifest.themes.includes("app-light") ? "app-light" : manifest.themes[0]!;
  currentTheme = await fetchTheme(currentThemeId);
  themeSelect.value = currentThemeId;

  wireControls();
  store.subscribe((kind) => {
    if (kind === "text") {
      refreshHeaderAndLeft();
    } else {
      refreshAll();
    }
  });

  const initialMap = manifest.maps.includes("nt-palestine") ? "nt-palestine" : manifest.maps[0]!;
  mapSelect.value = initialMap;
  await selectMap(initialMap);
}

void init().catch((err) => {
  console.error(err);
  showToast(`Startup error: ${String(err)}`, 10000);
});
