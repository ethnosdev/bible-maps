# Phase 1.8 Production Cartography, High-Res NASA NASADEM Coastlines, Auto-Placer & Print Polish Specification

**Audience:** Implementing engineering agent.  
**Rule of execution:** Execute Work Packages **WP-1 through WP-7** in exact numerical order. Do **not** invent alternative schemas, rename keys, skip Done Checks, or import data from non-CC0 sources. Every algorithm, schema change, color hex, and verification command is specified verbatim below.

---

## 0. Hard Constraints (Non-Negotiable)

1. **100% CC0 / Public Domain Repo Content:** Never import, scrape, or copy geometry, coordinates, or labels from forbidden sources (`OpenBible.info`, `Pleiades`, `Itiner-e`, `OpenStreetMap`, `AWMC`, `unfoldingWord`, `GSHHG`).
   - **Allowed high-res source added in this phase:** **NASA NASADEM** (`NASADEM_HGT` 1-arcsecond / ~30m GeoTIFF tiles, US Government Public Domain, hosted anonymously on OpenTopography S3 `https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be/`).
2. **Zero New NPM Dependencies:** Implement the tiled GeoTIFF reader (`scripts/lib/geotiff.ts`), binary mask polygon tracer (`scripts/lib/marching-squares.ts`), and 300-DPI PNG `pHYs` chunk injector (`scripts/lib/png-dpi.ts`) using Node.js built-ins (`node:zlib`, `Buffer`) only. Do **not** add GDAL, Python dependencies, or new npm packages.
3. **Never Commit Raw GeoTIFFs:** Cache downloaded `.tif` tiles strictly under `.cache/nasadem/` (gitignored via `.cache/`). Only commit the slim, simplified GeoJSON outputs under `data/physical/` and provenance metadata.
4. **File Size Budgets:** Every `dist/bundles/*.bundle.json` MUST remain `< 150 KB` (target `< 60 KB`), and every `dist/svg/**/*.svg` MUST remain `< 200 KB` (target `< 80 KB`).
5. **Cross-Platform Parity:** Every schema or rendering change (`waterline`, midpoint scale bar labels, `importance: 3` water labels, optional `graticuleTicks`) MUST be mirrored identically in Flutter (`packages/flutter_bible_maps/`) and documented in `docs/BUNDLE_FORMAT.md`.
6. **Run the Done Check** at the end of every Work Package before moving to the next one.

---

## 1. WP-1: High-Resolution Public Domain Levant Base Data (NASA NASADEM)

### Problems Being Fixed
1. `nt-palestine` (~1:1,000,000 scale) currently uses Natural Earth 1:10m coastlines (`land-10m.geojson`), which is ~10× too coarse for a regional map—producing a bulbous Mount Carmel headland, wobbly notches between Ptolemais and Tyre, and a missing Tyre peninsula.
2. The Dead Sea southern basin and Lake Hula in `levant-ancient-hydro.geojson` still show visible polygon facets, and the Sea of Galilee can be derived directly from exact 30m NASADEM SWBD-flattened shorelines.
3. Future zoomed-in Levant maps in Phase 2 (`twelve-tribes`, `monarchy`, `exodus`) will reuse this same high-res Public Domain base layer automatically.

### Critical Geographic Invariant (Read Carefully!)
The Jordan Rift Valley (Sea of Galilee at `-212m`, Jordan Valley, Dead Sea at `-414m`) lies **below sea level**.  
**NEVER** classify `elev <= 0` as ocean—that would flood the entire Jordan Valley!  
Instead, classify ocean using a **BFS flood-fill of `elev === 0 || elev === -32768` seeded ONLY from the Mediterranean Sea (west edge of the grid)**. Because the coastal plain and central hills (`elev > 0`) separate the Mediterranean from the Rift Valley, the flood-fill stops cleanly at the true coastline and never enters the Jordan Rift Valley.

### Files to Create / Edit
* **Create:** `scripts/lib/geotiff.ts`
* **Create:** `scripts/lib/marching-squares.ts`
* **Create:** `scripts/fetch-nasadem-levant.ts`
* **Edit:** `package.json` (add `"fetch:levant"` script)
* **Edit:** `scripts/validate.ts` (allow `"nasadem-30m"` source + validate `data/physical/provenance-nasadem.json`)
* **Edit:** `data/physical/levant-ancient-hydro.geojson` (smooth Sea of Galilee from NASADEM + smooth Dead Sea + Lake Hula)
* **Edit:** `SOURCES.md` (document NASADEM tiles, URLs, license, and SHA-256 hashes)
* **Edit:** `maps/nt-palestine.map.json` (switch `land` layer source to `physical/land-levant-pd.geojson` and `smooth_coastline: false`)

### Step 1.1: Create `scripts/lib/geotiff.ts`
Create `scripts/lib/geotiff.ts` with this exact zero-dependency reader for tiled, deflate-compressed (or uncompressed) 16-bit signed integer GeoTIFFs (supports both little-endian `II` and big-endian `MM`, and TIFF Predictor `1` = none or `2` = horizontal differencing):

