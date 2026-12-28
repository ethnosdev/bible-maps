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
