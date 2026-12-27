/**
 * Downloads Natural Earth 1:10m vectors (Public Domain), clips them to the
 * Biblical-world bounding box and writes slim, provenance-tagged GeoJSON files
 * to data/physical/.
 *
 * Raw downloads are cached in .cache/natural-earth/ (gitignored).
 * Provenance (URL, version, SHA-256) is written to data/physical/provenance.json.
 *
 * Usage: npm run fetch:physical [-- --list-lakes]
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
// mapshaper ships no types; see scripts/mapshaper.d.ts
import mapshaper from "mapshaper";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE_DIR = path.join(ROOT, ".cache", "natural-earth");
const OUT_DIR = path.join(ROOT, "data", "physical");

/** Pinned Natural Earth release (nvkelso/natural-earth-vector mirrors the official data). */
const NE_VERSION = "v5.1.2";
const NE_BASE = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${NE_VERSION}/geojson`;

/** Biblical-world bounding box: west, south, east, north. */
const BBOX: [number, number, number, number] = [10, 22, 55, 46];

const SOURCE_TAG = "natural-earth-10m";

/**
 * Modern reservoirs / artificial or drained water bodies that did not exist in
 * biblical times. Matched against Natural Earth `name` (case-insensitive).
 */
const MODERN_RESERVOIRS = [
  "Lake Nasser",
  "Lake Nubia",
  "Lake Assad",
  "Buhayrat al Asad",
  "Lake Qadisiyah",
  "Lake Tharthar",
  "Buhayrat ath Tharthar",
  "Mosul Reservoir",
  "Lake Ataturk",
  "Ataturk Baraji",
  "Keban Baraji",
  "Karakaya Baraji",
  "Lake Karakaya",
  "Lake Keban",
  // Dry salt basins until the Suez Canal (1869) flooded them.
  "Great Bitter Lake",
  "Great Bitter",
].map((n) => n.toLowerCase());

interface Dataset {
  /** Natural Earth file stem, e.g. ne_10m_land */
  ne: string;
  /** Output file name in data/physical/ */
  out: string;
  /** Prefix for generated feature ids */
  idPrefix: string;
  /** Optional feature filter applied to raw NE properties. */
  keep?: (props: Record<string, unknown>) => boolean;
}

const DATASETS: Dataset[] = [
  { ne: "ne_10m_land", out: "land-10m.geojson", idPrefix: "land" },
  {
    ne: "ne_10m_rivers_lake_centerlines",
    out: "rivers-10m.geojson",
    idPrefix: "river",
    // Drop modern canals (Suez, Ismailiya, ...), which postdate biblical times.
    keep: (p) => p.featurecla === "River" && !/canal|csatorna/i.test(String(p.name ?? "")),
  },
  {
    ne: "ne_10m_lakes",
    out: "lakes-ancient.geojson",
    idPrefix: "lake",
    keep: (p) => !isModernReservoir(p),
  },
  { ne: "ne_10m_admin_0_countries", out: "modern-borders.geojson", idPrefix: "country" },
];

function isModernReservoir(p: Record<string, unknown>): boolean {
  // Natural Earth classifies man-made lakes as "Reservoir".
  if (p.featurecla === "Reservoir") return true;
  const names = [p.name, p.name_en, p.name_alt]
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.toLowerCase());
  return names.some((n) => MODERN_RESERVOIRS.includes(n));
}

interface GeoFeature {
  type: "Feature";
  geometry: unknown;
  properties: Record<string, unknown> | null;
}
interface GeoCollection {
  type: "FeatureCollection";
  features: GeoFeature[];
}

async function download(ne: string): Promise<{ file: string; sha256: string; url: string }> {
  const url = `${NE_BASE}/${ne}.geojson`;
  const file = path.join(CACHE_DIR, `${ne}.geojson`);
  if (!existsSync(file)) {
    console.log(`Downloading ${url}`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to download ${url}: HTTP ${res.status}`);
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
  } else {
    console.log(`Using cached ${path.relative(ROOT, file)}`);
  }
  const sha256 = createHash("sha256").update(await readFile(file)).digest("hex");
  return { file, sha256, url };
}

async function clip(raw: string): Promise<GeoCollection> {
  const out = await mapshaper.applyCommands(
    `-i input.json -clip bbox=${BBOX.join(",")} -o output.json format=geojson precision=0.0001`,
    { "input.json": raw },
  );
  return JSON.parse(out["output.json"] as string) as GeoCollection;
}

