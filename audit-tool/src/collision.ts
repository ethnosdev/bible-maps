import { renderSvg, type RenderOptions } from "../../scripts/lib/render.js";
import type { Bundle, I18n, Theme } from "../../scripts/lib/schemas.js";
import { patchBundleWithEdits } from "./patch-bundle.js";
import type { CollisionHit, MapAuditData } from "./types.js";

type Pt = [number, number];
type Poly = Pt[];

function getLocalObb(el: SVGGraphicsElement, svg: SVGSVGElement, pad = 0): Poly | null {
  try {
    const bb = el.getBBox();
    if (bb.width <= 0 || bb.height <= 0) return null;
    const elCtm = el.getCTM();
    const svgCtm = svg.getCTM();
    if (!elCtm || !svgCtm) return null;
    const m = svgCtm.inverse().multiply(elCtm);
    const x0 = bb.x - pad;
    const y0 = bb.y - pad;
    const x1 = bb.x + bb.width + pad;
    const y1 = bb.y + bb.height + pad;
    const corners: Pt[] = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    return corners.map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f] as Pt);
  } catch {
    return null;
  }
}

function polyAabb(p: Poly): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of p) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

/** Separating Axis Theorem intersection check for two convex 2D polygons. */
function polysOverlap(a: Poly, b: Poly): boolean {
  const ab = polyAabb(a);
  const bb = polyAabb(b);
  if (ab.x1 <= bb.x0 || bb.x1 <= ab.x0 || ab.y1 <= bb.y0 || bb.y1 <= ab.y0) return false;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i]!;
      const p2 = poly[(i + 1) % poly.length]!;
      const ax = -(p2[1] - p1[1]);
      const ay = p2[0] - p1[0];
      let minA = Infinity;
      let maxA = -Infinity;
      for (const [x, y] of a) {
        const proj = x * ax + y * ay;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }
      let minB = Infinity;
      let maxB = -Infinity;
      for (const [x, y] of b) {
        const proj = x * ax + y * ay;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }
      if (maxA <= minB || maxB <= minA) return false;
    }
  }
  return true;
}

let measureHost: HTMLDivElement | null = null;

function getMeasureHost(): HTMLDivElement {
  if (!measureHost) {
    measureHost = document.createElement("div");
    measureHost.style.position = "fixed";
    measureHost.style.left = "-99999px";
    measureHost.style.top = "0";
    measureHost.style.visibility = "hidden";
    measureHost.style.pointerEvents = "none";
    document.body.appendChild(measureHost);
  }
  return measureHost;
}

/**
 * Measure collisions for a specific set of target label IDs in a single rendered language
 * using real browser DOM SVG getBBox() + getCTM().
 */
