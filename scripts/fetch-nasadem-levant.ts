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