function slimProps(ds: Dataset, p: Record<string, unknown>, index: number): Record<string, unknown> {
  const name = (p.name_en ?? p.name ?? p.NAME_EN ?? p.NAME) as string | undefined;
  const slug = name
    ? name
        .toLowerCase()
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "")
    : "";
  const props: Record<string, unknown> = {
    id: slug ? `${ds.idPrefix}_${slug}` : `${ds.idPrefix}_${index}`,
    source: SOURCE_TAG,
  };
  if (name) props.name = name;
  if (typeof p.ISO_A2 === "string" && p.ISO_A2 !== "-99") props.iso_a2 = p.ISO_A2;
  return props;
}

async function main(): Promise<void> {
  const listLakes = process.argv.includes("--list-lakes");
  await mkdir(CACHE_DIR, { recursive: true });
  await mkdir(OUT_DIR, { recursive: true });

  const hydroFile = path.join(OUT_DIR, "levant-ancient-hydro.geojson");
  const hydro = JSON.parse(await readFile(hydroFile, "utf8")) as GeoCollection;
  const hydroLakes = hydro.features
    .filter((f) => f.properties?.layer_kind === "lake")
    .map((f) => {
      const props = { ...(f.properties ?? {}) };
      delete props.layer_kind;
      return { type: "Feature" as const, geometry: f.geometry, properties: props };
    });
  const hydroRivers = hydro.features
    .filter((f) => f.properties?.layer_kind === "river")
    .map((f) => {
      const props = { ...(f.properties ?? {}) };
      delete props.layer_kind;
      return { type: "Feature" as const, geometry: f.geometry, properties: props };
    });

  const provenance: Record<string, unknown>[] = [];

  for (const ds of DATASETS) {
    const { file, sha256, url } = await download(ds.ne);
    const raw = await readFile(file, "utf8");

    // Filter on raw NE properties first (they carry the fields we match on).
    const parsed = JSON.parse(raw) as GeoCollection;
    const kept = ds.keep ? parsed.features.filter((f) => ds.keep!(f.properties ?? {})) : parsed.features;
    const removed = parsed.features.length - kept.length;

    const clipped = await clip(JSON.stringify({ type: "FeatureCollection", features: kept }));

    const seen = new Map<string, number>();
    let features = clipped.features.map((f, i) => {
      const props = slimProps(ds, f.properties ?? {}, i);
      // Guarantee unique ids (e.g. multi-part countries / rivers with same name).
      const base = props.id as string;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      if (n > 1) props.id = `${base}_${n}`;
      return { type: "Feature" as const, geometry: f.geometry, properties: props };
    });

    if (ds.out === "lakes-ancient.geojson") {
      features = features.filter(
        (f) => f.properties?.id !== "lake_dead_sea" && f.properties?.id !== "lake_dead_sea_2",
      );
      features.push(...hydroLakes);
    }

    if (ds.out === "rivers-10m.geojson") {
      features = features.map((f) => {
        if (f.properties?.id !== "river_jordan") return f;
        const geom = f.geometry as { type: string; coordinates: unknown };
        const lines: number[][][] =
          geom.type === "MultiLineString"
            ? (geom.coordinates as number[][][])
            : geom.type === "LineString"
              ? [geom.coordinates as number[][]]
              : [];
        const lower = lines.filter((seg) => {
          const lats = seg.map((pt) => pt[1]!).filter((v) => Number.isFinite(v));
          if (lats.length === 0) return false;
          const minLat = Math.min(...lats);
          const maxLat = Math.max(...lats);
          // Keep ONLY the lower Jordan segment spanning ~31.76°N to ~32.73°N
          // (dropping the northern Syria spur above 32.85°N and the southern canal below 31.70°N).
          return minLat >= 31.70 && maxLat <= 32.85;
        });
        const newGeom =
          lower.length === 1
            ? { type: "LineString", coordinates: lower[0] }
            : { type: "MultiLineString", coordinates: lower };
        return { ...f, geometry: newGeom };
      });
      features.push(...hydroRivers);
    }

    if (listLakes && ds.ne === "ne_10m_lakes") {
      console.log("Lakes inside bbox:", features.map((f) => f.properties!.name ?? f.properties!.id).join(", "));
    }

    const outFile = path.join(OUT_DIR, ds.out);
    await writeFile(outFile, JSON.stringify({ type: "FeatureCollection", features }) + "\n");
    console.log(
      `${ds.out}: ${features.length} features` + (removed ? ` (${removed} removed by filter)` : ""),
    );

    provenance.push({
      output: `data/physical/${ds.out}`,
      naturalEarthFile: `${ds.ne}.geojson`,
      url,
      version: NE_VERSION,
      sha256,
      license: "Public Domain (Natural Earth)",
      bbox: BBOX,
    });
  }

  await writeFile(path.join(OUT_DIR, "provenance.json"), JSON.stringify(provenance, null, 2) + "\n");
  console.log("Wrote data/physical/provenance.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
