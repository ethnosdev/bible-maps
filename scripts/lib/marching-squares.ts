import type { Pos } from "./geom.js";

/**
 * Trace exact boundary loops around all `mask[r * width + c] === 1` cells.
 * Returns GeoJSON MultiPolygon coordinates (`Pos[][][]`): each polygon is `[outerRing, ...holeRings]`.
 * Coordinates are mapped via `(col, row) => [west + col * dx, north - row * dy]`.
 */
export function maskToMultiPolygon(
  mask: Uint8Array,
  width: number,
  height: number,
  west: number,
  north: number,
  dx: number,
  dy: number,
  minCells = 4,
): Pos[][][] {
  const at = (r: number, c: number): number =>
    r >= 0 && r < height && c >= 0 && c < width ? mask[r * width + c]! : 0;

  // Directed boundary edges keeping filled interior on the RIGHT (clockwise in image coords).
  const key = (x: number, y: number) => `${x},${y}`;
  const outEdges = new Map<string, [number, number][]>();
  const addEdge = (x0: number, y0: number, x1: number, y1: number) => {
    const k = key(x0, y0);
    let arr = outEdges.get(k);
    if (!arr) {
      arr = [];
      outEdges.set(k, arr);
    }
    arr.push([x1, y1]);
  };

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (!at(r, c)) continue;
      if (!at(r - 1, c)) addEdge(c, r, c + 1, r); // top
      if (!at(r, c + 1)) addEdge(c + 1, r, c + 1, r + 1); // right
      if (!at(r + 1, c)) addEdge(c + 1, r + 1, c, r + 1); // bottom
      if (!at(r, c - 1)) addEdge(c, r + 1, c, r); // left
    }
  }

  // Stitch edges into closed loops. On saddle vertices (2 outgoing edges), turn right
  // relative to incoming direction so loops never cross.
  const rawLoops: [number, number][][] = [];
  const nextEdge = (
    cx: number,
    cy: number,
    prevDx: number,
    prevDy: number,
  ): [number, number] | undefined => {
    const list = outEdges.get(key(cx, cy));
    if (!list || list.length === 0) return undefined;
    if (list.length === 1) {
      const p = list.pop()!;
      outEdges.delete(key(cx, cy));
      return p;
    }
    // Prefer right turn in image coords (x right, y down): (prevDx, prevDy) -> (-prevDy, prevDx).
    const rightX = -prevDy;
    const rightY = prevDx;
    let pickIdx = 0;
    for (let i = 0; i < list.length; i++) {
      const [nx, ny] = list[i]!;
      if (nx - cx === rightX && ny - cy === rightY) {
        pickIdx = i;
        break;
      }
    }
    const [picked] = list.splice(pickIdx, 1);
    return picked!;
  };

  while (outEdges.size > 0) {
    const firstKey = outEdges.keys().next().value as string;
    const [sx, sy] = firstKey.split(",").map(Number) as [number, number];
    const firstNext = nextEdge(sx, sy, 1, 0);
    if (!firstNext) break;
    const loop: [number, number][] = [[sx, sy]];
    let prevX = sx;
    let prevY = sy;
    let curX = firstNext[0];
    let curY = firstNext[1];
    while (!(curX === sx && curY === sy)) {
      loop.push([curX, curY]);
      const nxt = nextEdge(curX, curY, curX - prevX, curY - prevY);
      if (!nxt) break;
      prevX = curX;
      prevY = curY;
      curX = nxt[0];
      curY = nxt[1];
    }
    if (loop.length >= 4) rawLoops.push(loop);
  }

  // Remove collinear points along horizontal/vertical runs.
  const simplifyCollinear = (pts: [number, number][]): [number, number][] => {
    const out: [number, number][] = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n]!;
      const cur = pts[i]!;
      const next = pts[(i + 1) % n]!;
      const cross = (cur[0] - prev[0]) * (next[1] - cur[1]) - (cur[1] - prev[1]) * (next[0] - cur[0]);
      if (cross !== 0) out.push(cur);
    }
    return out;
  };

  // Signed shoelace area in image coords (positive = clockwise outer ring; negative = hole).
  const signedArea = (pts: [number, number][]): number => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i]!;
      const [x1, y1] = pts[(i + 1) % pts.length]!;
      a += x0 * y1 - x1 * y0;
    }
    return a / 2;
  };

  const pip = (pt: [number, number], ring: [number, number][]): boolean => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!;
      const [xj, yj] = ring[j]!;
      if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  };

  const outers: { grid: [number, number][]; area: number; holes: [number, number][][] }[] = [];
  const holes: { grid: [number, number][]; area: number }[] = [];

  for (const loop of rawLoops) {
    const simp = simplifyCollinear(loop);
    if (simp.length < 4) continue;
    const area = signedArea(simp);
    if (Math.abs(area) < minCells) continue;
    if (area > 0) outers.push({ grid: simp, area, holes: [] });
    else holes.push({ grid: simp, area: Math.abs(area) });
  }

  // Assign each hole to the smallest enclosing outer ring.
  outers.sort((a, b) => a.area - b.area);
  for (const h of holes) {
    const sample = h.grid[0]!;
    for (const o of outers) {
      if (pip(sample, o.grid)) {
        o.holes.push(h.grid);
        break;
      }
    }
  }

  // Convert to GeoJSON [lon, lat] (outer CCW, holes CW; closed rings).
  const toGeo = (ring: [number, number][]): Pos[] => {
    const pts: Pos[] = ring.map(([c, r]) => [
      Number((west + c * dx).toFixed(5)),
      Number((north - r * dy).toFixed(5)),
    ]);
    pts.push(pts[0]!);
    return pts;
  };

  // Largest outer polygons first.
  outers.sort((a, b) => b.area - a.area);
  return outers.map((o) => [toGeo(o.grid), ...o.holes.map(toGeo)]);
}
