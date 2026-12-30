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
  "nasadem-30m",
  "srtm-swbd",
  "wikidata-cc0",
  "ohm-cc0",
  "pd-pre1930",
  "original-cc0",
] as const;

/** Size budgets from PROJECT_SPEC.md section 8 (raised per visual audit plan). */
const BUNDLE_BUDGET_BYTES = 200 * 1024;
const SVG_BUDGET_BYTES = 250 * 1024;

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

const NasademProvenance = z.object({
  output: z.string(),
  dataset: z.string(),
  license: z.string(),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  tiles: z
    .array(
      z.object({
        tile: z.string(),
        url: z.string().url(),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
      }),
    )
    .min(1),
});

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
  for (const f of [
    "LICENSE",
    "SOURCES.md",
    "README.md",
    "CONTRIBUTING.md",
    "package.json",
    "docs/BUNDLE_FORMAT.md",
    "docs/TERRAIN_V2.md",
  ]) {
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

const PHYSICAL_ALLOWLIST = new Set(["levant-ancient-hydro.geojson"]);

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
  const trackedOutputs = new Set<string>();
  for (const entry of parsed.data) {
    trackedOutputs.add(path.resolve(ROOT, entry.output));
    if (!existsSync(path.join(ROOT, entry.output))) fail(`Provenance lists missing file ${entry.output}`);
    if (!sources.includes(entry.url)) fail(`SOURCES.md does not document ${entry.url}`);
    if (!sources.includes(entry.sha256)) fail(`SOURCES.md does not list SHA-256 for ${entry.naturalEarthFile}`);
  }

  const nasademFile = path.join(ROOT, "data", "physical", "provenance-nasadem.json");
  if (existsSync(nasademFile)) {
    const nasadem = NasademProvenance.safeParse(JSON.parse(await readFile(nasademFile, "utf8")));
    if (!nasadem.success) {
      fail(`data/physical/provenance-nasadem.json: ${nasadem.error.issues[0]?.message ?? "invalid"}`);
    } else {
      trackedOutputs.add(path.resolve(ROOT, nasadem.data.output));
      if (!existsSync(path.join(ROOT, nasadem.data.output))) {
        fail(`NASADEM provenance lists missing file ${nasadem.data.output}`);
      }
      for (const tile of nasadem.data.tiles) {
        if (!sources.includes(tile.url)) fail(`SOURCES.md does not document ${tile.url}`);
        if (!sources.includes(tile.sha256)) fail(`SOURCES.md does not list SHA-256 for ${tile.tile}`);
      }
    }
  }

  // Bidirectional check: every .geojson under data/physical/ must be in provenance.json or allowlisted & documented.
  for (const file of await walk(path.join(ROOT, "data", "physical"), ".geojson")) {
    const base = path.basename(file);
    if (trackedOutputs.has(path.resolve(file))) continue;
    if (!PHYSICAL_ALLOWLIST.has(base)) {
      fail(`${rel(file)}: undocumented file under data/physical/ (not in provenance.json or allowlist)`);
      continue;
    }
    if (!sources.includes(base)) {
      fail(`SOURCES.md does not document allowlisted physical file ${base}`);
    }
  }
}

