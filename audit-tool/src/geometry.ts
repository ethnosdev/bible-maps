import { geoAlbers, geoConicConformal } from "d3-geo";
import { qMark, splitTwoLines, uncertainTag } from "../../scripts/lib/render.js";
import { resolveName, type Anchor, type Bundle, type I18n, type LabelPos, type MapConfig } from "../../scripts/lib/schemas.js";
import type { Annotation, LabelMeta, NearbyFeatures } from "./types.js";

export const num1 = (n: number): number => Math.round(n * 10) / 10;

export function clampRotation(deg: number): number {
  let a = deg;
  while (a > 180) a -= 360;
  while (a < -180) a += 360;
  return Math.max(-90, Math.min(90, Math.round(a)));
}

/** Resolve the rendered label text identically to scripts/lib/render.ts. */
export function resolveRenderedName(
  bundle: Bundle,
  tr: I18n,
  fallback: I18n | undefined,
  ns: "places" | "regions",
  id: string,
  opts: {
    useShort?: boolean;
    confidence?: string;
    isRegion?: boolean;
    strictCertainty?: boolean;
  } = {},
): string {
  const get = (dict: I18n | undefined): string | undefined =>
    resolveName(dict?.[ns][id], bundle.era, opts.useShort);
  const base = get(tr) ?? get(fallback) ?? id;
  const uncertain = opts.confidence === "disputed" || opts.confidence === "traditional";
  if (uncertain && !opts.isRegion) return uncertainTag(base, tr._meta.lang);
  if (opts.strictCertainty && opts.confidence === "moderate" && !opts.isRegion) {
    return `${base} ${qMark(tr._meta.lang)}`;
  }
  return base;
}

/** Check whether a label actually splits into two lines when twoLine=true. */
export function isActuallyMultiLine(text: string, twoLine?: boolean): boolean {
  return Boolean(twoLine) && splitTwoLines(text).length === 2;
}

/**
 * Exact baseline Y offset applied by scripts/build-bundles.ts to single-line
 * region/water labels (`kind === "label"`).
 */
export function labelBaselineOffset(kind: "point" | "label", bundleFontSize: number, multiLine: boolean): number {
  if (kind !== "label") return 0;
  return multiLine ? 0 : bundleFontSize * 0.35;
}

/** Convert a map.json (dx, dy) override to SVG (x, y) coordinates. */
export function dxDyToSvgXY(
  meta: Pick<LabelMeta, "kind" | "baseX" | "baseY" | "bundleFontSize">,
  dx: number,
  dy: number,
  multiLine: boolean,
): { x: number; y: number } {
  return {
    x: num1(meta.baseX + dx),
    y: num1(meta.baseY + dy + labelBaselineOffset(meta.kind, meta.bundleFontSize, multiLine)),
  };
}

/** Convert SVG (x, y) coordinates back into map.json (dx, dy) offsets. */
export function svgXYToDxDy(
  meta: Pick<LabelMeta, "kind" | "baseX" | "baseY" | "bundleFontSize">,
  x: number,
  y: number,
  multiLine: boolean,
): { dx: number; dy: number } {
  return {
    dx: num1(x - meta.baseX),
    dy: num1(y - meta.baseY - labelBaselineOffset(meta.kind, meta.bundleFontSize, multiLine)),
  };
}

/** Extract metadata for every label in a bundle. */
export function extractLabelMetas(
  bundle: Bundle,
  tr: I18n,
  fallback: I18n | undefined,
  opts: { variants?: Record<string, string>; strictCertainty?: boolean } = {},
): Map<string, LabelMeta> {
  const out = new Map<string, LabelMeta>();
  const ty = bundle.typography;
  const isArabic = tr._meta.lang === "ar";

  for (const layer of bundle.layers) {
    if (layer.kind === "label") {
      for (const f of layer.features) {
        const isRegion = f.style === "region";
        const bundleFontSize = isRegion ? ty.region : ty.water;
        const renderFontSize = isRegion
          ? isArabic
            ? ty.region + 2
            : ty.region
          : f.importance === 3
            ? Number((ty.water * 0.8).toFixed(1))
            : ty.water;
        const displayName = resolveRenderedName(bundle, tr, fallback, f.ns, f.id, {
          confidence: f.confidence,
          isRegion,
          strictCertainty: false,
        });
        out.set(f.id, {
          id: f.id,
          layerId: layer.id,
          kind: "label",
          style: isRegion ? "region" : "water",
          ns: f.ns,
          baseX: f.x,
          baseY: f.y,
          bundleFontSize,
          renderFontSize,
          markerRadius: 0,
          origLabel: f.label,
          displayName,
          confidence: f.confidence,
        });
      }
    } else if (layer.kind === "point") {
      for (const f of layer.features) {
        const isCapital = layer.role === "capital";
        const imp = String(f.importance) as "1" | "2" | "3";
        const fs = isCapital ? ty.place["1"] : ty.place[imp];
        const markerRadius = isCapital ? ty.marker["1"] * 1.6 : ty.marker[imp];
        const useShort = Boolean(
          f.group && (opts.variants?.[f.group] ?? bundle.variants[f.group]?.default) !== "all",
        );
        const displayName = resolveRenderedName(bundle, tr, fallback, "places", f.id, {
          useShort,
          confidence: f.confidence,
          isRegion: false,
          strictCertainty: opts.strictCertainty,
        });
        out.set(f.id, {
          id: f.id,
          layerId: layer.id,
          kind: "point",
          style: "place",
          ns: "places",
          baseX: f.x,
          baseY: f.y,
          bundleFontSize: fs,
          renderFontSize: fs,
          markerRadius,
          origLabel: f.label,
          displayName,
          group: f.group,
          variant: f.variant,
          confidence: f.confidence,
        });
      }
    }
  }
  return out;
}