export function scanRenderedSvgCollisions(
  bundle: Bundle,
  mapData: MapAuditData | undefined,
  tr: I18n,
  fallback: I18n | undefined,
  theme: Theme,
  renderOpts: RenderOptions,
  targetIds: Set<string>,
): CollisionHit[] {
  if (targetIds.size === 0) return [];
  const patched = patchBundleWithEdits(bundle, mapData, tr, fallback, {
    variants: renderOpts.variants,
    strictCertainty: renderOpts.strictCertainty,
  });
  const svgStr = renderSvg(patched, tr, theme, renderOpts, fallback);
  const host = getMeasureHost();
  host.innerHTML = svgStr;
  const svg = host.querySelector("svg") as SVGSVGElement | null;
  if (!svg) return [];

  const { width: W, height: H } = bundle.viewport;
  const inset = theme.frame?.outerBg ? theme.frame.inset : 0;
  const lang = tr._meta.lang;
  const hits: CollisionHit[] = [];

  interface MeasuredLabel {
    id: string;
    name: string;
    layerId: string;
    isRegion: boolean;
    poly: Poly;
    aabb: { x0: number; y0: number; x1: number; y1: number };
  }

  const labels: MeasuredLabel[] = [];
  const markers: { id: string; poly: Poly }[] = [];
  const furniture: { id: string; poly: Poly }[] = [];

  const pointLayerIds = new Set(bundle.layers.filter((l) => l.kind === "point").map((l) => l.id));
  const labelLayerIds = new Set(bundle.layers.filter((l) => l.kind === "label").map((l) => l.id));

  for (const textEl of Array.from(svg.querySelectorAll<SVGTextElement>("text[data-id]"))) {
    const id = textEl.getAttribute("data-id")!;
    const layerGroup = textEl.closest("g[id^='layer-']");
    const layerId = layerGroup ? layerGroup.id.replace(/^layer-/, "") : "";
    if (!pointLayerIds.has(layerId) && !labelLayerIds.has(layerId)) continue;
    const poly = getLocalObb(textEl, svg, 0.5);
    if (!poly) continue;
    labels.push({
      id,
      name: (textEl.textContent ?? id).trim(),
      layerId,
      isRegion: layerId === "region_labels",
      poly,
      aabb: polyAabb(poly),
    });
  }

  for (const lid of pointLayerIds) {
    const layerEl = svg.querySelector(`#layer-${CSS.escape(lid)}`);
    if (!layerEl) continue;
    for (const g of Array.from(layerEl.querySelectorAll<SVGGElement>(":scope > g[data-id]"))) {
      const id = g.getAttribute("data-id")!;
      const poly = getLocalObb(g, svg, 1);
      if (poly) markers.push({ id, poly });
    }
  }

  const furnGroup = svg.querySelector("#layer-furniture");
  if (furnGroup) {
    for (const childId of ["title-cartouche", "north-arrow", "scale-bar", "legend"]) {
      const el = furnGroup.querySelector<SVGGraphicsElement>(`#${childId}`);
      if (!el) continue;
      const poly = getLocalObb(el, svg, 2);
      if (poly) furniture.push({ id: childId, poly });
    }
  }

  const targets = labels.filter((l) => targetIds.has(l.id));
  for (const t of targets) {
    // 1. Frame clipping
    if (
      t.aabb.x0 < inset + 2 ||
      t.aabb.y0 < inset + 2 ||
      t.aabb.x1 > W - inset - 2 ||
      t.aabb.y1 > H - inset - 2
    ) {
      hits.push({
        lang,
        labelId: t.id,
        labelName: t.name,
        kind: "label-frame-clip",
        targetId: "map-frame",
        detail: `"${t.name}" clips map frame (${Math.round(t.aabb.x0)},${Math.round(t.aabb.y0)}..${Math.round(t.aabb.x1)},${Math.round(t.aabb.y1)})`,
      });
    }

    // 2. Label vs other labels
    for (const other of labels) {
      if (other.id === t.id && other.layerId === t.layerId) continue;
      if (polysOverlap(t.poly, other.poly)) {
        hits.push({
          lang,
          labelId: t.id,
          labelName: t.name,
          kind: "label-overlap",
          targetId: other.id,
          detail: `"${t.name}" overlaps label "${other.name}" (${other.id})`,
        });
      }
    }

    // 3. Label vs point markers
    for (const m of markers) {
      if (polysOverlap(t.poly, m.poly)) {
        hits.push({
          lang,
          labelId: t.id,
          labelName: t.name,
          kind: "label-marker",
          targetId: m.id,
          detail: `"${t.name}" overlaps marker "${m.id}"`,
        });
      }
    }

    // 4. Label vs furniture
    for (const f of furniture) {
      if (polysOverlap(t.poly, f.poly)) {
        hits.push({
          lang,
          labelId: t.id,
          labelName: t.name,
          kind: "label-furniture",
          targetId: f.id,
          detail: `"${t.name}" overlaps ${f.id}`,
        });
      }
    }
  }

  host.innerHTML = "";
  return hits;
}
