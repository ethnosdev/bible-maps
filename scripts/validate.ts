/**
 * Repository validation: Zod schemas, CC0 source allowlist, provenance ledger
 * and file-size budgets. Exits non-zero on any error.
 *
 * Usage: npm run validate
 */
import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { Bundle, I18n, MapConfig, Theme } from "./lib/schemas.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Every `source` value must be one of these (all Public Domain / CC0). */
export const SOURCE_ALLOWLIST = [
  "natural-earth-10m",
  "natural-earth-50m",
  "srtm-swbd",
  "wikidata-cc0",
  "ohm-cc0",
  "pd-pre1930",
  "original-cc0",
] as const;

/** Size budgets from PROJECT_SPEC.md section 8. */
const BUNDLE_BUDGET_BYTES = 150 * 1024;
const SVG_BUDGET_BYTES = 200 * 1024;

const Position = z.tuple([z.number(), z.number()]).rest(z.number());
const Ring = z.array(Position).min(4);

const Geometry = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Point"), coordinates: Position }),
  z.object({ type: z.literal("LineString"), coordinates: z.array(Position).min(2) }),
  z.object({ type: z.literal("MultiLineString"), coordinates: z.array(z.array(Position).min(2)) }),
  z.object({ type: z.literal("Polygon"), coordinates: z.array(Ring).min(1) }),
  z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(z.array(Ring).min(1)) }),
]);

const Confidence = z.enum(["high", "moderate", "disputed", "traditional"]);

const Properties = z
  .object({
    id: z.string().min(1),
    source: z.enum(SOURCE_ALLOWLIST),
    confidence: Confidence.optional(),
    importance: z.number().int().min(1).max(3).optional(),
  })
  .passthrough();

const Feature = z.object({
  type: z.literal("Feature"),
  geometry: Geometry,
  properties: Properties,
});

const FeatureCollection = z.object({
  type: z.literal("FeatureCollection"),
  features: z.array(Feature).min(1),
});

const Provenance = z.array(
  z.object({
    output: z.string(),
    naturalEarthFile: z.string(),
    url: z.string().url(),
    version: z.string(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    license: z.string(),
    bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  }),
);

const errors: string[] = [];
const warnings: string[] = [];
let checked = 0;

function fail(msg: string): void {
  errors.push(msg);
}

async function walk(dir: string, ext: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full, ext)));
    else if (entry.name.endsWith(ext)) out.push(full);
  }
  return out.sort();
}

const rel = (p: string): string => path.relative(ROOT, p);

async function checkRequiredFiles(): Promise<void> {
  for (const f of ["LICENSE", "SOURCES.md", "README.md", "package.json"]) {
    if (!existsSync(path.join(ROOT, f))) fail(`Missing required file: ${f}`);
  }
  const license = existsSync(path.join(ROOT, "LICENSE"))
    ? await readFile(path.join(ROOT, "LICENSE"), "utf8")
    : "";
  if (license && !/CC0 1\.0 Universal/.test(license)) fail("LICENSE is not the CC0 1.0 Universal text");
}

async function checkGeoJson(): Promise<void> {
  const files = await walk(path.join(ROOT, "data"), ".geojson");
  if (files.length === 0) fail("No GeoJSON files found under data/");
  for (const file of files) {
    checked++;
    let json: unknown;
    try {
      json = JSON.parse(await readFile(file, "utf8"));
    } catch (e) {
      fail(`${rel(file)}: invalid JSON (${(e as Error).message})`);
      continue;
    }
    const parsed = FeatureCollection.safeParse(json);
    if (!parsed.success) {
      for (const issue of parsed.error.issues.slice(0, 5)) {
        fail(`${rel(file)}: ${issue.path.join(".")}: ${issue.message}`);
      }
      continue;
    }
    const ids = new Set<string>();
    for (const f of parsed.data.features) {
      const id = f.properties.id;
      if (ids.has(id)) fail(`${rel(file)}: duplicate feature id "${id}"`);
      ids.add(id);
    }
  }
}

async function checkProvenance(): Promise<void> {
  const provFile = path.join(ROOT, "data", "physical", "provenance.json");
  if (!existsSync(provFile)) {
    fail("Missing data/physical/provenance.json (run: npm run fetch:physical)");
    return;
  }
  const parsed = Provenance.safeParse(JSON.parse(await readFile(provFile, "utf8")));
  if (!parsed.success) {
    fail(`data/physical/provenance.json: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    return;
  }
  const sources = existsSync(path.join(ROOT, "SOURCES.md"))
    ? await readFile(path.join(ROOT, "SOURCES.md"), "utf8")
    : "";
  for (const entry of parsed.data) {
    if (!existsSync(path.join(ROOT, entry.output))) fail(`Provenance lists missing file ${entry.output}`);
    if (!sources.includes(entry.url)) fail(`SOURCES.md does not document ${entry.url}`);
    if (!sources.includes(entry.sha256)) fail(`SOURCES.md does not list SHA-256 for ${entry.naturalEarthFile}`);
  }
}

async function checkBudgets(): Promise<void> {
  for (const file of await walk(path.join(ROOT, "dist", "bundles"), ".bundle.json")) {
    const { size } = await stat(file);
    if (size > BUNDLE_BUDGET_BYTES) fail(`${rel(file)}: ${size} bytes exceeds 150 KB bundle budget`);
  }
  for (const file of await walk(path.join(ROOT, "dist"), ".svg")) {
    const { size } = await stat(file);
    if (size > SVG_BUDGET_BYTES) fail(`${rel(file)}: ${size} bytes exceeds 200 KB SVG budget`);
  }
}

async function checkJsonDir(dir: string, ext: string, schema: z.ZodTypeAny): Promise<void> {
  for (const file of await walk(dir, ext)) {
    checked++;
    let json: unknown;
    try {
      json = JSON.parse(await readFile(file, "utf8"));
    } catch (e) {
      fail(`${rel(file)}: invalid JSON (${(e as Error).message})`);
      continue;
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      for (const issue of parsed.error.issues.slice(0, 5)) {
        fail(`${rel(file)}: ${issue.path.join(".")}: ${issue.message}`);
      }
    }
  }
}

async function main(): Promise<void> {
  await checkRequiredFiles();
  await checkGeoJson();
  await checkJsonDir(path.join(ROOT, "maps"), ".map.json", MapConfig);
  await checkJsonDir(path.join(ROOT, "themes"), ".json", Theme);
  await checkJsonDir(path.join(ROOT, "i18n"), ".json", I18n);
  await checkJsonDir(path.join(ROOT, "dist", "bundles"), ".bundle.json", Bundle);
  await checkProvenance();
  await checkBudgets();

  for (const w of warnings) console.warn(`warning: ${w}`);
  if (errors.length > 0) {
    for (const e of errors) console.error(`error: ${e}`);
    console.error(`\nValidation FAILED with ${errors.length} error(s).`);
    process.exit(1);
  }
  console.log(`Validation passed (${checked} data/config/bundle files checked).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
