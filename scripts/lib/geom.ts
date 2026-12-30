export type Pos = [number, number];

export interface GeoGeom {
  type: string;
  coordinates: any;
}

export interface GeoFeat {
  type: "Feature";
  geometry: GeoGeom;
  properties: Record<string, any>;
}

export interface GeoFc {
  type: "FeatureCollection";
  features: GeoFeat[];
}

/**
 * Snap road vertices within `maxDist` degrees (default 0.008°, ~0.8 km) to the
 * nearest place marker and mark them pinned so smoothing preserves exact city stops
 * without hijacking nearby intermediate waypoints.
 */
export function snapLineToPlaces(
  coords: Pos[],
  places: Pos[],
  maxDist = 0.008,
): { pts: Pos[]; pinned: Set<number> } {
  const pinned = new Set<number>();
  const pts = coords.map(([lon, lat], idx): Pos => {
    let bestDist = maxDist;
    let best: Pos | undefined;
    for (const [plon, plat] of places) {
      const d = Math.hypot(lon - plon, lat - plat);
      if (d <= bestDist) {
        bestDist = d;
        best = [plon, plat];
      }
    }
    if (best) {
      pinned.add(idx);
      return best;
    }
    return [lon, lat];
  });
  return { pts, pinned };
}

/**
 * Chaikin corner-cutting subdivision on projected 2D road coordinates, keeping
 * endpoints and pinned city vertices fixed across `iterations` passes (default 2).
 */
export function smoothLine(pts: Pos[], pinned: Set<number>, iterations = 2): Pos[] {
  let curPts = pts;
  let curPinned = pinned;
  for (let iter = 0; iter < iterations; iter++) {
    if (curPts.length < 3) return curPts;
    const out: Pos[] = [curPts[0]!];
    const nextPinned = new Set<number>();
    if (curPinned.has(0)) nextPinned.add(0);
    for (let i = 1; i < curPts.length - 1; i++) {
      const cur = curPts[i]!;
      if (curPinned.has(i)) {
        nextPinned.add(out.length);
        out.push(cur);
        continue;
      }
      const prev = curPts[i - 1]!;
      const next = curPts[i + 1]!;
      out.push([0.25 * prev[0] + 0.75 * cur[0], 0.25 * prev[1] + 0.75 * cur[1]]);
      out.push([0.75 * cur[0] + 0.25 * next[0], 0.75 * cur[1] + 0.25 * next[1]]);
    }
    if (curPinned.has(curPts.length - 1)) nextPinned.add(out.length);
    out.push(curPts[curPts.length - 1]!);
    curPts = out;
    curPinned = nextPinned;
  }
  return curPts;
}

export function cleanAndSmoothRing(ring: Pos[]): Pos[] {
  if (ring.length < 5) return ring;
  const open = ring.slice(0, -1);
  // 1) Drop tiny sub-0.008 deg digitization zig-zag glitches.
  const dedup: Pos[] = [open[0]!];
  for (let i = 1; i < open.length; i++) {
    const p = open[i]!;
    const prev = dedup[dedup.length - 1]!;
    if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= 0.008) dedup.push(p);
  }
  if (dedup.length < 4) return ring;
  // 2) One light Chaikin pass (0.2/0.8) on short coastline segments (< 0.25 deg)
  //    leaving long outer clip-box edges untouched.
  const out: Pos[] = [];
  const n = dedup.length;
  for (let i = 0; i < n; i++) {
    const prev = dedup[(i - 1 + n) % n]!;
    const cur = dedup[i]!;
    const next = dedup[(i + 1) % n]!;
    const dPrev = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    const dNext = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
    if (dPrev < 0.25 && dNext < 0.25) {
      out.push([0.2 * prev[0] + 0.8 * cur[0], 0.2 * prev[1] + 0.8 * cur[1]]);
      out.push([0.8 * cur[0] + 0.2 * next[0], 0.8 * cur[1] + 0.2 * next[1]]);
    } else {
      out.push(cur);
    }
  }
  out.push(out[0]!);
  return out;
}

export function smoothLandFc<T extends GeoFc>(fc: T): T {
  return {
    ...fc,
    features: fc.features.map((f) => {
      if (f.geometry.type === "Polygon") {
        return {
          ...f,
          geometry: {
            type: "Polygon",
            coordinates: (f.geometry.coordinates as Pos[][]).map(cleanAndSmoothRing),
          },
        };
      }
      if (f.geometry.type === "MultiPolygon") {
        return {
          ...f,
          geometry: {
            type: "MultiPolygon",
            coordinates: (f.geometry.coordinates as Pos[][][]).map((poly) =>
              poly.map(cleanAndSmoothRing),
            ),
          },
        };
      }
      return f;
    }),
  };
}

