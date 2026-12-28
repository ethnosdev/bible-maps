import assert from "node:assert/strict";
import test from "node:test";
import { countSegHits, segmentIntersectsBox, smoothLine, snapLineToPlaces, type Pos, type Seg } from "./geom.js";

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