```ts
import { inflateSync } from "node:zlib";

export interface GeoTiff16 {
  width: number;
  height: number;
  /** Elevation grid in row-major order (row 0 = north edge, col 0 = west edge). */
  data: Int16Array;
  west: number;
  north: number;
  scaleX: number;
  scaleY: number;
  nodata: number;
}

const TYPE_SIZES: Record<number, number> = {
  1: 1, // BYTE
  2: 1, // ASCII
  3: 2, // SHORT
  4: 4, // LONG
  5: 8, // RATIONAL
  6: 1, // SBYTE
  7: 1, // UNDEFINED
  8: 2, // SSHORT
  9: 4, // SLONG
  10: 8, // SRATIONAL
  11: 4, // FLOAT
  12: 8, // DOUBLE
};

/**
 * Minimal, dependency-free reader for 16-bit signed integer GeoTIFFs (tiled or striped,
 * uncompressed or zlib/deflate compression=8, predictor=1 or 2), tailored for NASA NASADEM tiles.
 */
export function parseGeoTiff16(buf: Buffer): GeoTiff16 {
  const byteOrder = buf.toString("ascii", 0, 2);
  const le = byteOrder === "II";
  if (!le && byteOrder !== "MM") {
    throw new Error(`Invalid TIFF byte order: ${byteOrder}`);
  }
  const u16 = (o: number) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
  const u32 = (o: number) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
  const f64 = (o: number) => (le ? buf.readDoubleLE(o) : buf.readDoubleBE(o));
  const i16 = (b: Buffer, o: number) => (le ? b.readInt16LE(o) : b.readInt16BE(o));

  if (u16(2) !== 42) throw new Error("Not a classic TIFF (magic != 42)");
  const ifdOff = u32(4);
  const entryCount = u16(ifdOff);

  const tags = new Map<number, { type: number; count: number; valOff: number }>();
  for (let i = 0; i < entryCount; i++) {
    const off = ifdOff + 2 + i * 12;
    const tag = u16(off);
    const type = u16(off + 2);
    const count = u32(off + 4);
    const byteLen = count * (TYPE_SIZES[type] ?? 1);
    const valOff = byteLen <= 4 ? off + 8 : u32(off + 8);
    tags.set(tag, { type, count, valOff });
  }

  const readNums = (tag: number): number[] => {
    const t = tags.get(tag);
    if (!t) return [];
    const out: number[] = [];
    for (let i = 0; i < t.count; i++) {
      const o = t.valOff + i * (TYPE_SIZES[t.type] ?? 1);
      if (t.type === 3) out.push(u16(o));
      else if (t.type === 4) out.push(u32(o));
      else if (t.type === 12) out.push(f64(o));
      else if (t.type === 1) out.push(buf.readUInt8(o));
      else throw new Error(`Unsupported TIFF tag ${tag} field type ${t.type}`);
    }
    return out;
  };

  const readAscii = (tag: number): string | undefined => {
    const t = tags.get(tag);
    if (!t) return undefined;
    return buf.toString("ascii", t.valOff, t.valOff + t.count).replace(/\0+$/, "");
  };

  const width = readNums(256)[0]!;
  const height = readNums(257)[0]!;
  const bitsPerSample = readNums(258)[0] ?? 16;
  const compression = readNums(259)[0] ?? 1;
  const predictor = readNums(317)[0] ?? 1;
  const pixelScale = readNums(33550);
  const tiepoint = readNums(33922);
  const nodataStr = readAscii(42113);
  const nodata = nodataStr !== undefined && nodataStr !== "" ? Number(nodataStr) : -32768;

  if (bitsPerSample !== 16) throw new Error(`Expected 16-bit GeoTIFF, got ${bitsPerSample}-bit`);
  if (compression !== 1 && compression !== 8 && compression !== 32946) {
    throw new Error(`Unsupported TIFF compression: ${compression}`);
  }
  if (predictor !== 1 && predictor !== 2) {
    throw new Error(`Unsupported TIFF predictor: ${predictor}`);
  }

  const data = new Int16Array(width * height);
  const decodeChunk = (raw: Buffer): Buffer =>
    compression === 1 ? raw : inflateSync(raw);

  const applyRowPredictor = (chunk: Buffer, chunkW: number, chunkH: number): Int16Array => {
    const vals = new Int16Array(chunkW * chunkH);
    for (let r = 0; r < chunkH; r++) {
      let acc = 0;
      for (let c = 0; c < chunkW; c++) {
        const idx = r * chunkW + c;
        const v = i16(chunk, idx * 2);
        if (predictor === 2) {
          acc = ((acc + v) << 16) >> 16;
          vals[idx] = acc;
        } else {
          vals[idx] = v;
        }
      }
    }
    return vals;
  };

  const tileW = readNums(322)[0];
  const tileH = readNums(323)[0];
  if (tileW && tileH) {
    const offsets = readNums(324);
    const counts = readNums(325);
    const tilesAcross = Math.ceil(width / tileW);
    for (let ti = 0; ti < offsets.length; ti++) {
      const tx = (ti % tilesAcross) * tileW;
      const ty = Math.floor(ti / tilesAcross) * tileH;
      const raw = buf.subarray(offsets[ti]!, offsets[ti]! + counts[ti]!);
      const vals = applyRowPredictor(decodeChunk(raw), tileW, tileH);
      const maxR = Math.min(tileH, height - ty);
      const maxC = Math.min(tileW, width - tx);
      for (let r = 0; r < maxR; r++) {
        const dstOff = (ty + r) * width + tx;
        const srcOff = r * tileW;
        for (let c = 0; c < maxC; c++) data[dstOff + c] = vals[srcOff + c]!;
      }
    }
  } else {
    const rowsPerStrip = readNums(278)[0] ?? height;
    const offsets = readNums(273);
    const counts = readNums(279);
    for (let si = 0; si < offsets.length; si++) {
      const sy = si * rowsPerStrip;
      const h = Math.min(rowsPerStrip, height - sy);
      const raw = buf.subarray(offsets[si]!, offsets[si]! + counts[si]!);
      const vals = applyRowPredictor(decodeChunk(raw), width, h);
      data.set(vals, sy * width);
    }
  }

  return {
    width,
    height,
    data,
    west: tiepoint[3] ?? 0,
    north: tiepoint[4] ?? 0,
    scaleX: pixelScale[0] ?? 1 / 3600,
    scaleY: pixelScale[1] ?? 1 / 3600,
    nodata,
  };
}
```

### Step 1.2: Create `scripts/lib/marching-squares.ts`
Create `scripts/lib/marching-squares.ts` to extract clean, non-self-intersecting closed polygon rings from any binary `Uint8Array` grid mask (with outer rings + holes properly grouped into GeoJSON `MultiPolygon` coordinates):

```ts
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
```

### Step 1.3: Create `scripts/fetch-nasadem-levant.ts`
Create `scripts/fetch-nasadem-levant.ts` to download the Levant NASADEM tiles (`lat 30..34, lon 33..36` -> covers `33.0°E–37.0°E, 30.0°N–35.0°N`), extract the exact Mediterranean coastline via west-edge BFS flood-fill, extract the exact Sea of Galilee polygon, simplify with `mapshaper`, write `data/physical/land-levant-pd.geojson`, update `lake_sea_of_galilee` inside `data/physical/levant-ancient-hydro.geojson`, and write `data/physical/provenance-nasadem.json`:

