import assert from "node:assert/strict";
import test from "node:test";
import { maskToMultiPolygon } from "./marching-squares.js";

test("maskToMultiPolygon traces island outer ring and interior lake hole with exact bounds", () => {
  // 10x10 grid: solid island in rows 2..7, cols 2..7 with a 2x2 lake hole in rows 4..5, cols 4..5.
  const w = 10;
  const h = 10;
  const mask = new Uint8Array(w * h);
  for (let r = 2; r <= 7; r++) {
    for (let c = 2; c <= 7; c++) {
      if ((r === 4 || r === 5) && (c === 4 || c === 5)) continue;
      mask[r * w + c] = 1;
    }
  }

  const polys = maskToMultiPolygon(mask, w, h, 35.0, 33.0, 0.1, 0.1, 4);
  assert.equal(polys.length, 1, "expected 1 polygon");
  assert.equal(polys[0]!.length, 2, "expected 1 outer ring + 1 hole ring");

  const outer = polys[0]![0]!;
  const hole = polys[0]![1]!;
  assert.deepEqual(outer[0], outer[outer.length - 1], "outer ring must be closed");
  assert.deepEqual(hole[0], hole[hole.length - 1], "hole ring must be closed");

  const xs = outer.map(([x]) => x);
  const ys = outer.map(([, y]) => y);
  assert.equal(Math.min(...xs), 35.2);
  assert.equal(Math.max(...xs), 35.8);
  assert.equal(Math.min(...ys), 32.2);
  assert.equal(Math.max(...ys), 32.8);

  const hxs = hole.map(([x]) => x);
  const hys = hole.map(([, y]) => y);
  assert.equal(Math.min(...hxs), 35.4);
  assert.equal(Math.max(...hxs), 35.6);
  assert.equal(Math.min(...hys), 32.4);
  assert.equal(Math.max(...hys), 32.6);
});
