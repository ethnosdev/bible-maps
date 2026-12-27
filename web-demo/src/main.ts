import { renderSvg } from "../../scripts/lib/render.js";
import type { Bundle, I18n, Theme } from "../../scripts/lib/schemas.js";

interface Manifest {
  maps: string[];
  themes: string[];
  languages: { code: string; name: string; dir: "ltr" | "rtl" }[];
}

const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const appEl = el<HTMLDivElement>("app");
const mapSelect = el<HTMLSelectElement>("map-select");
const themeSelect = el<HTMLSelectElement>("theme-select");
const langSelect = el<HTMLSelectElement>("lang-select");
const layerList = el<HTMLDivElement>("layer-list");
const variantList = el<HTMLDivElement>("variant-list");
const uncertainToggle = el<HTMLInputElement>("uncertain-toggle");
const strictToggle = el<HTMLInputElement>("strict-toggle");
const downloadSvgBtn = el<HTMLButtonElement>("download-svg");
const downloadPngBtn = el<HTMLButtonElement>("download-png");
const sidebarToggle = el<HTMLButtonElement>("sidebar-toggle");
const zoomOutBtn = el<HTMLButtonElement>("zoom-out");
const zoomInBtn = el<HTMLButtonElement>("zoom-in");
const zoomResetBtn = el<HTMLButtonElement>("zoom-reset");
const zoomLevel = el<HTMLSpanElement>("zoom-level");
const stage = el<HTMLDivElement>("map-stage");
const canvas = el<HTMLDivElement>("map-canvas");
const toast = el<HTMLDivElement>("toast");

const cache = {
  bundles: new Map<string, Bundle>(),
  themes: new Map<string, Theme>(),
  i18n: new Map<string, I18n>(),
};

let manifest: Manifest;
let currentMapId = "";
let currentThemeId = "app-light";
let currentLang = "en";
let visibleLayers = new Set<string>();
let variants: Record<string, string> = {};
let showUncertain = true;
let strictCertainty = false;

let scale = 1;
let panX = 0;
let panY = 0;
let toastTimer: number | undefined;

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${path}`);
  return (await res.json()) as T;
}

async function getBundle(id: string): Promise<Bundle> {
  let b = cache.bundles.get(id);
  if (!b) {
    b = await fetchJson<Bundle>(`./data/bundles/${id}.bundle.json`);
    cache.bundles.set(id, b);
  }
  return b;
}

async function getTheme(id: string): Promise<Theme> {
  let t = cache.themes.get(id);
  if (!t) {
    t = await fetchJson<Theme>(`./data/themes/${id}.json`);
    cache.themes.set(id, t);
  }
  return t;
}

async function getI18n(code: string): Promise<I18n> {
  let tr = cache.i18n.get(code);
  if (!tr) {
    tr = await fetchJson<I18n>(`./data/i18n/${code}.json`);
    cache.i18n.set(code, tr);
  }
  return tr;
}

function uiLabel(key: string): string {
  const tr = cache.i18n.get(currentLang);
  const en = cache.i18n.get("en");
  return tr?.ui[key] ?? en?.ui[key] ?? key;
}

function showToast(msg: string): void {
  toast.textContent = msg;
  toast.hidden = false;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, 2400);
}

function applyTransform(): void {
  canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
  zoomLevel.textContent = `${Math.round(scale * 100)}%`;
}

function resetView(): void {
  scale = 1;
  panX = 0;
  panY = 0;
  applyTransform();
}

function currentSvg(): string {
  const bundle = cache.bundles.get(currentMapId)!;
  const theme = cache.themes.get(currentThemeId)!;
  const tr = cache.i18n.get(currentLang)!;
  const en = cache.i18n.get("en");
  return renderSvg(
    bundle,
    tr,
    theme,
    { visibleLayers, showUncertain, strictCertainty, variants },
    en,
  );
}

function updateUiText(): void {
  const tr = cache.i18n.get(currentLang)!;
  document.documentElement.lang = tr._meta.lang;
  document.documentElement.dir = tr._meta.dir;
  document.querySelectorAll<HTMLElement>("[data-ui]").forEach((node) => {
    const key = node.dataset.ui!;
    node.textContent = uiLabel(key);
  });
  for (const opt of Array.from(themeSelect.options)) {
    opt.textContent = uiLabel(`theme_${opt.value}`);
  }
  for (const opt of Array.from(mapSelect.options)) {
    opt.textContent = tr.maps[opt.value]?.title ?? opt.value;
  }
}

function rebuildLayerControls(bundle: Bundle): void {
  layerList.innerHTML = "";
  for (const layer of bundle.layers) {
    if (layer.id === "water_bg" || layer.future) continue;
    const label = document.createElement("label");
    label.className = "checkbox-row";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = visibleLayers.has(layer.id);
    input.addEventListener("change", () => {
      if (input.checked) visibleLayers.add(layer.id);
      else visibleLayers.delete(layer.id);
      render();
    });
    const span = document.createElement("span");
    span.dataset.ui = `layer_${layer.id}`;
    span.textContent = uiLabel(`layer_${layer.id}`);
    label.append(input, span);
    layerList.appendChild(label);
  }
}

function rebuildVariantControls(bundle: Bundle): void {
  variantList.innerHTML = "";
  for (const [group, cfg] of Object.entries(bundle.variants)) {
    const wrap = document.createElement("div");
    wrap.className = "variant-item";
    const label = document.createElement("label");
    label.htmlFor = `variant-${group}`;
    label.dataset.ui = `variant_group_${group}`;
    label.textContent = uiLabel(`variant_group_${group}`);
    const select = document.createElement("select");
    select.id = `variant-${group}`;
    for (const opt of cfg.options) {
      const option = document.createElement("option");
      option.value = opt;
      option.dataset.ui = `variant_${opt}`;
      option.textContent = uiLabel(`variant_${opt}`);
      option.selected = (variants[group] ?? cfg.default) === opt;
      select.appendChild(option);
    }
    select.addEventListener("change", () => {
      variants[group] = select.value;
      render();
    });
    wrap.append(label, select);
    variantList.appendChild(wrap);
  }
}

function render(): void {
  updateUiText();
  const theme = cache.themes.get(currentThemeId)!;
  stage.style.background = theme.background;
  canvas.innerHTML = currentSvg();
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportSvg(): void {
  const svg = currentSvg();
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  downloadBlob(blob, `${currentMapId}.${currentThemeId}.${currentLang}.svg`);
}

async function exportPng(): Promise<void> {
  const bundle = cache.bundles.get(currentMapId)!;
  const svg = currentSvg();
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    img.decoding = "sync";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not rasterize SVG"));
      img.src = url;
    });
    const factor = 2;
    const offscreen = document.createElement("canvas");
    offscreen.width = bundle.viewport.width * factor;
    offscreen.height = bundle.viewport.height * factor;
    const ctx = offscreen.getContext("2d")!;
    ctx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      offscreen.toBlob(resolve, "image/png"),
    );
    if (!pngBlob) throw new Error("Canvas export failed");
    downloadBlob(pngBlob, `${currentMapId}.${currentThemeId}.${currentLang}.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function selectMap(id: string): Promise<void> {
  currentMapId = id;
  const bundle = await getBundle(id);
  visibleLayers = new Set(bundle.layers.filter((l) => l.defaultVisible).map((l) => l.id));
  variants = Object.fromEntries(Object.entries(bundle.variants).map(([k, v]) => [k, v.default]));
  rebuildLayerControls(bundle);
  rebuildVariantControls(bundle);
  resetView();
  render();
}