```ts
/**
 * Downloads 1-arcsecond (~30m) NASA NASADEM GeoTIFF tiles (US Government Public Domain)
 * from OpenTopography's anonymous public S3 bucket for the Levant region (33°E–37°E, 30°N–35°N),
 * extracts crisp ~1:250k coastline and Sea of Galilee vector polygons without GDAL,
 * and writes:
 *   - data/physical/land-levant-pd.geojson
 *   - data/physical/provenance-nasadem.json
 *   - updates `lake_sea_of_galilee` in data/physical/levant-ancient-hydro.geojson
 *
 * Raw tiles are cached in .cache/nasadem/ (gitignored).
 * Usage: npm run fetch:levant
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mapshaper from "mapshaper";
import { parseGeoTiff16 } from "./lib/geotiff.js";
import { maskToMultiPolygon } from "./lib/marching-squares.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE_DIR = path.join(ROOT, ".cache", "nasadem");
const OUT_DIR = path.join(ROOT, "data", "physical");

const BASE_URL = "https://opentopography.s3.sdsc.edu/raster/NASADEM/NASADEM_be";
const SOURCE_TAG = "nasadem-30m";

/** Levant tile grid: integer SW corners of 1°×1° tiles -> covers 33°E..37°E, 30°N..35°N. */
const WEST_DEG = 33;
const EAST_DEG = 37;
const SOUTH_DEG = 30;
const NORTH_DEG = 35;

/** Downsample factor from 3600 px/deg (~30m) -> 900 px/deg (~120m). */
const STEP = 4;
const PX_PER_DEG = 3600 / STEP; // 900
const GRID_W = (EAST_DEG - WEST_DEG) * PX_PER_DEG;
const GRID_H = (NORTH_DEG - SOUTH_DEG) * PX_PER_DEG;

function tileName(lat: number, lon: number): string {
  const ns = lat >= 0 ? "n" : "s";
  const ew = lon >= 0 ? "e" : "w";
  return `NASADEM_HGT_${ns}${String(Math.abs(lat)).padStart(2, "0")}${ew}${String(Math.abs(lon)).padStart(3, "0")}.tif`;
}

async function fetchTile(lat: number, lon: number): Promise<{ file: string; url: string; sha256: string } | null> {
  const fname = tileName(lat, lon);
  const url = `${BASE_URL}/${fname}`;
  const file = path.join(CACHE_DIR, fname);
  const missMarker = path.join(CACHE_DIR, `${fname}.ocean`);
  if (existsSync(missMarker)) return null;

  if (!existsSync(file)) {
    console.log(`Downloading ${url}`);
    const res = await fetch(url);
    if (res.status === 404) {
      // Pure-ocean 1° tiles are omitted from NASADEM by design.
      await writeFile(missMarker, "404 pure-ocean tile\n");
      return null;
    }
    if (!res.ok) throw new Error(`Failed to download ${url}: HTTP ${res.status}`);
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
  } else {
    console.log(`Using cached ${path.relative(ROOT, file)}`);
  }
  const buf = await readFile(file);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  return { file, url, sha256 };
}

function bfsFlood(
  grid: Int16Array,
  w: number,
  h: number,
  seeds: [number, number][],
  predicate: (val: number) => boolean,
): Uint8Array {
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  for (const [r, c] of seeds) {
    if (r < 0 || r >= h || c < 0 || c >= w) continue;
    const idx = r * w + c;
    if (!visited[idx] && predicate(grid[idx]!)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  }
  while (head < tail) {
    const idx = queue[head++]!;
    const r = Math.floor(idx / w);
    const c = idx - r * w;
    if (r > 0) {
      const n = idx - w;
      if (!visited[n] && predicate(grid[n]!)) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (r + 1 < h) {
      const n = idx + w;
      if (!visited[n] && predicate(grid[n]!)) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (c > 0) {
      const n = idx - 1;
      if (!visited[n] && predicate(grid[n]!)) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (c + 1 < w) {
      const n = idx + 1;
      if (!visited[n] && predicate(grid[n]!)) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
  }
  return visited;
}

async function simplifyGeoJson(fc: unknown, intervalMeters: number): Promise<any> {
  const out = await mapshaper.applyCommands(
    `-i in.json -simplify visvalingam interval=${intervalMeters} keep-shapes -clean -o out.json format=geojson precision=0.0001`,
    { "in.json": JSON.stringify(fc) },
  );
  const txt = typeof out["out.json"] === "string" ? out["out.json"] : Buffer.from(out["out.json"]!).toString("utf8");
  return JSON.parse(txt);
}

async function main(): Promise<void> {
  await mkdir(CACHE_DIR, { recursive: true });
  await mkdir(OUT_DIR, { recursive: true });

  // Unified elevation grid initialized to 0 (sea level).
  const elev = new Int16Array(GRID_W * GRID_H);
  const tileProv: { tile: string; url: string; sha256: string }[] = [];

  for (let lat = SOUTH_DEG; lat < NORTH_DEG; lat++) {
    for (let lon = WEST_DEG; lon < EAST_DEG; lon++) {
      const info = await fetchTile(lat, lon);
      if (!info) continue;
      tileProv.push({ tile: path.basename(info.file), url: info.url, sha256: info.sha256 });
      const tiff = parseGeoTiff16(await readFile(info.file));
      const baseCol = (lon - WEST_DEG) * PX_PER_DEG;
      const baseRow = (NORTH_DEG - (lat + 1)) * PX_PER_DEG;
      for (let r = 0; r < PX_PER_DEG; r++) {
        const srcRow = r * STEP;
        const dstRowOff = (baseRow + r) * GRID_W + baseCol;
        const srcRowOff = srcRow * tiff.width;
        for (let c = 0; c < PX_PER_DEG; c++) {
          const v = tiff.data[srcRowOff + c * STEP]!;
          elev[dstRowOff + c] = v === tiff.nodata ? 0 : v;
        }
      }
    }
  }

  // 1) Mediterranean Sea mask: flood-fill elev === 0 strictly from the west edge (lon = 33°E)
  //    and north-west ocean corner so the below-sea-level Jordan Rift Valley is NEVER flooded.
  const oceanSeeds: [number, number][] = [];
  for (let r = 0; r < GRID_H; r++) oceanSeeds.push([r, 0]);
  for (let c = 0; c < PX_PER_DEG * 2; c++) oceanSeeds.push([0, c]);
  const isOcean = bfsFlood(elev, GRID_W, GRID_H, oceanSeeds, (v) => v === 0);

  // Invert ocean -> land mask.
  const isLand = new Uint8Array(GRID_W * GRID_H);
  for (let i = 0; i < isLand.length; i++) isLand[i] = isOcean[i] ? 0 : 1;

  const degPerPx = 1 / PX_PER_DEG;
  const landCoords = maskToMultiPolygon(isLand, GRID_W, GRID_H, WEST_DEG, NORTH_DEG, degPerPx, degPerPx, 16);
  const rawLandFc = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "MultiPolygon", coordinates: landCoords },
        properties: { id: "land_levant", name: "Levant Land", source: SOURCE_TAG },
      },
    ],
  };

  // Simplify to ~250m vertex spacing (crisp Mount Carmel, Haifa Bay, Tyre, Gaza; tiny file size).
  const slimLandFc = await simplifyGeoJson(rawLandFc, 250);
  const landOutPath = path.join(OUT_DIR, "land-levant-pd.geojson");
  await writeFile(landOutPath, JSON.stringify(slimLandFc) + "\n");
  const landKb = (Buffer.byteLength(JSON.stringify(slimLandFc)) / 1024).toFixed(1);
  console.log(`Wrote data/physical/land-levant-pd.geojson (${landKb} KB)`);

  // 2) Sea of Galilee exact SWBD-flattened shoreline from NASADEM (seed at 35.58°E, 32.82°N).
  const galSeedC = Math.round((35.58 - WEST_DEG) * PX_PER_DEG);
  const galSeedR = Math.round((NORTH_DEG - 32.82) * PX_PER_DEG);
  const galElev = elev[galSeedR * GRID_W + galSeedC]!;
  console.log(`Sea of Galilee seed elevation: ${galElev} m`);
  const isGalilee = bfsFlood(elev, GRID_W, GRID_H, [[galSeedR, galSeedC]], (v) => Math.abs(v - galElev) <= 1);
  const galCoords = maskToMultiPolygon(isGalilee, GRID_W, GRID_H, WEST_DEG, NORTH_DEG, degPerPx, degPerPx, 16);
  if (galCoords.length === 0) throw new Error("Failed to extract Sea of Galilee from NASADEM");
  const rawGalFc = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "Polygon", coordinates: galCoords[0]! },
        properties: { id: "lake_sea_of_galilee", name: "Sea of Galilee", layer_kind: "lake", source: SOURCE_TAG },
      },
    ],
  };
  const slimGalFc = await simplifyGeoJson(rawGalFc, 200);
  const newGalFeature = slimGalFc.features[0]!;

  // Patch lake_sea_of_galilee in data/physical/levant-ancient-hydro.geojson.
  const hydroPath = path.join(OUT_DIR, "levant-ancient-hydro.geojson");
  const hydro = JSON.parse(await readFile(hydroPath, "utf8")) as { type: string; features: any[] };
  hydro.features = hydro.features.map((f) =>
    f.properties?.id === "lake_sea_of_galilee" ? newGalFeature : f,
  );
  await writeFile(hydroPath, JSON.stringify(hydro, null, 2) + "\n");
  console.log("Updated lake_sea_of_galilee in data/physical/levant-ancient-hydro.geojson from NASADEM");

  // 3) Write machine-readable provenance ledger for NASADEM tiles.
  const prov = {
    output: "data/physical/land-levant-pd.geojson",
    dataset: "NASA NASADEM_HGT v001 (OpenTopography S3 mirror)",
    license: "Public Domain (US Government / NASA)",
    bbox: [WEST_DEG, SOUTH_DEG, EAST_DEG, NORTH_DEG],
    tiles: tileProv,
  };
  await writeFile(path.join(OUT_DIR, "provenance-nasadem.json"), JSON.stringify(prov, null, 2) + "\n");
  console.log(`Wrote data/physical/provenance-nasadem.json (${tileProv.length} tiles)`);
  console.log("\n--- Paste/verify this table in SOURCES.md ---");
  for (const t of tileProv) {
    console.log(`| \`${t.tile}\` | <${t.url}> | \`${t.sha256}\` |`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

