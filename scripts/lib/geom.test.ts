import assert from "node:assert/strict";
import test from "node:test";
import {
  countSegHits,
  createRegionPinner,
  roundPolygonPath,
  roundPolylinePath,
  segmentIntersectsBox,
  smoothLine,
  snapLineToPlaces,
  type Pos,
  type Seg,
} from "./geom.js";

test("snapLineToPlaces snaps exact city stops but ignores waypoints > 0.008 deg away", () => {
  const places: Pos[] = [
    [35.2978, 32.7021], // Nazareth
    [35.5075, 32.8392], // Magdala
    [35.1369, 31.8399], // Emmaus Qubeibeh
  ];
  const coords: Pos[] = [
    [35.34, 32.66],     // Jezreel Valley waypoint (~0.06 deg from Nazareth)
    [35.5075, 32.8392], // Exact Magdala
    [35.10, 31.815],    // Waypoint (~0.044 deg from Emmaus Qubeibeh)
  ];
  const { pts, pinned } = snapLineToPlaces(coords, places);
  assert.deepEqual(pts[0], [35.34, 32.66]);
  assert.equal(pinned.has(0), false);
  assert.deepEqual(pts[1], [35.5075, 32.8392]);
  assert.equal(pinned.has(1), true);
  assert.deepEqual(pts[2], [35.10, 31.815]);
  assert.equal(pinned.has(2), false);
});

test("smoothLine preserves endpoints and pinned city vertices across 2 Chaikin passes", () => {
  const pts: Pos[] = [
    [0, 0],
    [100, 0],
    [100, 100],
    [200, 100],
  ];
  const pinned = new Set([0, 2, 3]);
  const out = smoothLine(pts, pinned, 2);
  assert.deepEqual(out[0], [0, 0]);
  assert.deepEqual(out[out.length - 1], [200, 100]);
  assert.ok(
    out.some(([x, y]) => x === 100 && y === 100),
    "pinned interior vertex [100, 100] must stay exact",
  );
  assert.ok(out.length > pts.length, "unpinned bend should be subdivided");
});

test("segmentIntersectsBox and countSegHits handle crossing, inside, outside, tangent, and axis-aligned segments", () => {
  const box = { x0: 10, y0: 10, x1: 20, y1: 20 };
  const segs: Seg[] = [
    [0, 0, 30, 30],   // diagonal crossing
    [12, 12, 18, 18], // fully inside
    [0, 0, 5, 5],     // outside
    [10, 0, 10, 30],  // vertical tangent on left edge
    [0, 15, 30, 15],  // horizontal crossing
    [25, 0, 25, 30],  // vertical outside
  ];
  assert.equal(segmentIntersectsBox(segs[0]!, box), true);
  assert.equal(segmentIntersectsBox(segs[1]!, box), true);
  assert.equal(segmentIntersectsBox(segs[2]!, box), false);
  assert.equal(segmentIntersectsBox(segs[3]!, box), true);
  assert.equal(segmentIntersectsBox(segs[4]!, box), true);
  assert.equal(segmentIntersectsBox(segs[5]!, box), false);
  assert.equal(countSegHits(segs, box), 4);
});

function parseQuadraticCurves(d: string): { p1: string; ctrl: string; p2: string }[] {
  const curves: { p1: string; ctrl: string; p2: string }[] = [];
  const re = /([MLQ])([^MLQZ]*)/g;
  let cur = "";
  let m: RegExpExecArray | null;
  while ((m = re.exec(d)) !== null) {
    const cmd = m[1]!;
    const arg = m[2]!.trim();
    if (cmd === "M" || cmd === "L") {
      cur = arg;
    } else if (cmd === "Q") {
      const [ctrl, p2] = arg.split(/\s+/);
      curves.push({ p1: cur, ctrl: ctrl!, p2: p2! });
      cur = p2!;
    }
  }
  return curves;
}

test("roundPolylinePath produces identical symmetric Q curves forward and backward", () => {
  const edge: Pos[] = [
    [100, 100],
    [160, 100],
    [180, 150],
    [240, 160],
    [280, 220],
  ];
  const isPinned = () => false;
  const fwd = roundPolylinePath(edge, isPinned);
  const rev = roundPolylinePath([...edge].reverse(), isPinned);
  assert.match(fwd, /^M[\d.,\-]+(?:L[\d.,\-]+|Q[\d.,\-]+ [\d.,\-]+)+$/);
  assert.match(rev, /^M[\d.,\-]+(?:L[\d.,\-]+|Q[\d.,\-]+ [\d.,\-]+)+$/);
  const fwdQ = parseQuadraticCurves(fwd);
  const revQ = parseQuadraticCurves(rev).reverse().map((q) => ({ p1: q.p2, ctrl: q.ctrl, p2: q.p1 }));
  assert.equal(fwdQ.length, 3);
  assert.deepEqual(fwdQ, revQ);
});

test("createRegionPinner pins viewport edges, triple junctions, coastlines, and rivers", () => {
  const ringA: Pos[] = [
    [100, 100],
    [200, 100], // triple junction with ringB & ringC
    [200, 200], // on river segment
    [100, 200], // unpinned corner
  ];
  const ringB: Pos[] = [
    [200, 100],
    [300, 100], // on coastline segment
    [300, 200],
    [200, 200],
  ];
  const ringC: Pos[] = [
    [100, 10],
    [200, 100],
    [300, 100],
    [300, 10],
  ];
  const isPinned = createRegionPinner({
    width: 400,
    height: 300,
    rings: [ringA, ringB, ringC],
    landSegs: [[299.6, 50, 299.6, 150]], // within 0.8 px of (300, 100)
    riverSegs: [[199.5, 190, 199.5, 220]], // within 0.8 px of (200, 200)
  });
  assert.equal(isPinned([200, 100]), true, "triple junction must be pinned");
  assert.equal(isPinned([300, 100]), true, "coastline vertex must be pinned");
  assert.equal(isPinned([200, 200]), true, "river vertex must be pinned");
  assert.equal(isPinned([100, 200]), false, "interior unpinned corner should be rounded");

  const dA = roundPolygonPath(ringA, isPinned);
  assert.match(dA, /^M.*Z$/);
  const curvesA = parseQuadraticCurves(dA);
  // Only (100, 200) and (100, 100) are unpinned on ringA
  assert.deepEqual(
    curvesA.map((q) => q.ctrl),
    ["100,100", "100,200"],
  );
  // Pinned vertices remain verbatim in the path
  assert.ok(dA.includes("L200,100"));
  assert.ok(dA.includes("L200,200"));
});