async function checkMapRefsAndI18n(): Promise<void> {
  const placesFile = path.join(ROOT, "data", "places.geojson");
  const placesFc = existsSync(placesFile)
    ? (JSON.parse(await readFile(placesFile, "utf8")) as {
        features: { properties: { id: string; category?: string; eras?: string[] } }[];
      })
    : { features: [] };
  const placeIds = new Set(placesFc.features.map((f) => f.properties.id));

  // Load all i18n files with en.json as reference.
  const i18nDir = path.join(ROOT, "i18n");
  const i18nFiles = await walk(i18nDir, ".json");
  const i18nMap = new Map<string, I18n>();
  for (const file of i18nFiles) {
    const parsed = I18n.safeParse(JSON.parse(await readFile(file, "utf8")));
    if (parsed.success) i18nMap.set(path.basename(file), parsed.data);
  }
  const en = i18nMap.get("en.json");
  if (!en) {
    fail("Missing or invalid i18n/en.json reference file");
  } else {
    const sections = ["maps", "places", "regions", "ui"] as const;
    for (const [fname, tr] of i18nMap) {
      if (fname === "en.json") continue;
      for (const sec of sections) {
        for (const k of Object.keys(en[sec])) {
          if (!(k in tr[sec])) fail(`i18n/${fname}: missing key "${sec}.${k}" (present in en.json)`);
        }
      }
    }
  }

  // Check every map config's layer sources, labelOverrides, and era place/region coverage in en.json.
  for (const file of await walk(path.join(ROOT, "maps"), ".map.json")) {
    const parsed = MapConfig.safeParse(JSON.parse(await readFile(file, "utf8")));
    if (!parsed.success) continue;
    const cfg = parsed.data;
    for (const layer of cfg.layers) {
      if (layer.source && !existsSync(path.join(ROOT, "data", layer.source))) {
        fail(`${rel(file)}: layer "${layer.id}" references missing source data/${layer.source}`);
      }
    }
    for (const key of Object.keys(cfg.labelOverrides)) {
      if (!placeIds.has(key)) {
        fail(`${rel(file)}: labelOverrides key "${key}" does not exist in data/places.geojson`);
      }
    }
    for (const [langCode, langMap] of Object.entries(cfg.labelOverridesByLang ?? {})) {
      for (const key of Object.keys(langMap)) {
        if (!placeIds.has(key)) {
          fail(`${rel(file)}: labelOverridesByLang.${langCode} key "${key}" does not exist in data/places.geojson`);
        }
      }
    }
    for (const key of Object.keys(cfg.importanceOverrides ?? {})) {
      if (!placeIds.has(key)) {
        fail(`${rel(file)}: importanceOverrides key "${key}" does not exist in data/places.geojson`);
      }
    }
    if (en) {
      for (const f of placesFc.features) {
        if (!f.properties.eras?.includes(cfg.era)) continue;
        const id = f.properties.id;
        const isRegion = f.properties.category === "region_label";
        if (isRegion) {
          if (!(id in en.regions)) fail(`i18n/en.json: missing region "${id}" used by ${cfg.id}`);
        } else {
          if (!(id in en.places)) fail(`i18n/en.json: missing place "${id}" used by ${cfg.id}`);
        }
      }
      if (!(cfg.id in en.maps)) {
        fail(`i18n/en.json: missing maps.${cfg.id} title`);
      }
      for (const layer of cfg.layers) {
        if (layer.id === "water_bg" || layer.future) continue;
        const key = `layer_${layer.id}`;
        if (!(key in en.ui)) fail(`i18n/en.json: missing ui.${key} used by ${cfg.id}`);
      }
      for (const item of cfg.legendItems ?? []) {
        if (!(item.key in en.ui)) fail(`i18n/en.json: missing ui.${item.key} used by ${cfg.id} legendItems`);
      }
    }
  }
  if (en) {
    for (const file of await walk(path.join(ROOT, "dist", "bundles"), ".bundle.json")) {
      const parsed = Bundle.safeParse(JSON.parse(await readFile(file, "utf8")));
      if (!parsed.success) continue;
      const b = parsed.data;
      for (const [group, v] of Object.entries(b.variants)) {
        const gk = `variant_group_${group}`;
        if (!(gk in en.ui)) fail(`i18n/en.json: missing ui.${gk} used by ${b.id} variants`);
        for (const opt of v.options) {
          const ok = `variant_${opt}`;
          if (!(ok in en.ui)) fail(`i18n/en.json: missing ui.${ok} used by ${b.id} variants`);
        }
      }
    }
  }
}

async function checkBudgets(): Promise<void> {
  for (const file of await walk(path.join(ROOT, "dist", "bundles"), ".bundle.json")) {
    const { size } = await stat(file);
    if (size > BUNDLE_BUDGET_BYTES) fail(`${rel(file)}: ${size} bytes exceeds 200 KB bundle budget`);
  }
  for (const file of await walk(path.join(ROOT, "dist"), ".svg")) {
    const { size } = await stat(file);
    if (size > SVG_BUDGET_BYTES) fail(`${rel(file)}: ${size} bytes exceeds 250 KB SVG budget`);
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
  await checkMapRefsAndI18n();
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