### Step 1.4: Add `"fetch:levant"` to `package.json`
In `package.json` under `"scripts"`, add directly after `"fetch:physical"`:
```json
"fetch:levant": "tsx scripts/fetch-nasadem-levant.ts",
```

### Step 1.5: Smooth `lake_dead_sea` (Lisan Peninsula + Southern Basin) and `lake_hula` in `data/physical/levant-ancient-hydro.geojson`
Update `lake_dead_sea` and `lake_hula` coordinates in `data/physical/levant-ancient-hydro.geojson` (leaving all rivers intact; `lake_sea_of_galilee` will be overwritten by `npm run fetch:levant`):
- Refine the southern basin and Lisan peninsula of `lake_dead_sea` with smoothly interpolated vertices (every ~0.015° along curves, rounding the hook at the Lisan peninsula and the southern shore curve so zero flat polygon facets show at 300 DPI).
- Add 6 intermediate vertices to `lake_hula` so it reads as an organic marshy teardrop lake rather than an 8-sided diamond:
  ```json
  [[
    [35.605, 33.093], [35.613, 33.091], [35.620, 33.085], [35.625, 33.076],
    [35.626, 33.066], [35.623, 33.056], [35.617, 33.048], [35.610, 33.046],
    [35.603, 33.050], [35.599, 33.059], [35.597, 33.069], [35.598, 33.080],
    [35.601, 33.089], [35.605, 33.093]
  ]]
  ```

### Step 1.6: Update `scripts/validate.ts` & `SOURCES.md`
1. In `scripts/validate.ts`:
   - Add `"nasadem-30m"` to `SOURCE_ALLOWLIST`.
   - Add a `NasademProvenance` Zod schema matching `data/physical/provenance-nasadem.json`:
     ```ts
     const NasademProvenance = z.object({
       output: z.string(),
       dataset: z.string(),
       license: z.string(),
       bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
       tiles: z.array(
         z.object({
           tile: z.string(),
           url: z.string().url(),
           sha256: z.string().regex(/^[0-9a-f]{64}$/),
         }),
       ).min(1),
     });
     ```
   - In `checkProvenance()`, if `data/physical/provenance-nasadem.json` exists, parse it with `NasademProvenance`, add `path.resolve(ROOT, nasadem.output)` to `trackedOutputs`, assert the output file exists, and assert every tile `url` and `sha256` is documented in `SOURCES.md`.
2. Run `npm run fetch:levant` (outside sandbox if network access is required for OpenTopography S3), copy the printed tile table into a new `## NASA NASADEM 30m (Public Domain)` section in `SOURCES.md`, and run `npm run fetch:physical`.
3. In `maps/nt-palestine.map.json`:
   - Change the `land` layer's `"source"` from `"physical/land-10m.geojson"` to `"physical/land-levant-pd.geojson"`.
   - Change `"smooth_coastline": true` to `"smooth_coastline": false` (NASADEM at 250m simplification is already naturally crisp and does not need Chaikin blobbing).

### Done Check (WP-1)
Run:
```sh
npm run fetch:levant
npm run fetch:physical
npm run validate
```
Also verify with a quick Node check that:
- `data/physical/land-levant-pd.geojson` is `< 60 KB`
- Zero settlements in `data/places.geojson` fall inside water against `land-levant-pd.geojson` + `lakes-ancient.geojson`
- Every vertex of `coastal_road_north` in `data/eras/nt-palestine/roads.geojson` sits strictly on land (if any vertex grazes the new crisp coastline—e.g. near Tyre, Sidon, Ptolemais, or Mount Carmel—nudge that waypoint `0.015°` east inland in `roads.geojson` until 100% on land!).

---

## 2. WP-2: Smarter Auto-Placer, River/Coastline Obstacle Avoidance & Scale Bar Intervals (Applies to ALL Future Maps)

### Problems Being Fixed
1. `scripts/build-bundles.ts` only passes `roadSegs` into the auto-placer (`roadHits * 25`) and completely ignores **rivers** and **coastlines**, forcing ~37 manual `labelOverrides` on `nt-palestine` and still leaving labels crossing roads and rivers.
2. `build-bundles.ts` has no diagnostic reporting for labels crossing roads or rivers.
3. The imperial scale bar selects `25 mi`, which creates an awkward unlabeled half-tick at `12.5 mi` instead of clean divisible intervals (`0 — 15 — 30 mi`).

### Files to Edit
* `scripts/lib/geom.ts`
* `scripts/build-bundles.ts`

### Step 2.1: Add `segmentIntersectsBox` to `scripts/lib/geom.ts`
Export these exact pure helpers in `scripts/lib/geom.ts` (Liang-Barsky exact segment-vs-AABB intersection — faster and more accurate than 3px stepping):

```ts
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
```

### Step 2.2: Upgrade Obstacle Avoidance, Line-Crossing Diagnostics, Scale Bar & Graticule Ticks in `scripts/build-bundles.ts`
Make these exact changes in `scripts/build-bundles.ts`:

1. Import `countSegHits, type Seg` from `./lib/geom.js`.
2. **Collect `riverSegs` and `coastSegs` alongside `roadSegs`:**
   - Extract `coastSegs: Seg[]` from `landFc` rings (and `lakeFc` rings), skipping any segment whose both endpoints lie outside `[2, W - 2] × [2, H - 2]` (clip-box edges).
   - Extract `riverSegs: Seg[]` from the `rivers` layer (clipped & projected).
   - Replace `roadHits(box)` with `countSegHits(roadSegs, box)`, plus `riverHits = (box) => countSegHits(riverSegs, box)` and `coastHits = (box) => countSegHits(coastSegs, box)`.
3. **Strengthen linear-obstacle penalties in the auto-placer:**
   - For fixed (region/water) labels:
     ```ts
     score += roadHits(box) * (isRegion ? 140 : 60);
     score += riverHits(box) * (isRegion ? 180 : 40);
     if (isRegion) score += coastHits(box) * 220;
     ```
   - For point labels:
     ```ts
     const score =
       hits * 1000 +
       waterFraction(box) * 600 +
       coastHits(box) * 200 +
       riverHits(box) * 220 +
       roadHits(box) * 140 +
       idx * 4;
     ```
4. **Add Line-Crossing Audit (diagnostic log, non-fatal):**
   - After step 3 (point placement), loop over active `pointItems` + `fixedLabels` (excluding `jordan_river` and `dead_sea` water labels which intentionally sit on water/rivers) and count `roadCrossings` and `riverCrossings` across their placed `box` (shrunk by 1px inward to avoid false positives at endpoint tangents).
   - Log them in the build summary:
     ```ts
     console.log(
       `  line crossings (diagnostic): roads=${roadCrossingIds.length} [${roadCrossingIds.join(", ")}]; rivers=${riverCrossingIds.length} [${riverCrossingIds.join(", ")}]`,
     );
     ```
5. **Pass `importance` onto `LabelFeature`** (for `water_label` features like tributaries with `importance: 3`):
   - When assembling `label` layer features, include `if (it.importance !== 1) o.importance = it.importance;` (or always include `importance: it.importance` when `p.importance` is defined).
6. **Upgrade imperial scale bar choices** (clean divisible intervals):
   - Change `const mi = pick([5, 10, 20, 25, 50, 100], 1609.344);` to:
     ```ts
     const mi = pick([5, 10, 20, 30, 50, 100], 1609.344);
     ```
   - Note: `30 mi` has clean midpoint `15 mi`; `50 km` has clean midpoint `25 km`.