function wireInteractions(): void {
  mapSelect.addEventListener("change", () => void selectMap(mapSelect.value));
  themeSelect.addEventListener("change", async () => {
    currentThemeId = themeSelect.value;
    await getTheme(currentThemeId);
    render();
  });
  langSelect.addEventListener("change", async () => {
    currentLang = langSelect.value;
    await getI18n(currentLang);
    render();
  });
  uncertainToggle.addEventListener("change", () => {
    showUncertain = uncertainToggle.checked;
    render();
  });
  strictToggle.addEventListener("change", () => {
    strictCertainty = strictToggle.checked;
    render();
  });
  downloadSvgBtn.addEventListener("click", exportSvg);
  downloadPngBtn.addEventListener("click", () => {
    void exportPng().catch((err) => showToast(String(err)));
  });
  sidebarToggle.addEventListener("click", () => {
    appEl.classList.toggle("sidebar-collapsed");
  });

  const zoomBy = (factor: number) => {
    scale = Math.min(10, Math.max(0.5, scale * factor));
    applyTransform();
  };
  zoomInBtn.addEventListener("click", () => zoomBy(1.25));
  zoomOutBtn.addEventListener("click", () => zoomBy(1 / 1.25));
  zoomResetBtn.addEventListener("click", resetView);

  stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      zoomBy(factor);
    },
    { passive: false },
  );

  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origX = 0;
  let origY = 0;

  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    origX = panX;
    origY = panY;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add("dragging");
  });

  stage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.hypot(dx, dy) > 4) moved = true;
    panX = origX + dx;
    panY = origY + dy;
    applyTransform();
  });

  stage.addEventListener("pointerup", (e) => {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove("dragging");
    if (moved) return;

    const target = (e.target as Element | null)?.closest("[data-id]") as HTMLElement | null;
    const id = target?.getAttribute("data-id");
    if (!id) return;
    const layer = target?.closest("g[id^='layer-']")?.id;
    if (layer !== "layer-major_places" && layer !== "layer-minor_places") return;

    const bundle = cache.bundles.get(currentMapId)!;
    const tr = cache.i18n.get(currentLang)!;
    const entry = tr.places[id];
    const name = typeof entry === "string" ? entry : (entry?.eras?.[bundle.era] ?? entry?.default ?? id);
    showToast(`${name} (${id})`);
  });
}

async function init(): Promise<void> {
  manifest = await fetchJson<Manifest>("./data/manifest.json");

  for (const id of manifest.maps) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = id;
    mapSelect.appendChild(opt);
  }
  for (const id of manifest.themes) {
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = id;
    themeSelect.appendChild(opt);
  }
  for (const lang of manifest.languages) {
    const opt = document.createElement("option");
    opt.value = lang.code;
    opt.textContent = lang.name;
    langSelect.appendChild(opt);
  }

  await Promise.all([getI18n("en"), getTheme(currentThemeId)]);
  if (manifest.maps[0]) {
    mapSelect.value = manifest.maps[0];
    themeSelect.value = currentThemeId;
    langSelect.value = currentLang;
    await selectMap(manifest.maps[0]);
  }
  wireInteractions();
}

void init().catch((err) => {
  stage.textContent = `Failed to load map viewer: ${String(err)}`;
  console.error(err);
});