/** Resolve the bundle's baseline LabelPos for a given language. */
export function resolveBundleLabelForLang(orig: LabelPos, lang: string): Omit<LabelPos, "byLang"> {
  const ov = orig.byLang?.[lang];
  if (!ov) {
    return {
      x: orig.x,
      y: orig.y,
      anchor: orig.anchor,
      rotation: orig.rotation,
      twoLine: orig.twoLine,
      leader: orig.leader,
    };
  }
  return {
    x: ov.x ?? orig.x,
    y: ov.y ?? orig.y,
    anchor: ov.anchor ?? orig.anchor,
    rotation: ov.rotation !== undefined ? ov.rotation : orig.rotation,
    twoLine: ov.twoLine !== undefined ? ov.twoLine : orig.twoLine,
    leader: ov.leader !== undefined ? ov.leader : orig.leader,
  };
}

/**
 * Given a place label's horizontal bounding span [boxLeft, boxRight] and its marker X,
 * choose the RTL-safe physical anchor and corresponding SVG anchor X without shifting
 * the label's visible position.
 */
export function autoPhysicalAnchor(
  boxLeft: number,
  boxRight: number,
  markerX: number,
): { anchor: Anchor; anchorX: number } {
  if (boxLeft >= markerX - 2) {
    return { anchor: "left", anchorX: num1(boxLeft) };
  }
  if (boxRight <= markerX + 2) {
    return { anchor: "right", anchorX: num1(boxRight) };
  }
  return { anchor: "center", anchorX: num1((boxLeft + boxRight) / 2) };
}

/**
 * Build an exact inverse projector matching scripts/build-bundles.ts so viewport (x, y)
 * converts to geographic { lat, lon }.
 */
export function createInverseProjector(
  cfg: MapConfig,
): (x: number, y: number) => { lat: number; lon: number } | null {
  const { width: W, height: H } = cfg.viewport;
  const projection = (cfg.projection.type === "albers" ? geoAlbers() : geoConicConformal())
    .parallels(cfg.projection.parallels)
    .rotate(cfg.projection.rotate);
  const b = cfg.bounds;
  const pts: [number, number][] = [];
  for (let lon = b.west; lon <= b.east + 1e-9; lon += 0.02) pts.push([lon, b.south], [lon, b.north]);
  for (let lat = b.south; lat <= b.north + 1e-9; lat += 0.02) pts.push([b.west, lat], [b.east, lat]);
  projection.fitExtent(
    [
      [0, 0],
      [W, H],
    ],
    { type: "MultiPoint", coordinates: pts },
  );
  return (x: number, y: number) => {
    const inv = projection.invert?.([x, y]);
    if (!inv || !Number.isFinite(inv[0]) || !Number.isFinite(inv[1])) return null;
    return {
      lat: Number(inv[1].toFixed(4)),
      lon: Number(inv[0].toFixed(4)),
    };
  };
}

export interface BBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
}

export function annotationBBox(ann: Annotation): BBox {
  if (ann.kind === "ellipse") {
    return {
      x0: num1(ann.cx - ann.rx),
      y0: num1(ann.cy - ann.ry),
      x1: num1(ann.cx + ann.rx),
      y1: num1(ann.cy + ann.ry),
      cx: num1(ann.cx),
      cy: num1(ann.cy),
    };
  }
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of ann.points) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  if (!Number.isFinite(x0)) {
    return { x0: 0, y0: 0, x1: 0, y1: 0, cx: 0, cy: 0 };
  }
  return {
    x0: num1(x0),
    y0: num1(y0),
    x1: num1(x1),
    y1: num1(y1),
    cx: num1((x0 + x1) / 2),
    cy: num1((y0 + y1) / 2),
  };
}

/**
 * Compute the center (x, y) of an annotation's red number badge so it always sits
 * cleanly outside the circle/stroke perimeter without obscuring small circles.
 */