7. **Compute neatline `graticuleTicks`** (projected exact latitude/longitude tick positions along the `frame` neatline, ~200 bytes in the bundle):
   - Choose a clean degree step (`1°` if span `<= 6°`, `2°` if `<= 15°`, `5°` otherwise).
   - For each integer latitude `lat` strictly inside `(vs, vn)`: binary-search along `x = 0` (left edge) and `x = W` (right edge) for the `y` where `projection.invert!([x, y])![1] === lat`; if `y` is safely clear of corners (`y > 60 && y < H - 60`), emit `{ edge: "left", pos: num1(y), label: `${Math.abs(lat)}°${lat >= 0 ? "N" : "S"}` }` (and `"right"`).
   - For each integer longitude `lon` strictly inside `(vw, ve)`: binary-search along `y = 0` (top) and `y = H` (bottom) for `x`; if `x > 60 && x < W - 60`, emit `{ edge: "top", pos: num1(x), label: `${Math.abs(lon)}°${lon >= 0 ? "E" : "W"}` }` (and `"bottom"`).
   - Attach `graticuleTicks` to `bundle.furniture`.

### Done Check (WP-2)
* Wait until WP-3 updates `schemas.ts` for `LabelFeature.importance` and `furniture.graticuleTicks`, OR apply Step 3.1 (`schemas.ts`) right alongside WP-2 so `npm run typecheck` stays green at every step!
* Run `npm run typecheck && npm run build` — MUST exit `0` and print the new `line crossings (diagnostic)` summary.

---

## 3. WP-3: Theme Overhaul (`print-bw` Redesign, Coastal Water-Lining, Palette Separation) & Schema Updates

### Problems Being Fixed
1. `print-bw` has low water-vs-land contrast (`#cfcfcf` water vs `#dedede` Perea), pure-white cutouts on Judea/Phoenicia, and heavy black rivers (`2.2px #111111`) that look like railways/borders.
2. All 4 themes lack coastal water-lining (shoreline glow), making land/sea transitions feel flatter than published atlases.
3. In `print-color`/`app-light`, Galilee and Perea use nearly identical yellows; in `app-dark`, Gaulanitis/Decapolis/Perea blur together and bright white strokes on mountain triangles glare slightly.

### Files to Edit
* `scripts/lib/schemas.ts`
* `themes/print-bw.json`
* `themes/print-color.json`
* `themes/app-light.json`
* `themes/app-dark.json`

### Step 3.1: Update `scripts/lib/schemas.ts`
1. In `Theme`, add optional `waterline` right after `lakes`:
   ```ts
   waterline: z
     .object({
       stroke: z.string(),
       width: z.number().positive(),
       opacity: z.number().min(0).max(1),
     })
     .optional(),
   ```
2. In `LabelFeature`, add optional `importance`:
   ```ts
   importance: z.number().int().min(1).max(3).optional(),
   ```
3. In `Bundle.shape.furniture`, add optional `graticuleTicks`:
   ```ts
   graticuleTicks: z
     .array(
       z.object({
         edge: z.enum(["top", "bottom", "left", "right"]),
         pos: z.number(),
         label: z.string(),
       }),
     )
     .optional(),
   ```

### Step 3.2: Replace `themes/print-bw.json`
Photocopy-safe grayscale hierarchy: **medium-gray water (`#d2d2d2`) + soft coastal water-lining**, **crisp white/ultra-light land regions (`#f3f3f3`–`#ffffff`)**, **distinct dark-charcoal rivers (`1.8px #262626`)**, **noticeably lighter/finer roads (`1.0px #707070`)**, and **subtle dotted region borders (`0.8px #666666`, `"2 3"`)**:

```json
{
  "id": "print-bw",
  "name": "Print Black & White",
  "print": true,
  "fontFamily": "'Noto Serif', 'Noto Serif Hebrew', 'Noto Naskh Arabic', serif",
  "background": "#d2d2d2",
  "land": { "fill": "#ffffff", "stroke": "#1a1a1a", "strokeWidth": 1.0 },
  "lakes": { "fill": "#d2d2d2", "stroke": "#1a1a1a", "strokeWidth": 0.95 },
  "waterline": { "stroke": "#9c9c9c", "width": 6, "opacity": 0.45 },
  "rivers": { "stroke": "#262626", "strokeWidth": 1.8, "tributaryWidth": 1.0 },
  "regions": {
    "fills": ["#f7f7f7", "#fefefe", "#f2f2f2", "#fafafa", "#f4f4f4", "#fbfbfb", "#f3f3f3", "#f8f8f8", "#f1f1f1", "#f6f6f6"],
    "opacity": 1.0,
    "stroke": "#666666",
    "strokeWidth": 0.8,
    "strokeDash": "2 3"
  },
  "modernBorders": { "stroke": "#000000", "strokeWidth": 0.9, "dash": "1 3 6 3" },
  "roads": { "stroke": "#707070", "strokeWidth": 1.0, "dash": null, "uncertainDash": "4.5 3" },
  "routeColors": {
    "journey_1": "#000000",
    "journey_2": "#333333",
    "journey_3": "#1a1a1a",
    "voyage_rome": "#444444"
  },
  "marker": { "fill": "#000000", "stroke": "#ffffff", "strokeWidth": 1.2, "hollowFill": "#ffffff", "hollowStroke": "#000000" },
  "mountain": { "fill": "#4a4a4a", "stroke": "#000000" },
  "label": { "fill": "#000000", "halo": "#ffffff", "haloWidth": 3.0 },
  "regionLabel": { "fill": "#222222", "opacity": 0.85, "letterSpacing": 3.5, "uppercase": true },
  "waterLabel": { "fill": "#111111" },
  "ui": { "text": "#000000", "panel": "#ffffff", "panelStroke": "#222222", "panelOpacity": 1 },
  "frame": { "stroke": "#111111", "strokeWidth": 1.5, "inset": 8 }
}
```

### Step 3.3: Update `themes/print-color.json`, `themes/app-light.json`, `themes/app-dark.json`
Apply these exact refinements:
1. **`themes/print-color.json`**:
   - Add `"waterline": { "stroke": "#79aed0", "width": 7, "opacity": 0.32 },` immediately after `"lakes"`.
   - Change `regions.fills[7]` (Perea) from `"#ded288"` to `"#d9b779"` (warmer honey-ochre, distinct from Galilee yellow `#f2cf7e` and Decapolis sage `#b2c9b4`).
2. **`themes/app-light.json`**:
   - Add `"waterline": { "stroke": "#8ab9d6", "width": 7, "opacity": 0.30 },` immediately after `"lakes"`.
   - Change `regions.fills[7]` (Perea) from `"#e2da9d"` to `"#dec28c"`.
3. **`themes/app-dark.json`**:
   - Add `"waterline": { "stroke": "#2e5573", "width": 7, "opacity": 0.45 },` immediately after `"lakes"`.
   - Update `regions.fills` indices `2`, `7`, `8` for better dark-mode separation:
     - `[2]` (Gaulanitis): `"#5b7a52"`
     - `[7]` (Perea): `"#8f7443"`
     - `[8]` (Decapolis): `"#466c6b"` (subtle teal-slate, distinct from olive Gaulanitis and warm Perea)
   - Soften `"mountain"` from `{ "fill": "#b79a73", "stroke": "#e8edf3" }` to `{ "fill": "#a88b64", "stroke": "#221b12" }` (eliminates white outline glare on dark land).

### Done Check (WP-3)
Run `npm run typecheck && npm run validate` — MUST exit `0`.

---