export interface Aabb {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type Seg = [number, number, number, number];

/** Exact Liang-Barsky test: true if segment (x1,y1)-(x2,y2) intersects axis-aligned box `b`. */
export function segmentIntersectsBox(seg: Seg, b: Aabb): boolean {
  const [x1, y1, x2, y2] = seg;
  if (Math.max(x1, x2) < b.x0 || Math.min(x1, x2) > b.x1) return false;
  if (Math.max(y1, y2) < b.y0 || Math.min(y1, y2) > b.y1) return false;
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return (
    clip(-dx, x1 - b.x0) &&
    clip(dx, b.x1 - x1) &&
    clip(-dy, y1 - b.y0) &&
    clip(dy, b.y1 - y1)
  );
}

/** Count how many segments in `segs` intersect box `b`. */
export function countSegHits(segs: Seg[], b: Aabb): number {
  let hits = 0;
  for (const s of segs) if (segmentIntersectsBox(s, b)) hits++;
  return hits;
}

const fmt1 = (n: number): string => {
  const s = (Math.round(n * 10) / 10).toFixed(1);
  return s.endsWith(".0") ? s.slice(0, -2) : s;
};
const fmtPt = (p: Pos): string => `${fmt1(p[0])},${fmt1(p[1])}`;

/** Quantize a projected viewport coordinate to a 0.2 px grid for topology matching. */
export const quantizePt = (p: Pos): string => `${Math.round(p[0] * 5)},${Math.round(p[1] * 5)}`;

/** Squared distance from point `p` to line segment `seg`. */
function pointToSegDistSq(p: Pos, seg: Seg): number {
  const [x1, y1, x2, y2] = seg;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (p[0] - x1) ** 2 + (p[1] - y1) ** 2;
  const t = Math.max(0, Math.min(1, ((p[0] - x1) * dx + (p[1] - y1) * dy) / lenSq));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return (p[0] - px) ** 2 + (p[1] - py) ** 2;
}

/** Deduplicate consecutive identical vertices (at 0.1 px formatting precision). */
function dedupProjected(pts: Pos[], closed: boolean): Pos[] {
  const out: Pos[] = [];
  let last = "";
  for (const p of pts) {
    const s = fmtPt(p);
    if (s === last) continue;
    out.push(p);
    last = s;
  }
  if (closed && out.length > 1 && fmtPt(out[0]!) === fmtPt(out[out.length - 1]!)) out.pop();
  return out;
}

/**
 * Build a topological/feature-pinned predicate for symmetric quadratic Bézier
 * rounding of coarse inland region boundaries. Vertices are pinned if they lie on:
 * - Viewport clip-box edges (`<= 2 px` from `[0, W] x [0, H]`),
 * - Any `land` boundary segment (within `0.8 px`),
 * - Any `rivers` polyline segment (within `0.8 px`), or
 * - Any topological junction with undirected degree `>= 3` across `rings` / `lines`.
 */
export function createRegionPinner(opts: {
  width: number;
  height: number;
  rings: Pos[][];
  lines?: Pos[][];
  landSegs: Seg[];
  riverSegs: Seg[];
  snapDist?: number;
}): (p: Pos) => boolean {
  const { width: W, height: H, rings, lines = [], landSegs, riverSegs, snapDist = 0.8 } = opts;
  const snapDistSq = snapDist * snapDist;
  const adj = new Map<string, Set<string>>();
  const addEdge = (a: Pos, b: Pos) => {
    const ka = quantizePt(a);
    const kb = quantizePt(b);
    if (ka === kb) return;
    let sa = adj.get(ka);
    if (!sa) {
      sa = new Set();
      adj.set(ka, sa);
    }
    sa.add(kb);
    let sb = adj.get(kb);
    if (!sb) {
      sb = new Set();
      adj.set(kb, sb);
    }
    sb.add(ka);
  };
  for (const raw of rings) {
    const r = dedupProjected(raw, true);
    if (r.length < 3) continue;
    for (let i = 0; i < r.length; i++) addEdge(r[i]!, r[(i + 1) % r.length]!);
  }
  for (const raw of lines) {
    const l = dedupProjected(raw, false);
    if (l.length < 2) continue;
    for (let i = 1; i < l.length; i++) addEdge(l[i - 1]!, l[i]!);
  }
  const junctions = new Set<string>();
  for (const [k, nbrs] of adj) {
    if (nbrs.size >= 3) junctions.add(k);
  }
  const cache = new Map<string, boolean>();
  return (p: Pos): boolean => {
    const k = quantizePt(p);
    const hit = cache.get(k);
    if (hit !== undefined) return hit;
    let pinned = false;
    if (p[0] <= 2 || p[0] >= W - 2 || p[1] <= 2 || p[1] >= H - 2) pinned = true;
    else if (junctions.has(k)) pinned = true;
    else {
      for (const s of landSegs) {
        if (
          p[0] + snapDist >= Math.min(s[0], s[2]) &&
          p[0] - snapDist <= Math.max(s[0], s[2]) &&
          p[1] + snapDist >= Math.min(s[1], s[3]) &&
          p[1] - snapDist <= Math.max(s[1], s[3]) &&
          pointToSegDistSq(p, s) <= snapDistSq
        ) {
          pinned = true;
          break;
        }
      }
      if (!pinned) {
        for (const s of riverSegs) {
          if (
            p[0] + snapDist >= Math.min(s[0], s[2]) &&
            p[0] - snapDist <= Math.max(s[0], s[2]) &&
            p[1] + snapDist >= Math.min(s[1], s[3]) &&
            p[1] - snapDist <= Math.max(s[1], s[3]) &&
            pointToSegDistSq(p, s) <= snapDistSq
          ) {
            pinned = true;
            break;
          }
        }
      }
    }
    cache.set(k, pinned);
    return pinned;
  };
}

const COS_4_DEG = Math.cos((4 * Math.PI) / 180);

function roundCorner(
  a: Pos,
  b: Pos,
  c: Pos,
  isPinned: (p: Pos) => boolean,
  minSeg = 6,
  maxRadius = 20,
): { p1: Pos; p2: Pos } | null {
  if (isPinned(b)) return null;
  const ax = a[0] - b[0];
  const ay = a[1] - b[1];
  const cx = c[0] - b[0];
  const cy = c[1] - b[1];
  const d1 = Math.hypot(ax, ay);
  const d2 = Math.hypot(cx, cy);
  if (Math.min(d1, d2) < minSeg) return null;
  // Incoming direction (B - A)/d1 vs outgoing (C - B)/d2 -> dot = -(ax*cx + ay*cy)/(d1*d2)
  const cosTurn = Math.max(-1, Math.min(1, -(ax * cx + ay * cy) / (d1 * d2)));
  if (cosTurn > COS_4_DEG) return null;
  const r = Math.min(maxRadius, 0.42 * Math.min(d1, d2));
  return {
    p1: [b[0] + (ax * r) / d1, b[1] + (ay * r) / d1],
    p2: [b[0] + (cx * r) / d2, b[1] + (cy * r) / d2],
  };
}

/**
 * Emit a closed SVG polygon path string with symmetric quadratic Bézier (`Q`)
 * corner rounding on unpinned interior corners. Reversing traversal produces
 * the exact same reversed curve segments, keeping shared borders watertight.
 */
export function roundPolygonPath(rawPts: Pos[], isPinned: (p: Pos) => boolean): string {
  const pts = dedupProjected(rawPts, true);
  const n = pts.length;
  if (n < 3) return "";
  const parts: string[] = [];
  let last = "";
  const pushL = (p: Pos) => {
    const s = fmtPt(p);
    if (s !== last) {
      parts.push(`L${s}`);
      last = s;
    }
  };
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n]!;
    const b = pts[i]!;
    const c = pts[(i + 1) % n]!;
    const rc = roundCorner(a, b, c, isPinned);
    if (i === 0) {
      if (rc) {
        const s1 = fmtPt(rc.p1);
        const sb = fmtPt(b);
        const s2 = fmtPt(rc.p2);
        parts.push(`M${s1}Q${sb} ${s2}`);
        last = s2;
      } else {
        const sb = fmtPt(b);
        parts.push(`M${sb}`);
        last = sb;
      }
      continue;
    }
    if (rc) {
      pushL(rc.p1);
      const sb = fmtPt(b);
      const s2 = fmtPt(rc.p2);
      parts.push(`Q${sb} ${s2}`);
      last = s2;
    } else {
      pushL(b);
    }
  }
  return `${parts.join("")}Z`;
}

/**
 * Emit an open SVG polyline path string with symmetric quadratic Bézier (`Q`)
 * corner rounding on unpinned interior vertices (endpoints stay fixed).
 */
export function roundPolylinePath(rawPts: Pos[], isPinned: (p: Pos) => boolean): string {
  const pts = dedupProjected(rawPts, false);
  const n = pts.length;
  if (n < 2) return "";
  const s0 = fmtPt(pts[0]!);
  const parts: string[] = [`M${s0}`];
  let last = s0;
  const pushL = (p: Pos) => {
    const s = fmtPt(p);
    if (s !== last) {
      parts.push(`L${s}`);
      last = s;
    }
  };
  for (let i = 1; i < n - 1; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const c = pts[i + 1]!;
    const rc = roundCorner(a, b, c, isPinned);
    if (rc) {
      pushL(rc.p1);
      const sb = fmtPt(b);
      const s2 = fmtPt(rc.p2);
      parts.push(`Q${sb} ${s2}`);
      last = s2;
    } else {
      pushL(b);
    }
  }
  pushL(pts[n - 1]!);
  return parts.join("");
}