export function annotationBadgePos(
  ann: Annotation,
  badgeR: number,
  viewport?: { width: number; height: number },
): { x: number; y: number } {
  const diag = Math.SQRT1_2;
  let x: number;
  let y: number;
  if (ann.kind === "ellipse") {
    x = ann.cx + (ann.rx + badgeR + 2.5) * diag;
    y = ann.cy - (ann.ry + badgeR + 2.5) * diag;
  } else {
    const box = annotationBBox(ann);
    x = box.x1 + (badgeR + 2) * diag;
    y = box.y0 - (badgeR + 2) * diag;
  }
  if (viewport) {
    const pad = badgeR + 3;
    x = Math.max(pad, Math.min(viewport.width - pad, x));
    y = Math.max(pad, Math.min(viewport.height - pad, y));
  }
  return { x: num1(x), y: num1(y) };
}

/** Parse M/L SVG path coordinates into point arrays for lightweight proximity queries. */
function parsePathPoints(d: string): [number, number][][] {
  const subs: [number, number][][] = [];
  for (const chunk of d.split("M")) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    const pts: [number, number][] = [];
    const cleaned = trimmed.replace(/Z$/i, "");
    for (const seg of cleaned.split("L")) {
      const parts = seg.trim().split(/[\s,]+/).map(Number);
      if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        pts.push([parts[0]!, parts[1]!]);
      }
    }
    if (pts.length) subs.push(pts);
  }
  return subs;
}

function pointInPolygon(px: number, py: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distPointToSeg(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function polylineNearBox(subs: [number, number][][], box: BBox, pad: number): boolean {
  const x0 = box.x0 - pad;
  const y0 = box.y0 - pad;
  const x1 = box.x1 + pad;
  const y1 = box.y1 + pad;
  const rad = Math.hypot(box.x1 - box.x0, box.y1 - box.y0) / 2 + pad;
  for (const pts of subs) {
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i]!;
      if (ax >= x0 && ax <= x1 && ay >= y0 && ay <= y1) return true;
      if (i > 0) {
        const [bx, by] = pts[i - 1]!;
        if (distPointToSeg(box.cx, box.cy, ax, ay, bx, by) <= rad) return true;
      }
    }
  }
  return false;
}

function polygonTouchesBox(subs: [number, number][][], box: BBox, pad: number): boolean {
  if (polylineNearBox(subs, box, pad)) return true;
  for (const ring of subs) {
    if (ring.length >= 3 && pointInPolygon(box.cx, box.cy, ring)) return true;
  }
  return false;
}

/** Find map features enclosed in or close to an annotation's bounding box. */
export function findNearbyFeatures(bundle: Bundle, ann: Annotation, pad = 16): NearbyFeatures {
  const box = annotationBBox(ann);
  const places = new Set<string>();
  const regions = new Set<string>();
  const rivers = new Set<string>();
  const roads = new Set<string>();
  const water = new Set<string>();
  const labels = new Set<string>();

  const inBox = (x: number, y: number, extra = pad): boolean =>
    x >= box.x0 - extra && x <= box.x1 + extra && y >= box.y0 - extra && y <= box.y1 + extra;

  for (const layer of bundle.layers) {
    if (layer.kind === "point") {
      for (const f of layer.features) {
        if (inBox(f.x, f.y, pad)) places.add(f.id);
        if (inBox(f.label.x, f.label.y, pad + 12)) labels.add(f.id);
      }
    } else if (layer.kind === "label") {
      for (const f of layer.features) {
        if (inBox(f.label.x, f.label.y, pad + 18) || inBox(f.x, f.y, pad + 12)) {
          labels.add(f.id);
        }
      }
    } else if (layer.kind === "line") {
      for (const f of layer.features) {
        const subs = parsePathPoints(f.d);
        if (polylineNearBox(subs, box, pad)) {
          if (layer.id === "rivers") rivers.add(f.id);
          else roads.add(f.id);
        }
      }
    } else if (layer.kind === "polygon") {
      if (layer.id === "land") continue;
      for (const f of layer.features) {
        const subs = parsePathPoints(f.d);
        if (polygonTouchesBox(subs, box, pad)) {
          if (layer.id === "water") water.add(f.id);
          else regions.add(f.id);
        }
      }
    }
  }

  return {
    places: [...places].sort(),
    regions: [...regions].sort(),
    rivers: [...rivers].sort(),
    roads: [...roads].sort(),
    water: [...water].sort(),
    labels: [...labels].sort(),
  };
}

/** Simplify a freehand polyline using perpendicular distance (Ramer-Douglas-Peucker). */
export function simplifyPoints(pts: [number, number][], eps = 1.8): [number, number][] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let idx = 0;
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const d = distPointToSeg(p[0], p[1], first[0], first[1], last[0], last[1]);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > eps) {
    const left = simplifyPoints(pts.slice(0, idx + 1), eps);
    const right = simplifyPoints(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}