## 4. WP-4: Renderer Upgrades & 300-DPI PNG Metadata (`scripts/lib/render.ts`, `scripts/lib/png-dpi.ts`, `scripts/export-print.ts`)

### Files to Create / Edit
* **Create:** `scripts/lib/png-dpi.ts`
* **Edit:** `scripts/lib/render.ts`
* **Edit:** `scripts/export-print.ts`

### Step 4.1: Create `scripts/lib/png-dpi.ts`
Create `scripts/lib/png-dpi.ts` to inject a spec-compliant PNG `pHYs` chunk right after `IHDR` (offset 33) so print layout tools import every PNG at exact 300 DPI (`8×10 in` instead of `25×31 in`):

```ts
const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Inject (or replace) a PNG `pHYs` chunk encoding `dpi` pixels-per-inch in metric units
 * (pixels per meter = round(dpi / 0.0254)).
 */
export function injectPngDpi(png: Buffer, dpi = 300): Buffer {
  if (png.length < 33 || !png.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error("Input is not a valid PNG buffer");
  }
  const ppm = Math.round(dpi / 0.0254);
  const typeAndData = Buffer.alloc(4 + 9);
  typeAndData.write("pHYs", 0, "ascii");
  typeAndData.writeUInt32BE(ppm, 4); // pixels per unit, X
  typeAndData.writeUInt32BE(ppm, 8); // pixels per unit, Y
  typeAndData.writeUInt8(1, 12); // unit = meter

  const chunk = Buffer.alloc(4 + typeAndData.length + 4);
  chunk.writeUInt32BE(9, 0);
  typeAndData.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(typeAndData), 4 + typeAndData.length);

  // Strip any existing pHYs chunk and insert immediately after IHDR (chunk 0).
  const parts: Buffer[] = [png.subarray(0, 8)];
  let pos = 8;
  let inserted = false;
  while (pos + 12 <= png.length) {
    const len = png.readUInt32BE(pos);
    const total = 12 + len;
    const type = png.toString("ascii", pos + 4, pos + 8);
    if (type !== "pHYs") {
      parts.push(png.subarray(pos, pos + total));
    }
    if (type === "IHDR" && !inserted) {
      parts.push(chunk);
      inserted = true;
    }
    pos += total;
  }
  return Buffer.concat(parts);
}
```

### Step 4.2: Wire `injectPngDpi` into `scripts/export-print.ts`
1. Import `{ injectPngDpi }` from `./lib/png-dpi.js`.
2. Replace the `page.screenshot({ path: ... })` call with buffer capture + `injectPngDpi(raw, DPI)` + `writeFile(...)`:
   ```ts
   if (!formatFilter || formatFilter === "png") {
     const rawPng = await page.screenshot({
       type: "png",
       clip: { x: 0, y: 0, width: px.w, height: px.h },
     });
     await writeFile(path.join(pngDir, `${base}.png`), injectPngDpi(rawPng, DPI));
   }
   ```

### Step 4.3: Update `scripts/lib/render.ts`
Make these four clean, theme-driven upgrades in `scripts/lib/render.ts`:

1. **Vector Coastal Water-Lining (zero extra geometry):**
   In `layer.kind === "polygon"` when `layer.id === "land"`:
   - If `theme.waterline` is set, emit a first pass of `<path d="${f.d}" fill="none" stroke="${theme.waterline.stroke}" stroke-width="${theme.waterline.width * 2}" stroke-opacity="${theme.waterline.opacity}" stroke-linejoin="round"/>` BEFORE the filled land paths. Because the opaque `land` fill paints immediately on top, the inner half of the stroke is masked cleanly and only the outer `theme.waterline.width` coastal glow shows in the water!
2. **Tributary / Secondary Water Label Sizing:**
   In `layer.kind === "label"`:
   - When `!isRegion`, compute `const size = f.importance === 3 ? Number((ty.water * 0.8).toFixed(1)) : ty.water;` (e.g., `10.8px` for Yarmuk, Jabbok, Arnon, Lake Hula vs `13.5px` for Sea of Galilee, Dead Sea, Jordan River).
3. **Scale Bar Midpoint Label:**
   In `furniture()`, update `bar(...)` so whenever `value % 2 === 0`, the midpoint tick displays `value / 2` (e.g., `0 — 25 — 50 km` and `0 — 15 — 30 mi`):
   ```ts
   const bar = (y: number, len: number, value: number, unit: string): string => {
     const x = sb.x;
     const midLabel = value % 2 === 0 ? text(String(value / 2), x + len / 2, y + 14, "center", 11, haloAttrs(ui.text)) : "";
     return (
       `<path d="M${x},${y - 5} L${x},${y} L${x + len},${y} L${x + len},${y - 5} M${x + len / 2},${y - 4} L${x + len / 2},${y}" fill="none" stroke="${ui.text}" stroke-width="1.6" stroke-linejoin="miter"/>` +
       text("0", x, y + 14, "center", 11, haloAttrs(ui.text)) +
       midLabel +
       text(`${value} ${unit}`, x + len, y + 14, "center", 11, haloAttrs(ui.text))
     );
   };
   ```
4. **Neatline Graticule Ticks (print themes only, optional):**
   In `furniture()`, right after drawing `#map-frame`, if `theme.frame && theme.print && f.graticuleTicks?.length`:
   - Draw a crisp 4.5px inward tick at each `t.pos` along the frame inset edge and a subtle `8.5px` label (`fill="${theme.frame.stroke}"`, `fill-opacity="0.75"`, with soft halo) tucked cleanly just inside the frame (`inset + 7`), skipping any tick whose position would overlap the title, north arrow, scale bar, or legend box!

### Done Check (WP-4)
Run `npm run typecheck && npm run build && npm run export:print -- --map nt-palestine --theme print-color --lang en --format png` and verify:
```sh
python3 -c 'from PIL import Image; dpi = Image.open("dist/png/nt-palestine/print-color.en.png").info.get("dpi"); print("DPI:", dpi); assert dpi and round(dpi[0]) == 300'
```
MUST print `DPI: (300.0..., 300.0...)` and exit `0`.

---

## 5. WP-5: `nt-palestine` Cartographic Refinement (Roads, Tributary Labels, Nabatea Extent, RTL Centering & Label Cleanup)

### Problems Being Fixed
1. `Joppa–Lydda–Emmaus–Jerusalem`, `Joppa–Antipatris`, and `Jerusalem–Jericho` read as ruler-straight chords.
2. Major biblical tributaries (`Yarmuk`, `Jabbok`, `Arnon`) and `Lake Hula` are drawn without labels.
3. `nabatea` in `regions.geojson` extends west all the way to the Mediterranean coast below Gaza (`33.4°E`), tinting the southwest Sinai/Negev desert as Nabatea.
4. `bethany` (`importance: 2`, r=4) crowds `jerusalem` (`importance: 1`, r=5) into a fused double-dot.
5. `sea_of_galilee` uses `"anchor": "left"`, which aligns Hebrew (`ים / הגליל`) and Arabic (`بحر / الجليل`) flush-left on two lines.
6. Labels crossing roads/rivers (`Mount Tabor`, `Cana (?)`, `Mount Gerizim`, `Mount Carmel`, `Chorazin`, `Bethany`, `PHOENICIA`, `GAULANITIS` / `GAULANÍTIDE`).

### Files to Edit
* `data/eras/nt-palestine/roads.geojson`
* `data/eras/nt-palestine/regions.geojson`
* `data/places.geojson`
* `i18n/en.json`, `i18n/es.json`, `i18n/he.json`, `i18n/ar.json`
* `maps/nt-palestine.map.json`

### Step 5.1: Give Judean & Coastal Roads Organic Topographic Curvature (`data/eras/nt-palestine/roads.geojson`)
1. **`jerusalem_joppa_road`**: Add natural pass curvature through the Shephelah / Beth-Horon / Bab el-Wad ridge instead of straight chords:
   ```json
   "coordinates": [
     [35.2342, 31.7767],
     [35.165, 31.805],
     [35.095, 31.808],
     [35.040, 31.828],
     [34.9895, 31.8393],
     [34.945, 31.885],
     [34.900, 31.950],
     [34.835, 32.005],
     [34.7531, 32.0522]
   ]
   ```
2. **`via_maris_coastal`**: Curve gently between Joppa and Antipatris (Yarkon plain):
   ```json
   "coordinates": [
     [34.4597, 31.5075],
     [34.515, 31.590],
     [34.5664, 31.6658],
     [34.612, 31.735],
     [34.6503, 31.7978],
     [34.695, 31.842],
     [34.7333, 31.8833],
     [34.748, 31.970],
     [34.7531, 32.0522],
     [34.845, 32.088],
     [34.9304, 32.105]
   ]
   ```
3. **`jerusalem_jericho_road`**: Add gentle Wadi Qelt ascent curvature:
   ```json
   "coordinates": [
     [35.2342, 31.7767],
     [35.2613, 31.7714],
     [35.315, 31.805],
     [35.380, 31.832],
     [35.425, 31.840],
     [35.4631, 31.8561]
   ]
   ```
4. **`coastal_road_north`**: Verify EVERY coordinate sits strictly inland (`>= 0.015°` east of the new NASADEM Mediterranean shoreline, especially near Mount Carmel, Ptolemais, Tyre, and Sidon!).

### Step 5.2: Trim Southwestern Extent of `nabatea` (`data/eras/nt-palestine/regions.geojson`)
Update ONLY the `nabatea` polygon so its western border runs south-southwest from the southern Idumea boundary near Beersheba (`[34.76, 31.14]`) down through `[34.68, 30.85]` and `[34.62, 30.4]` (leaving the coastal Sinai/Negev west of `~34.7°E` as clean neutral `land.fill` instead of Nabatea tan, while keeping Idumea's shared border completely gap-free).

### Step 5.3: Update `data/places.geojson` & `i18n/{en,es,he,ar}.json`
1. In `data/places.geojson`:
   - Change `bethany`'s `"importance"` from `2` to `3` (visually separates the small village marker from Jerusalem's major city anchor).
   - Add 4 subtle `water_label` features (`category: "water_label"`, `importance: 3`, `eras: ["nt-palestine"]`, `confidence: "high"`, `source: "original-cc0"`):
     - `river_yarmuk` at `[35.92, 32.725]`
     - `river_jabbok` at `[35.80, 32.195]`
     - `river_arnon` at `[35.82, 31.460]`
     - `lake_hula` at `[35.61, 33.070]`
2. Add translations for those 4 IDs under `"places"` in all 4 i18n files:
   - `en.json`: `"river_yarmuk": "Yarmuk R."`, `"river_jabbok": "Jabbok R."`, `"river_arnon": "Arnon R."`, `"lake_hula": "Lake Hula"`
   - `es.json`: `"river_yarmuk": "Río Yarmuk"`, `"river_jabbok": "Río Jaboc"`, `"river_arnon": "Río Arnón"`, `"lake_hula": "Lago Hula"`
   - `he.json`: `"river_yarmuk": "ירמוך"`, `"river_jabbok": "יבוק"`, `"river_arnon": "ארנון"`, `"lake_hula": "אגם החולה"`
   - `ar.json`: `"river_yarmuk": "نهر اليرموك"`, `"river_jabbok": "نهر يبوق"`, `"river_arnon": "نهر أرنون"`, `"lake_hula": "بحيرة الحولة"`

### Step 5.4: Tune `labelOverrides` in `maps/nt-palestine.map.json` Using the Upgraded Auto-Placer
1. First, fix the RTL multi-line alignment bug on `sea_of_galilee`:
   - Change `"sea_of_galilee"` to `{ "anchor": "center", "dx": 40, "dy": -4, "twoLine": true }` (centered cleanly over open Gaulanitis land east of the lake — fixes `en`, `es`, `he`, and `ar`!).
2. Add clean placements for the 4 new `water_label` features (all clear of roads and cities):
   - `"river_yarmuk"`: `{ "anchor": "center", "dx": 14, "dy": -10, "rotation": -4 }`
   - `"river_jabbok"`: `{ "anchor": "center", "dx": -8, "dy": -10, "rotation": 6 }`
   - `"river_arnon"`: `{ "anchor": "center", "dx": 4, "dy": -10 }`
   - `"lake_hula"`: `{ "anchor": "right", "dx": -10, "dy": 4 }`
3. Fix the specific Phase 1.7 label-over-line issues:
   - **`mount_tabor`**: Move label below/southwest or tighten to `{ "anchor": "left", "dx": 7, "dy": 8, "twoLine": true }` (putting `"Mount"` / `"Tabor"` on two compact lines keeps it 100% west of the Jordan Valley road AND Jordan/Yarmuk rivers!).
   - **`mount_gerizim`**: Use `{ "anchor": "left", "dx": 8, "dy": 12, "twoLine": true }` (keeps `"Mount"` / `"Gerizim"` completely west of the Jordan Valley road!).
   - **`bethany`**: Shift slightly NE or SE clear of the Jerusalem–Jericho road (`dx: 8, dy: -6` or `dx: 8, dy: 8` — verify visually so it clears both `Qumran` and the road!).
   - **`phoenicia`**: Shift slightly east/north into open land between Sidon and Tyre so `"P"` clears the coastline/road and `"A"` stays inside Phoenicia.
   - **`gaulanitis`**: Shift slightly north (`dy: -16`) into the wider part of Gaulanitis so even Spanish `GAULANÍTIDE` clears both the western Via Maris road and the eastern dashed Decapolis road.
   - **`mount_carmel`**: Place cleanly west over open Mediterranean water (`dx: -12`) or slightly south-east on land so the coastal road never slices through the text!
   - **`cana_kafr_kanna`** & **`chorazin`**: Adjust `dx`/`dy` (or let the upgraded auto-placer pick) to minimize/eliminate road crossings while keeping `collisions: 0` and `allVariantCollisions: 0`.
4. **Prune redundant overrides:** Remove any `labelOverrides` entry where the upgraded WP-2 auto-placer already chooses an equally clean, zero-crossing position automatically! (Goal: reduce `labelOverrides` from 37 down to ~18–24 essential dense-cluster & custom-orientation entries.)

### Done Check (WP-5)
Run:
```sh
npm run build && npm run validate
```
MUST exit `0` with `collisions: 0; all-variant collisions: 0; underwater: 0`, and check the `line crossings (diagnostic)` output — `mount_tabor`, `mount_gerizim`, `phoenicia`, `gaulanitis`, `mount_carmel`, and `bethany` MUST NOT appear in the road/river crossing lists!

---

## 6. WP-6: Flutter Package & Documentation Parity

### Files to Edit
* `packages/flutter_bible_maps/lib/src/models.dart`
* `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
* `packages/flutter_bible_maps/test/models_test.dart`
* `docs/BUNDLE_FORMAT.md`
* `README.md`

### Step 6.1: Update `packages/flutter_bible_maps/lib/src/models.dart`
1. Add optional `importance` (`final int? importance;`) to `BibleMapLabelFeature` (`fromJson`: `importance: json['importance'] as int?`).
2. Add `BibleMapGraticuleTick` (`edge`, `pos`, `label`) and `final List<BibleMapGraticuleTick> graticuleTicks;` (default `const []`) to `BibleMapFurniture`.
3. Add optional `waterlineStroke` (`Color?`), `waterlineWidth` (`double`), `waterlineOpacity` (`double`) to `BibleMapTheme` (parsed from `json['waterline']`).

### Step 6.2: Update `packages/flutter_bible_maps/lib/src/bible_map_painter.dart`
Mirror all four WP-4 renderer upgrades identically:
1. In `_paintPolygons` (`layer.id == 'land'`): if `theme.waterlineStroke != null`, draw all land paths stroked with `color: _withAlpha(theme.waterlineStroke!, theme.waterlineOpacity)`, `strokeWidth: theme.waterlineWidth * 2`, `strokeJoin: StrokeJoin.round`, `style: PaintingStyle.stroke` **before** drawing the filled + outlined land paths.
2. In `BibleMapTextCache.build` (water labels): use `fontSize: f.importance == 3 ? double.parse((ty.waterSize * 0.8).toStringAsFixed(1)) : ty.waterSize`.
3. In `BibleMapTextCache.build` & `_paintFurniture` (scale bars): cache `'ui:scale_km_mid'` and `'ui:scale_mi_mid'` when `value % 2 == 0` and paint them centered at `x + len / 2, y + 14`.
4. In `_paintFurniture` (frame): if `theme.frameStroke != null && theme.isPrint && f.graticuleTicks.isNotEmpty`, paint matching 4.5px inward neatline ticks and `8.5px` labels.

### Step 6.3: Update `packages/flutter_bible_maps/test/models_test.dart`, `docs/BUNDLE_FORMAT.md`, and `README.md`
1. In `models_test.dart`, add assertions verifying `waterline`, `graticuleTicks`, and `importance: 3` water label parsing, and keep the real-bundle `BibleMapPainter` smoke test passing.
2. Document `waterline` (theme), `LabelFeature.importance`, and `furniture.graticuleTicks` in `docs/BUNDLE_FORMAT.md`.
3. Add `npm run fetch:levant` under `## Commands` in `README.md`.

### Done Check (WP-6)
Run inside `packages/flutter_bible_maps/`:
```sh
flutter analyze && flutter test
```
MUST exit `0`.

---

## 7. WP-7: Unit Tests, Full Export & Visual Verification Gate

### Files to Create / Edit
* **Create:** `scripts/lib/geotiff.test.ts`
* **Create:** `scripts/lib/marching-squares.test.ts`
* **Create:** `scripts/lib/png-dpi.test.ts`
* **Edit:** `scripts/lib/geom.test.ts`
* **Edit:** `scripts/lib/render.test.ts`

### Step 7.1: Add Offline Unit Tests
1. **`scripts/lib/geotiff.test.ts`**: Construct a tiny valid 4×4 synthetic deflate-compressed tiled 16-bit signed TIFF buffer in memory (both predictor=1 and predictor=2), pass to `parseGeoTiff16`, and assert exact decoded elevation values (including negative values like `-212` and `-414`) and tiepoint/pixelScale parsing.
2. **`scripts/lib/marching-squares.test.ts`**: Test `maskToMultiPolygon` on a 10×10 binary grid containing a solid island with a 2×2 interior lake hole — assert 1 polygon with 1 outer ring + 1 hole ring and exact lon/lat bounds.
3. **`scripts/lib/png-dpi.test.ts`**: Build a minimal valid PNG (`IHDR` + `IEND`), run `injectPngDpi(buf, 300)`, verify the `pHYs` chunk appears at byte offset 33 with `ppm === 11811` (`300 DPI`) and valid CRC-32, and verify idempotency (calling twice does not duplicate `pHYs`).
4. **`scripts/lib/geom.test.ts`**: Add tests for `segmentIntersectsBox` (crossing, fully inside, outside, tangent, vertical/horizontal segments) and `countSegHits`.
5. **`scripts/lib/render.test.ts`**: Assert `renderSvg` emits coastal water-lining strokes before land fills, renders scale bar midpoint labels (`>25</text>`, `>15</text>`), scales `importance: 3` water labels smaller than `ty.water`, and emits neatline graticule ticks on print themes.

---

## 8. Final End-to-End Verification Matrix

Run every command below in exact order — **every command MUST exit `0`**:

```sh
npm run fetch:levant
npm run fetch:physical
npm run build
npm run export:print
npm run validate
npm run typecheck
npm test
npm run build:web
```

If Flutter SDK is installed:
```sh
cd packages/flutter_bible_maps && flutter analyze && flutter test
```

### Mandatory Visual Inspection Checklist (Open Rendered PNGs + Zoomed Crops!)
Inspect `print-bw.en.png`, `print-bw.he.png`, `print-color.en.png`, `print-color.es.png`, `print-color.he.png`, `print-color.ar.png`, `app-light.en.png`, and `app-dark.en.png` under `dist/png/nt-palestine/` (plus zoomed crops of Galilee, North Coast/Carmel, Judea/Dead Sea, and bottom furniture):

* [ ] **NASADEM Coastline & Lakes:** Mount Carmel headland and Haifa Bay look geographically natural (no bulbous Natural Earth blob); coastline between Ptolemais, Tyre, and Sidon is crisp with no staircase notches; `coastal_road_north` stays strictly on land everywhere; Sea of Galilee has its authentic crisp harp shape; Dead Sea southern basin & Lisan peninsula are completely smooth (no polygon facets).
* [ ] **Coastal Water-Lining:** Subtle, even water-side shoreline glow frames the Mediterranean coast cleanly in all 4 themes with zero bleed onto land.
* [ ] **`print-bw` Photocopy Legibility:** Water (`#d2d2d2`) is unmistakably darker than ALL land regions (`#f1f1f1`–`#ffffff`); Judea/Phoenicia do not look like white cutouts; rivers (`#262626`) clearly separate from finer mid-gray roads (`#707070`) and dotted region borders (`2 3`).
* [ ] **Zero Awkward Line Crossings:** `Mount Tabor`, `Mount Gerizim`, `Mount Carmel`, `Bethany`, `PHOENICIA`, and `GAULANITIS` / `GAULANÍTIDE` sit cleanly off roads, rivers, and coastlines; `Bethany` has a smaller dot (`importance: 3`) clearly distinct from `Jerusalem`.
* [ ] **Tributary Labels:** `Yarmuk`, `Jabbok`, `Arnon`, and `Lake Hula` appear at delicate secondary water-label scale in all 4 languages without crowding nearby cities or roads.
* [ ] **RTL Alignment:** `Sea of Galilee` (`ים / הגליל`, `بحر / الجليل`) is cleanly centered on two lines (no flush-left top word); zero faux-italic on Arabic/Hebrew; mirrored legends fit all 8 rows cleanly.
* [ ] **Scale Bar, Graticule & DPI:** Scale bar displays `0 — 25 — 50 km` and `0 — 15 — 30 mi`; subtle degree ticks (`31°N`, `32°N`, `33°N`, `35°E`, `36°E`) align cleanly inside the print frame without overlapping furniture; PNG `info.get("dpi")` reads `300` DPI.
* [ ] **Nabatea Extent & Dark Mode:** Southwest Negev/Sinai corner west of Beersheba is neutral land fill (not Nabatea tan); `app-dark` clearly distinguishes Gaulanitis, Decapolis, and Perea with non-glaring mountain triangles.
* [ ] **Budgets:** `dist/bundles/nt-palestine.bundle.json < 60 KB` and all `dist/svg/nt-palestine/*.svg < 80 KB`.
