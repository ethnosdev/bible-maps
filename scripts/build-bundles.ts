/**
 * Compiles each maps/<id>.map.json into dist/bundles/<id>.bundle.json:
 * clips, simplifies and projects physical + era data into a normalized 2D viewport,
 * and runs a deterministic label-placement pass.
 *
 * Usage: npm run build:bundles [-- <map-id>]
 */
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { geoAlbers, geoConicConformal, geoDistance } from "d3-geo";
import mapshaper from "mapshaper";
import { Bundle, I18n, MapConfig, resolveName, type Anchor, type Confidence, type LabelPos } from "./lib/schemas.js";
import { estimateTitleWidth, splitTwoLines } from "./lib/render.js";
import {
  countSegHits,
  createRegionPinner,
  roundPolygonPath,
  roundPolylinePath,
  smoothLandFc,
  smoothLine,
  snapLineToPlaces,
  type Pos,
  type Seg,
} from "./lib/geom.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data");
const EARTH_RADIUS_M = 6371008.8;
/** Geographic padding (degrees) around the visible area when clipping source data. */
const CLIP_PAD_DEG = 0.25;

interface Geom {
  type: string;
  coordinates: any;
}
interface Feat {
  type: "Feature";
  geometry: Geom;
  properties: Record<string, any>;
}
interface Fc {
  type: "FeatureCollection";
  features: Feat[];
}

const readJson = async <T>(p: string): Promise<T> => JSON.parse(await readFile(p, "utf8")) as T;

/* ------------------------------ mapshaper ------------------------------- */

async function ms(commands: string, input: Record<string, string>): Promise<Record<string, string>> {
  const out = await mapshaper.applyCommands(commands, input);
  const res: Record<string, string> = {};
  for (const [k, v] of Object.entries(out)) res[k] = typeof v === "string" ? v : Buffer.from(v).toString("utf8");
  return res;
}

async function clipSimplify(
  fc: Fc,
  bbox: number[],
  pct: number,
  opts: { innerlines?: boolean; polygons?: boolean } = {},
): Promise<Fc> {
  const cmds = [
    "-i in.json",
    `-clip bbox=${bbox.map((n) => n.toFixed(4)).join(",")}`,
    opts.innerlines ? "-innerlines" : "",
    pct < 100 ? `-simplify ${pct}%${opts.polygons ? " keep-shapes" : ""}` : "",
    "-o out.json format=geojson precision=0.0001",
  ]
    .filter(Boolean)
    .join(" ");
  const out = await ms(cmds, { "in.json": JSON.stringify(fc) });
  return toFc(JSON.parse(out["out.json"]!));
}

/** mapshaper emits a GeometryCollection when features carry no data (e.g. -innerlines). */
function toFc(json: any): Fc {
  if (json.type === "GeometryCollection") {
    return {
      type: "FeatureCollection",
      features: (json.geometries as Geom[]).map((geometry) => ({ type: "Feature" as const, geometry, properties: {} })),
    };
  }
  return json as Fc;
}

async function clipToLand(regions: Fc, land: Fc): Promise<Fc> {
  const out = await ms(
    "-i regions.json land.json combine-files -clip land target=regions -o target=regions regions-out.json format=geojson precision=0.0001",
    { "regions.json": JSON.stringify(regions), "land.json": JSON.stringify(land) },
  );
  return JSON.parse(out["regions-out.json"]!) as Fc;
}

/* ------------------------------ path output ----------------------------- */

const r1 = (n: number): string => {
  const s = (Math.round(n * 10) / 10).toFixed(1);
  return s.endsWith(".0") ? s.slice(0, -2) : s;
};
const num1 = (n: number): number => Math.round(n * 10) / 10;

function ringPath(pts: Pos[], close: boolean): string {
  const out: string[] = [];
  let last = "";
  for (const [x, y] of pts) {
    const s = `${r1(x)},${r1(y)}`;
    if (s === last) continue;
    out.push(s);
    last = s;
  }
  if (close && out.length > 1 && out[0] === out[out.length - 1]) out.pop();
  if (out.length < (close ? 3 : 2)) return "";
  return `M${out.join("L")}${close ? "Z" : ""}`;
}

type Project = (p: Pos) => Pos;

function polyRings(g: Geom, project: Project): Pos[][] {
  const rings: Pos[][] = [];
  const addPoly = (poly: Pos[][]) => poly.forEach((r) => rings.push(r.map(project)));
  if (g.type === "Polygon") addPoly(g.coordinates);
  else if (g.type === "MultiPolygon") (g.coordinates as Pos[][][]).forEach(addPoly);
  return rings;
}

function geometryPath(g: Geom, project: Project): string {
  if (g.type === "Polygon" || g.type === "MultiPolygon") {
    return polyRings(g, project)
      .map((r) => ringPath(r, true))
      .join("");
  }
  if (g.type === "LineString") return ringPath((g.coordinates as Pos[]).map(project), false);
  if (g.type === "MultiLineString")
    return (g.coordinates as Pos[][]).map((l) => ringPath(l.map(project), false)).join("");
  return "";
}

/* ------------------------------ point masks ----------------------------- */

class Mask {
  constructor(private rings: Pos[][]) {}
  contains(x: number, y: number): boolean {
    let inside = false;
    for (const ring of this.rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i]!;
        const [xj, yj] = ring[j]!;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
    }
    return inside;
  }
}

/* -------------------------------- layout -------------------------------- */

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  poly?: readonly (readonly [number, number])[];
}
const boxCorners = (b: Box): readonly (readonly [number, number])[] =>
  b.poly ?? [
    [b.x0, b.y0],
    [b.x1, b.y0],
    [b.x1, b.y1],
    [b.x0, b.y1],
  ];
const overlaps = (a: Box, b: Box, pad = 1): boolean => {
  if (!(a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad)) return false;
  if (!a.poly && !b.poly) return true;
  const pa = boxCorners(a);
  const pb = boxCorners(b);
  for (const poly of [pa, pb]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i]!;
      const p2 = poly[(i + 1) % poly.length]!;
      const ex = p2[0] - p1[0];
      const ey = p2[1] - p1[1];
      const len = Math.hypot(ex, ey);
      if (len < 1e-9) continue;
      const nx = -ey / len;
      const ny = ex / len;
      let aMin = Infinity, aMax = -Infinity;
      for (const p of pa) {
        const d = p[0] * nx + p[1] * ny;
        if (d < aMin) aMin = d;
        if (d > aMax) aMax = d;
      }
      let bMin = Infinity, bMax = -Infinity;
      for (const p of pb) {
        const d = p[0] * nx + p[1] * ny;
        if (d < bMin) bMin = d;
        if (d > bMax) bMax = d;
      }
      if (aMax <= bMin - pad || bMax <= aMin - pad) return false;
    }
  }
  return true;
};

const ASCENT = 0.78;
const DESCENT = 0.24;
const CHAR_W = 0.6; // conservative average advance (em) across Latin, Hebrew, Arabic

const qMark = (lang: string): string => (lang === "ar" ? "؟" : "?");
const uncertainTag = (name: string, lang = "en"): string => {
  const q = qMark(lang);
  return name.endsWith(")") ? `${name}${q}` : `${name} (${q})`;
};

function textWidth(texts: string[], fs: number, letterSpacing = 0, twoLine = false): number {
  if (!twoLine) {
    return Math.max(...texts.map((t) => [...t].length * (CHAR_W * fs + letterSpacing)));
  }
  return Math.max(
    ...texts.map((t) => {
      const lines = splitTwoLines(t);
      return Math.max(...lines.map((ln) => [...ln].length * (CHAR_W * fs + letterSpacing)));
    }),
  );
}

function isMultiLine(texts: string[], twoLine: boolean): boolean {
  return twoLine && texts.some((t) => splitTwoLines(t).length === 2);
}

function boxFor(
  x: number,
  y: number,
  w: number,
  fs: number,
  anchor: Anchor,
  twoLine = false,
  rotation = 0,
): Box {
  const x0 = anchor === "left" ? x : anchor === "right" ? x - w : x - w / 2;
  const base: Box = twoLine
    ? { x0, x1: x0 + w, y0: y - (fs * 2.15) / 2, y1: y + (fs * 2.15) / 2 }
    : { x0, x1: x0 + w, y0: y - ASCENT * fs, y1: y + DESCENT * fs };
  if (!rotation) return base;
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners = [
    [base.x0 - x, base.y0 - y],
    [base.x1 - x, base.y0 - y],
    [base.x1 - x, base.y1 - y],
    [base.x0 - x, base.y1 - y],
  ].map(([dx, dy]) => [x + dx! * cos - dy! * sin, y + dx! * sin + dy! * cos] as const);
  return {
    x0: Math.min(...corners.map((c) => c[0])),
    x1: Math.max(...corners.map((c) => c[0])),
    y0: Math.min(...corners.map((c) => c[1])),
    y1: Math.max(...corners.map((c) => c[1])),
    poly: corners,
  };
}

function lineBoxesFor(
  x: number,
  y: number,
  texts: string[],
  fs: number,
  ls: number,
  anchor: Anchor,
  twoLine: boolean,
  rotation = 0,
): Box[] {
  if (rotation !== 0) {
    return [boxFor(x, y, textWidth(texts, fs, ls, twoLine), fs, anchor, isMultiLine(texts, twoLine), rotation)];
  }
  const split = twoLine ? texts.map(splitTwoLines) : texts.map((t) => [t] as [string]);
  if (!twoLine || !split.some((l) => l.length === 2)) {
    const w = Math.max(...texts.map((t) => [...t].length * (CHAR_W * fs + ls)));
    return [boxFor(x, y, w, fs, anchor, false)];
  }
  const lh = fs * 1.15;
  const w1 = Math.max(...split.filter((l) => l.length === 2).map((l) => [...l[0]].length * (CHAR_W * fs + ls)));
  const w2 = Math.max(...split.filter((l) => l.length === 2).map((l) => [...l[1]!].length * (CHAR_W * fs + ls)));
  const x0 = (w: number) => (anchor === "left" ? x : anchor === "right" ? x - w : x - w / 2);
  const y1 = y - lh * 0.45;
  const y2 = y + lh * 0.55;
  const boxes: Box[] = [
    { x0: x0(w1), x1: x0(w1) + w1, y0: y1 - ASCENT * fs, y1: y1 + DESCENT * fs },
    { x0: x0(w2), x1: x0(w2) + w2, y0: y2 - ASCENT * fs, y1: y2 + DESCENT * fs },
  ];
  const singles = split.filter((l) => l.length === 1);
  if (singles.length) {
    const ws = Math.max(...singles.map((l) => [...l[0]].length * (CHAR_W * fs + ls)));
    boxes.push(boxFor(x, y, ws, fs, anchor, false));
  }
  return boxes;
}

/* --------------------------------- build -------------------------------- */

async function loadI18n(): Promise<Map<string, I18n>> {
  const out = new Map<string, I18n>();
  const dir = path.join(ROOT, "i18n");
  if (!existsSync(dir)) return out;
  for (const f of (await readdir(dir)).filter((f) => f.endsWith(".json")).sort()) {
    out.set(f.replace(/\.json$/, ""), I18n.parse(await readJson(path.join(dir, f))));
  }
  return out;
}

interface PlacedBox {
  id: string;
  box: Box;
}

function namesFor(
  i18n: Map<string, I18n>,
  ns: "places" | "regions",
  id: string,
  era: string,
  useShort = false,
  confidence: Confidence = "high",
): string[] {
  const uncertain = confidence === "disputed" || confidence === "traditional";
  const names = new Set<string>();
  for (const t of i18n.values()) {
    const raw = resolveName(t[ns][id], era, useShort);
    if (raw) names.add(uncertain ? uncertainTag(raw, t._meta.lang) : raw);
  }
  if (names.size === 0) {
    const fallback = id.replace(/_/g, " ");
    names.add(uncertain ? uncertainTag(fallback, "en") : fallback);
  }
  return [...names];
}

async function buildMap(cfgPath: string): Promise<void> {
  const cfg = MapConfig.parse(await readJson<unknown>(cfgPath));
  const { width: W, height: H } = cfg.viewport;
  const i18n = await loadI18n();
  console.log(`Building ${cfg.id}`);

  /* projection fitted to the declared bounds */
  const projection = (cfg.projection.type === "albers" ? geoAlbers() : geoConicConformal())
    .parallels(cfg.projection.parallels)
    .rotate(cfg.projection.rotate);
  const b = cfg.bounds;
  const pts: Pos[] = [];
  for (let lon = b.west; lon <= b.east + 1e-9; lon += 0.02) pts.push([lon, b.south], [lon, b.north]);
  for (let lat = b.south; lat <= b.north + 1e-9; lat += 0.02) pts.push([b.west, lat], [b.east, lat]);
  projection.fitExtent(
    [
      [0, 0],
      [W, H],
    ],
    { type: "MultiPoint", coordinates: pts },
  );
  const project: Project = (p) => projection(p) as Pos;

  /* visible geographic window (the viewport may extend past the bounds) */
  let vw = Infinity,
    ve = -Infinity,
    vs = Infinity,
    vn = -Infinity;
  const edge = (x: number, y: number) => {
    const g = projection.invert!([x, y])!;
    vw = Math.min(vw, g[0]);
    ve = Math.max(ve, g[0]);
    vs = Math.min(vs, g[1]);
    vn = Math.max(vn, g[1]);
  };
  for (let t = 0; t <= 1; t += 0.01) {
    edge(t * W, 0);
    edge(t * W, H);
    edge(0, t * H);
    edge(W, t * H);
  }
  const clipPad = Math.max(CLIP_PAD_DEG, Math.max(ve - vw, vn - vs) * 0.04);
  const clipBox = [vw - clipPad, vs - clipPad, ve + clipPad, vn + clipPad];

  /* scale */
  const [cx, cy] = [W / 2, H / 2];
  const gA = projection.invert!([cx - 50, cy])!;
  const gB = projection.invert!([cx + 50, cy])!;
  const scaleMetersPerUnit = (geoDistance(gA, gB) * EARTH_RADIUS_M) / 100;

  /* source data */
  const sizes: Record<string, number> = {};
  const bundleLayers: any[] = [];
  const geoByLayer = new Map<string, Fc>();
  const loadSource = async (src: string): Promise<Fc> => readJson<Fc>(path.join(DATA, src));

  // Pass 1: simplified land + lakes (needed for region clipping and label masks).
  const landLayer = cfg.layers.find((l) => l.id === "land");
  const lakeLayer = cfg.layers.find((l) => l.id === "water");
  let landFc = landLayer?.source
    ? await clipSimplify(await loadSource(landLayer.source), clipBox, cfg.simplification.coastline_percent, { polygons: true })
    : { type: "FeatureCollection" as const, features: [] };
  if (cfg.simplification.smooth_coastline) landFc = smoothLandFc(landFc);
  const lakeFc = lakeLayer?.source
    ? await clipSimplify(await loadSource(lakeLayer.source), clipBox, cfg.simplification.lakes_percent, { polygons: true })
    : { type: "FeatureCollection" as const, features: [] };
  geoByLayer.set("land", landFc);
  geoByLayer.set("water", lakeFc);
  const landMask = new Mask(landFc.features.flatMap((f) => polyRings(f.geometry, project)));
  const lakeMask = new Mask(lakeFc.features.flatMap((f) => polyRings(f.geometry, project)));
  const isWater = (x: number, y: number) => !landMask.contains(x, y) || lakeMask.contains(x, y);

  // Place features (shared by marker and label layers).
  const places = await readJson<Fc>(path.join(DATA, "places.geojson"));
  const inEra = (f: Feat) => (f.properties.eras as string[] | undefined)?.includes(cfg.era);
  const inView = (x: number, y: number) => x > -4 && x < W + 4 && y > -4 && y < H + 4;

  // Marker obstacles + label boxes gathered up-front so every label sees every marker.
  interface PlaceItem {
    f: Feat;
    layerId: string;
    layerRole?: string;
    layerType: "point" | "label";
    x: number;
    y: number;
    importance: number;
    confidence: Confidence;
  }
  const items: PlaceItem[] = [];
  for (const layer of cfg.layers.filter((l) => l.type === "point" || l.type === "label")) {
    const flt = layer.filter ?? {};
    for (const f of places.features) {
      const p = f.properties;
      if (!inEra(f)) continue;
      if (flt.categories && !flt.categories.includes(p.category)) continue;
      const effImportance = cfg.importanceOverrides?.[p.id] ?? p.importance;
      if (flt.minImportance !== undefined && effImportance < flt.minImportance) continue;
      if (flt.maxImportance !== undefined && effImportance > flt.maxImportance) continue;
      if (flt.includeIds?.length && !flt.includeIds.includes(p.id)) continue;
      if (flt.excludeIds?.length && flt.excludeIds.includes(p.id)) continue;
      const [x, y] = project(f.geometry.coordinates as Pos);
      if (!inView(x, y)) continue;
      items.push({
        f,
        layerId: layer.id,
        layerRole: layer.role,
        layerType: layer.type as "point" | "label",
        x,
        y,
        importance: effImportance,
        confidence: p.confidence ?? "high",
      });
    }
  }

  /* scale bar */
  const pick = (choices: number[], unitM: number) => {
    let best = choices[0]!;
    for (const c of choices) if ((c * unitM) / scaleMetersPerUnit <= 220) best = c;
    return { value: best, length: num1((best * unitM) / scaleMetersPerUnit) };
  };
  const fur = cfg.furniture;
  const km = pick(fur.scaleBar.kmChoices, 1000);
  const mi = pick([5, 10, 20, 30, 50, 100, 200, 250, 300, 500, 1000], 1609.344);
  const sbMaxLen = Math.max(km.length, mi.length);

  /* label placement */
  const FRAME_INSET = 22;
  const hasRegionsWithBorders = cfg.layers.some(
    (l) => (l.id === "regions" || l.role === "regions") && !l.noInnerBorders,
  );
  const maxLegendRows = cfg.legendItems
    ? cfg.legendItems.length +
      (hasRegionsWithBorders && !cfg.legendItems.some((i) => i.symbol === "region_border") ? 1 : 0)
    : 9;
  const MAX_LEGEND_HEIGHT = 40 + maxLegendRows * 20;
  const legendBottom = fur.legend.y + fur.legend.height;
  const legendTop = Math.min(fur.legend.y, legendBottom - MAX_LEGEND_HEIGHT);
  const titleWidths = [...i18n.values()].map((t) => {
    const s = t.maps[cfg.id]?.title ?? cfg.id;
    return Math.max(140, Math.min(W - 150, estimateTitleWidth(s, t._meta.lang, 21) + 36));
  });
  const titleBoxW = titleWidths.length ? Math.max(...titleWidths) : 450;
  const fixedBoxes: Box[] = [
    {
      x0: Math.min(fur.title.x - 6, 34),
      y0: Math.min(fur.title.y - 32, 34),
      x1: Math.max(fur.title.x + titleBoxW, 34 + titleBoxW),
      y1: Math.max(fur.title.y + 10, 78),
    },
    { x0: fur.northArrow.x - 30, y0: fur.northArrow.y - 40, x1: fur.northArrow.x + 30, y1: fur.northArrow.y + 40 },
    {
      x0: fur.scaleBar.x - 10,
      y0: fur.scaleBar.y - 12,
      x1: fur.scaleBar.x + sbMaxLen + 46,
      y1: fur.scaleBar.y + 50,
    },
    { x0: fur.legend.x, y0: legendTop, x1: fur.legend.x + fur.legend.width, y1: legendBottom },
  ];
  const placedBoxes: PlacedBox[] = [];
  const labelOf = new Map<string, LabelPos>();
  const warnings: string[] = [];
  let collisions = 0;

  if (fur.scaleBar.y + 46 > H - FRAME_INSET) {
    collisions++;
    warnings.push(`scaleBar extends too close to bottom frame (y=${fur.scaleBar.y}, max=${H - FRAME_INSET - 46})`);
  }

  // Determine which variant points are active under defaultVariants so inactive variants
  // do not push active labels around during collision placement.
  const isDefaultActive = (it: PlaceItem): boolean => {
    const g = it.f.properties.alternate_group as string | undefined;
    if (!g) return true;
    const def = cfg.defaultVariants[g];
    if (!def || def === "all") return true;
    return it.f.properties.variant === def;
  };

  // Marker obstacles (only active points permanently block labels).
  const pointItems = items.filter((i) => i.layerType === "point");
  const activePointItems = pointItems.filter(isDefaultActive);
  const markerBox = (it: PlaceItem): Box => {
    if (it.layerRole === "capital") {
      const r = cfg.typography.marker["1"] * 1.6 + 1.5;
      return { x0: it.x - r, y0: it.y - r, x1: it.x + r, y1: it.y + r };
    }
    const pad = it.layerRole === "refuge" ? 4.2 : 1.5;
    const r = cfg.typography.marker[String(it.importance) as "1" | "2" | "3"] + pad;
    return { x0: it.x - r, y0: it.y - r, x1: it.x + r, y1: it.y + r };
  };
  const markerBoxes = activePointItems.map(markerBox);

  // Place coords for snapping roads cleanly to exact city markers.
  const placeSnapCoords: Pos[] = activePointItems
    .filter((it) => ["city", "town", "site"].includes(it.f.properties.category))
    .map((it) => it.f.geometry.coordinates as Pos);

  // Road polylines (projected, snapped & smoothed) are soft obstacles: labels prefer not to sit on top of them.
  const roadSegs: Seg[] = [];
  const roadsLayer = cfg.layers.find((l) => l.id === "roads");
  if (roadsLayer?.source) {
    for (const f of (await loadSource(roadsLayer.source)).features) {
      const rawLine = f.geometry.coordinates as Pos[];
      const { pts, pinned } = snapLineToPlaces(rawLine, placeSnapCoords);
      const line = smoothLine(pts.map(project), pinned);
      for (let i = 1; i < line.length; i++) roadSegs.push([line[i - 1]![0], line[i - 1]![1], line[i]![0], line[i]![1]]);
    }
  }
  const routeSegs: Seg[] = [];
  for (const routeLayer of cfg.layers.filter((l) => l.type === "line" && (l.role === "route" || l.id === "routes") && l.source)) {
    for (const f of (await loadSource(routeLayer.source!)).features) {
      const pushRoute = (rawLine: Pos[]) => {
        const { pts, pinned } = routeLayer.snapToPlaces
          ? snapLineToPlaces(rawLine, placeSnapCoords)
          : { pts: rawLine, pinned: new Set<number>() };
        const line = routeLayer.smooth ? smoothLine(pts.map(project), pinned) : pts.map(project);
        for (let i = 1; i < line.length; i++) {
          routeSegs.push([line[i - 1]![0], line[i - 1]![1], line[i]![0], line[i]![1]]);
        }
      };
      if (f.geometry.type === "LineString") pushRoute(f.geometry.coordinates as Pos[]);
      else if (f.geometry.type === "MultiLineString") (f.geometry.coordinates as Pos[][]).forEach(pushRoute);
    }
  }
  // Coastline and lake shore segments (skipping outer clip-box edges outside [2, W-2] x [2, H-2]).
  const inInnerView = (x: number, y: number) => x >= 2 && x <= W - 2 && y >= 2 && y <= H - 2;
  const coastSegs: Seg[] = [];
  for (const fc of [landFc, lakeFc]) {
    for (const f of fc.features) {
      for (const ring of polyRings(f.geometry, project)) {
        for (let i = 1; i < ring.length; i++) {
          const [x1, y1] = ring[i - 1]!;
          const [x2, y2] = ring[i]!;
          if (!inInnerView(x1, y1) && !inInnerView(x2, y2)) continue;
          coastSegs.push([x1, y1, x2, y2]);
        }
      }
    }
  }
  // River segments (clipped & projected; cached in geoByLayer so layer assembly reuses them).
  const filterByIds = (fc: Fc, filter?: { includeIds?: string[]; excludeIds?: string[] }): Fc => {
    let features = fc.features;
    if (filter?.includeIds?.length) {
      const keep = new Set(filter.includeIds);
      features = features.filter((f) => keep.has(String(f.properties?.id ?? "")));
    }
    if (filter?.excludeIds?.length) {
      const drop = new Set(filter.excludeIds);
      features = features.filter((f) => !drop.has(String(f.properties?.id ?? "")));
    }
    return { ...fc, features };
  };
  const smoothRiver = (coords: Pos[]): Pos[] => smoothLine(coords.map(project), new Set(), 1);
  const riverSegs: Seg[] = [];
  const riversLayer = cfg.layers.find((l) => l.id === "rivers");
  if (riversLayer?.source) {
    let riversFc = filterByIds(
      await clipSimplify(
        await loadSource(riversLayer.source),
        clipBox,
        cfg.simplification.rivers_percent,
        { polygons: false },
      ),
      riversLayer.filter,
    );
    if (cfg.qc?.clipRiversToLand && landFc.features.length > 0 && riversFc.features.length > 0) {
      riversFc = await clipToLand(riversFc, landFc);
    }
    geoByLayer.set("rivers", riversFc);
    const pushLine = (coords: Pos[]) => {
      const line = smoothRiver(coords);
      for (let i = 1; i < line.length; i++) riverSegs.push([line[i - 1]![0], line[i - 1]![1], line[i]![0], line[i]![1]]);
    };
    for (const f of riversFc.features) {
      if (f.geometry.type === "LineString") pushLine(f.geometry.coordinates as Pos[]);
      else if (f.geometry.type === "MultiLineString") (f.geometry.coordinates as Pos[][]).forEach(pushLine);
    }
  }
  const roadHits = (box: Box): number => countSegHits(roadSegs, box);
  const routeHits = (box: Box): number => countSegHits(routeSegs, box);
  const riverHits = (box: Box): number => countSegHits(riverSegs, box);
  const coastHits = (box: Box): number => countSegHits(coastSegs, box);
  const markerHits = (box: Box, self?: PlaceItem): number => {
    let hits = 0;
    markerBoxes.forEach((mb, mi) => {
      if (activePointItems[mi] !== self && overlaps(box, mb, 0.5)) hits++;
    });
    return hits;
  };
  const waterFraction = (box: Box): number => {
    let water = 0,
      n = 0;
    for (let sx = box.x0; sx <= box.x1; sx += 6)
      for (let sy = box.y0; sy <= box.y1; sy += 6) {
        n++;
        if (isWater(sx, sy)) water++;
      }
    return water / Math.max(n, 1);
  };
  const outside = (box: Box) =>
    box.x0 < FRAME_INSET || box.x1 > W - FRAME_INSET || box.y0 < FRAME_INSET || box.y1 > H - FRAME_INSET;

  const singleLangNames = (
    langCode: string,
    ns: "places" | "regions",
    id: string,
    useShort: boolean,
    confidence: Confidence,
  ): string[] => {
    const t = i18n.get(langCode);
    if (!t) return namesFor(i18n, ns, id, cfg.era, useShort, confidence);
    const raw = resolveName(t[ns][id], cfg.era, useShort);
    if (!raw) return namesFor(i18n, ns, id, cfg.era, useShort, confidence);
    const uncertain = confidence === "disputed" || confidence === "traditional";
    return [uncertain ? uncertainTag(raw, t._meta.lang) : raw];
  };

  const applyByLang = (
    lp: LabelPos,
    it: PlaceItem,
    id: string,
    isLabel: boolean,
    ns: "places" | "regions",
    useShort: boolean,
    confidence: Confidence,
    fs: number,
    ov: (typeof cfg.labelOverrides)[string] | undefined,
  ): void => {
    if (!cfg.labelOverridesByLang) return;
    for (const [langCode, langMap] of Object.entries(cfg.labelOverridesByLang)) {
      const lov = langMap[id];
      if (!lov) continue;
      const merged = { ...(ov ?? {}), ...lov };
      const anchor: Anchor = merged.anchor ?? lp.anchor;
      const twoLine = merged.twoLine ?? false;
      const langMulti = isMultiLine(singleLangNames(langCode, ns, id, useShort, confidence), twoLine);
      const entry: NonNullable<LabelPos["byLang"]>[string] = {
        x: num1(it.x + merged.dx),
        y: num1(it.y + merged.dy + (isLabel && !langMulti ? fs * 0.35 : 0)),
        anchor,
      };
      if (merged.rotation !== undefined) entry.rotation = merged.rotation;
      if (merged.twoLine !== undefined) entry.twoLine = merged.twoLine;
      if (merged.leader !== undefined) entry.leader = merged.leader;
      lp.byLang ??= {};
      lp.byLang[langCode] = entry;
    }
  };

  // 1) Region + water labels: searched on a small grid around their anchor point, avoiding
  //    markers, map furniture, roads and each other. `labelOverrides` bypass the search.
  const fixedLabels = items
    .filter((i) => i.layerType === "label")
    .sort((a, b) => (a.f.properties.category === "water_label" ? -1 : 1) - (b.f.properties.category === "water_label" ? -1 : 1));
  for (const it of fixedLabels) {
    const id = it.f.properties.id as string;
    const isRegion = it.f.properties.category === "region_label";
    const fs = isRegion ? cfg.typography.region : cfg.typography.water;
    const ls = isRegion ? 3.5 : 0;
    const ns = isRegion ? "regions" : "places";
    const names = namesFor(i18n, ns, id, cfg.era, false, isRegion ? "high" : it.confidence);
    const ov = cfg.labelOverrides[id];
    const twoLine = ov?.twoLine ?? false;
    const multi = isMultiLine(names, twoLine);
    const w = textWidth(names, fs, ls, twoLine);
    let chosen: { x: number; y: number; anchor: Anchor; box: Box };
    if (ov) {
      const anchor: Anchor = ov.anchor ?? "center";
      const x = it.x + ov.dx;
      const y = it.y + ov.dy + (multi ? 0 : fs * 0.35);
      chosen = { x, y, anchor, box: boxFor(x, y, w, fs, anchor, multi, ov.rotation ?? 0) };
    } else {
      const R = isRegion ? 80 : 100;
      const STEP = 8;
      let bestScore = Infinity;
      chosen = { x: it.x, y: it.y + fs * 0.35, anchor: "center", box: boxFor(it.x, it.y + fs * 0.35, w, fs, "center") };
      for (let dx = -R; dx <= R; dx += STEP) {
        for (let dy = -R; dy <= R; dy += STEP) {
          const dist = Math.hypot(dx, dy);
          if (dist > R) continue;
          const x = it.x + dx;
          const y = it.y + dy + fs * 0.35;
          const box = boxFor(x, y, w, fs, "center");
          let score = dist * (isRegion ? 1.2 : 0.8);
          score += markerHits(box) * 1000;
          for (const fb of fixedBoxes) if (overlaps(box, fb, 2)) score += 1000;
          for (const pb of placedBoxes) if (overlaps(box, pb.box, 4)) score += 1000;
          if (outside(box)) score += 5000;
          score += roadHits(box) * (isRegion ? 140 : 60);
          score += routeHits(box) * (isRegion ? 120 : 50);
          score += riverHits(box) * (isRegion ? 180 : 40);
          if (isRegion) score += coastHits(box) * 220;
          const wf = waterFraction(box);
          if (isRegion) score += wf * 300;
          else if (id === "mediterranean_sea") score += (1 - wf) * 500;
          if (score < bestScore) {
            bestScore = score;
            chosen = { x, y, anchor: "center", box };
          }
        }
      }
    }
    const lp: LabelPos = { x: num1(chosen.x), y: num1(chosen.y), anchor: chosen.anchor };
    if (ov?.rotation !== undefined) lp.rotation = ov.rotation;
    if (ov?.twoLine) lp.twoLine = ov.twoLine;
    if (ov?.leader) lp.leader = true;
    applyByLang(lp, it, id, true, ns, false, isRegion ? "high" : it.confidence, fs, ov);
    labelOf.set(`${it.layerId}:${id}`, lp);
    if (outside(chosen.box)) {
      collisions++;
      warnings.push(`${ov ? "override" : "fixed"} label ${id} outside viewport`);
    }
    for (const fb of fixedBoxes) {
      if (overlaps(chosen.box, fb, 0)) {
        collisions++;
        warnings.push(`${ov ? "override" : "fixed"} label ${id} overlaps map furniture`);
      }
    }
    for (const pb of placedBoxes) {
      if (overlaps(chosen.box, pb.box, 0)) {
        collisions++;
        warnings.push(`${ov ? "override" : "fixed"} label ${id} overlaps ${pb.id}`);
      }
    }
    if (markerHits(chosen.box) > 0) {
      collisions++;
      warnings.push(`${ov ? "override" : "fixed"} label ${id} overlaps a marker`);
    }
    placedBoxes.push({ id, box: chosen.box });
  }

  // Sanity check: no settlement should sit inside water.
  let underwaterCount = 0;
  for (const it of pointItems) {
    const id = it.f.properties.id as string;
    const cat = it.f.properties.category as string;
    if (["city", "town", "site"].includes(cat) && isWater(it.x, it.y)) {
      underwaterCount++;
      warnings.push(`point ${id} falls inside water`);
    }
  }

  // Sanity check: no active marker should overlap map furniture.
  for (const it of activePointItems) {
    const mb = markerBox(it);
    const id = it.f.properties.id as string;
    for (const fb of fixedBoxes) {
      if (overlaps(mb, fb, 1)) {
        collisions++;
        warnings.push(`marker ${id} overlaps map furniture`);
        break;
      }
    }
  }

  // 3) Place labels, active points first (most important first), then inactive variants.
  const order = [...pointItems].sort(
    (a, b) =>
      (isDefaultActive(a) ? 0 : 1) - (isDefaultActive(b) ? 0 : 1) ||
      a.importance - b.importance ||
      (a.f.properties.id < b.f.properties.id ? -1 : 1),
  );
  for (const it of order) {
    const id = it.f.properties.id as string;
    const active = isDefaultActive(it);
    const isCapital = it.layerRole === "capital";
    const fs = isCapital ? cfg.typography.place["1"] : cfg.typography.place[String(it.importance) as "1" | "2" | "3"];
    const r = isCapital
      ? cfg.typography.marker["1"] * 1.6 + 1.5
      : cfg.typography.marker[String(it.importance) as "1" | "2" | "3"] + 1.5;
    const altGroup = it.f.properties.alternate_group as string | undefined;
    const useShort = Boolean(altGroup) && active && cfg.defaultVariants[altGroup!] !== "all";
    const names = namesFor(i18n, "places", id, cfg.era, useShort, it.confidence);
    const ov = cfg.labelOverrides[id];
    const twoLine = ov?.twoLine ?? false;
    const multi = isMultiLine(names, twoLine);
    const w = textWidth(names, fs, 0, twoLine);
    const gap = 3;
    if (ov) {
      const anchor: Anchor = ov.anchor ?? "left";
      const x = it.x + ov.dx;
      const y = it.y + ov.dy;
      const box = boxFor(x, y, w, fs, anchor, multi, ov.rotation ?? 0);
      const lp: LabelPos = { x: num1(x), y: num1(y), anchor };
      if (ov.rotation !== undefined) lp.rotation = ov.rotation;
      if (ov.twoLine) lp.twoLine = ov.twoLine;
      if (ov.leader) lp.leader = true;
      applyByLang(lp, it, id, false, "places", useShort, it.confidence, fs, ov);
      labelOf.set(`${it.layerId}:${id}`, lp);
      if (active) {
        if (outside(box)) {
          collisions++;
          warnings.push(`override label ${id} outside viewport`);
        }
        for (const fb of fixedBoxes) {
          if (overlaps(box, fb, 0)) {
            collisions++;
            warnings.push(`override label ${id} overlaps map furniture`);
          }
        }
        for (const pb of placedBoxes) {
          if (overlaps(box, pb.box, 0)) {
            collisions++;
            warnings.push(`override label ${id} overlaps ${pb.id}`);
          }
        }
        if (markerHits(box, it) > 0) {
          collisions++;
          warnings.push(`override label ${id} overlaps a marker`);
        }
        placedBoxes.push({ id, box });
      }
      continue;
    }
    const cands: { anchor: Anchor; x: number; y: number }[] = [
      { anchor: "left", x: it.x + r + gap, y: it.y + 0.35 * fs }, // E
      { anchor: "right", x: it.x - r - gap, y: it.y + 0.35 * fs }, // W
      { anchor: "left", x: it.x + r * 0.7 + gap, y: it.y - r * 0.7 - 1 }, // NE
      { anchor: "right", x: it.x - r * 0.7 - gap, y: it.y - r * 0.7 - 1 }, // NW
      { anchor: "left", x: it.x + r * 0.7 + gap, y: it.y + r * 0.7 + ASCENT * fs }, // SE
      { anchor: "right", x: it.x - r * 0.7 - gap, y: it.y + r * 0.7 + ASCENT * fs }, // SW
      { anchor: "center", x: it.x, y: it.y - r - 3 }, // N
      { anchor: "center", x: it.x, y: it.y + r + ASCENT * fs + 2 }, // S
    ];
    let best: { score: number; c: (typeof cands)[number]; box: Box; hits: number } | undefined;
    cands.forEach((c, idx) => {
      const box = boxFor(c.x, c.y, w, fs, c.anchor);
      let hits = 0;
      for (const o of placedBoxes) if (overlaps(box, o.box)) hits++;
      for (const o of fixedBoxes) if (overlaps(box, o)) hits++;
      hits += markerHits(box, it);
      if (outside(box)) hits += 3;
      const score =
        hits * 1000 +
        waterFraction(box) * 600 +
        coastHits(box) * 200 +
        riverHits(box) * 220 +
        roadHits(box) * 140 +
        routeHits(box) * 120 +
        idx * 4;
      if (!best || score < best.score) best = { score, c, box, hits };
    });
    const chosen = best!;
    if (active && chosen.hits > 0) {
      collisions++;
      warnings.push(`label ${id} has ${chosen.hits} collision(s)`);
    }
    const lp: LabelPos = { x: num1(chosen.c.x), y: num1(chosen.c.y), anchor: chosen.c.anchor };
    applyByLang(lp, it, id, false, "places", useShort, it.confidence, fs, undefined);
    labelOf.set(`${it.layerId}:${id}`, lp);
    if (active) placedBoxes.push({ id, box: chosen.box });
  }

  // 4) Audit "Show all" variant mode: every variant point rendered simultaneously with full default names.
  let allVariantCollisions = 0;
  const allMarkerBoxes = pointItems.map(markerBox);
  const allBoxes: PlacedBox[] = [];
  for (const it of [...fixedLabels, ...pointItems]) {
    const id = it.f.properties.id as string;
    const lp = labelOf.get(`${it.layerId}:${id}`);
    if (!lp) continue;
    const isLabel = it.layerType === "label";
    const isRegion = it.f.properties.category === "region_label";
    const fs = isLabel
      ? isRegion
        ? cfg.typography.region
        : cfg.typography.water
      : it.layerRole === "capital"
        ? cfg.typography.place["1"]
        : cfg.typography.place[String(it.importance) as "1" | "2" | "3"];
    const ls = isRegion ? 3.5 : 0;
    const ns = isRegion ? "regions" : "places";
    const names = namesFor(i18n, ns, id, cfg.era, false, isRegion ? "high" : it.confidence);
    const twoLine = lp.twoLine ?? false;
    const boxes = lineBoxesFor(lp.x, lp.y, names, fs, ls, lp.anchor, twoLine, lp.rotation ?? 0);
    if (boxes.some(outside)) {
      allVariantCollisions++;
      warnings.push(`[all-variants] label ${id} outside viewport`);
    }
    if (fixedBoxes.some((fb) => boxes.some((b) => overlaps(b, fb, 0)))) {
      allVariantCollisions++;
      warnings.push(`[all-variants] label ${id} overlaps map furniture`);
    }
    const hitIds = new Set<string>();
    for (const pb of allBoxes) {
      if (pb.id !== id && !hitIds.has(pb.id) && boxes.some((b) => overlaps(b, pb.box, 0))) {
        hitIds.add(pb.id);
        allVariantCollisions++;
        warnings.push(`[all-variants] label ${id} overlaps ${pb.id}`);
      }
    }
    allMarkerBoxes.forEach((mb, mi) => {
      if (pointItems[mi] !== it && boxes.some((b) => overlaps(b, mb, 0.5))) {
        allVariantCollisions++;
        warnings.push(`[all-variants] label ${id} overlaps marker ${pointItems[mi]!.f.properties.id}`);
      }
    });
    for (const b of boxes) allBoxes.push({ id, box: b });
  }

  // 5) Line-crossing diagnostic audit (non-fatal) over active point + fixed labels.
  const roadCrossingIds: string[] = [];
  const riverCrossingIds: string[] = [];
  const crossingExclude = new Set(["jordan_river", "dead_sea"]);
  for (const pb of placedBoxes) {
    if (crossingExclude.has(pb.id)) continue;
    const shrunk: Box = { x0: pb.box.x0 + 1, y0: pb.box.y0 + 1, x1: pb.box.x1 - 1, y1: pb.box.y1 - 1 };
    if (shrunk.x1 <= shrunk.x0 || shrunk.y1 <= shrunk.y0) continue;
    if (roadHits(shrunk) > 0) roadCrossingIds.push(pb.id);
    if (riverHits(shrunk) > 0) riverCrossingIds.push(pb.id);
  }

  // Build unsmoothed clipped+simplified river segments for region-border pinning.
  const rawRiverSegs: Seg[] = [];
  const cachedRivers = geoByLayer.get("rivers");
  if (cachedRivers) {
    const pushRaw = (coords: Pos[]) => {
      const line = coords.map(project);
      for (let i = 1; i < line.length; i++) rawRiverSegs.push([line[i - 1]![0], line[i - 1]![1], line[i]![0], line[i]![1]]);
    };
    for (const f of cachedRivers.features) {
      if (f.geometry.type === "LineString") pushRaw(f.geometry.coordinates as Pos[]);
      else if (f.geometry.type === "MultiLineString") (f.geometry.coordinates as Pos[][]).forEach(pushRaw);
    }
  }

  /* assemble layers */
  for (const layer of cfg.layers) {
    if (layer.type === "background") {
      bundleLayers.push({ id: layer.id, kind: "background", defaultVisible: layer.defaultVisible });
      continue;
    }
    if (layer.type === "polygon" || layer.type === "line") {
      if (!layer.source) {
        bundleLayers.push({ id: layer.id, kind: layer.type, defaultVisible: layer.defaultVisible, future: layer.future, features: [] });
        continue;
      }
      let fc = geoByLayer.get(layer.id);
      if (!fc) {
        const raw = await loadSource(layer.source);
        const pct =
          layer.id === "rivers"
            ? cfg.simplification.rivers_percent
            : layer.id === "modern_borders"
              ? cfg.simplification.borders_percent
              : 100;
        fc = await clipSimplify(raw, clipBox, pct, {
          innerlines: layer.transform === "innerlines",
          polygons: layer.type === "polygon",
        });
        fc = filterByIds(fc, layer.filter);
        if (layer.clipToLand) fc = await clipToLand(fc, landFc);
        geoByLayer.set(layer.id, fc);
      } else {
        fc = filterByIds(fc, layer.filter);
      }
      let innerBorders: string | undefined;
      const isRegionsLayer = layer.id === "regions" || layer.role === "regions";
      const smoothPolygons = layer.type === "polygon" && layer.smooth === true;
      let ibFc: Fc | undefined;
      const isInlandEmpire =
        layer.role === "empire" &&
        layer.inlandBorderOnly &&
        landFc.features.length > 0 &&
        fc.features.length > 0;
      if (isInlandEmpire) {
        const ibOut = await ms(
          "-i emp.json land.json combine-files -erase emp target=land -merge-layers target=emp,land force -innerlines -o out.json format=geojson precision=0.0001",
          { "emp.json": JSON.stringify(fc), "land.json": JSON.stringify(landFc) },
        );
        ibFc = toFc(JSON.parse(ibOut["out.json"]!));
      } else if (isRegionsLayer && !layer.noInnerBorders && fc.features.length > 1) {
        const ibOut =
          layer.includeOuterLandBorders && landFc.features.length > 0
            ? await ms(
                "-i regions.json land.json combine-files -erase regions target=land -merge-layers target=regions,land force -innerlines -o out.json format=geojson precision=0.0001",
                { "regions.json": JSON.stringify(fc), "land.json": JSON.stringify(landFc) },
              )
            : await ms(
                "-i in.json -innerlines -o out.json format=geojson precision=0.0001",
                { "in.json": JSON.stringify(fc) },
              );
        ibFc = toFc(JSON.parse(ibOut["out.json"]!));
      }
      const lineToRings = (g: Geom): Pos[][] => {
        if (g.type === "LineString") return [(g.coordinates as Pos[]).map(project)];
        if (g.type === "MultiLineString") return (g.coordinates as Pos[][]).map((l) => l.map(project));
        return [];
      };
      const isPinned = smoothPolygons
        ? createRegionPinner({
            width: W,
            height: H,
            rings: fc.features.flatMap((f) => polyRings(f.geometry, project)),
            lines: ibFc ? ibFc.features.flatMap((f) => lineToRings(f.geometry)) : [],
            landSegs: coastSegs,
            riverSegs: rawRiverSegs,
          })
        : undefined;
      if (ibFc) {
        const parts = ibFc.features
          .map((f) =>
            isPinned
              ? lineToRings(f.geometry)
                  .map((l) => roundPolylinePath(l, isPinned))
                  .join("")
              : geometryPath(f.geometry, project),
          )
          .filter(Boolean);
        if (parts.length > 0) innerBorders = parts.join("");
      }
      const features: any[] = [];
      const shouldSmooth = layer.type === "line" && (layer.id === "roads" || layer.smooth === true);
      const shouldSnap = layer.id === "roads" || layer.snapToPlaces === true;
      fc.features.forEach((f, i) => {
        let d: string;
        if (isPinned && (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon")) {
          d = polyRings(f.geometry, project)
            .map((r) => roundPolygonPath(r, isPinned))
            .join("");
        } else if (shouldSmooth && f.geometry.type === "LineString") {
          const { pts, pinned } = shouldSnap
            ? snapLineToPlaces(f.geometry.coordinates as Pos[], placeSnapCoords)
            : { pts: f.geometry.coordinates as Pos[], pinned: new Set<number>() };
          d = ringPath(smoothLine(pts.map(project), pinned), false);
        } else if (shouldSmooth && f.geometry.type === "MultiLineString") {
          d = (f.geometry.coordinates as Pos[][])
            .map((seg) => {
              const { pts, pinned } = shouldSnap
                ? snapLineToPlaces(seg, placeSnapCoords)
                : { pts: seg, pinned: new Set<number>() };
              return ringPath(smoothLine(pts.map(project), pinned), false);
            })
            .join("");
        } else if (layer.id === "rivers" && f.geometry.type === "LineString") {
          d = ringPath(smoothRiver(f.geometry.coordinates as Pos[]), false);
        } else if (layer.id === "rivers" && f.geometry.type === "MultiLineString") {
          d = (f.geometry.coordinates as Pos[][])
            .map((seg) => ringPath(smoothRiver(seg), false))
            .join("");
        } else {
          d = geometryPath(f.geometry, project);
        }
        if (!d) return;
        const conf = f.properties?.confidence as Confidence | undefined;
        const base: any = { id: f.properties?.id ?? `${layer.id}_${i}`, d };
        if (conf && conf !== "high") base.confidence = conf;
        if (layer.type === "polygon" && typeof f.properties?.fill_index === "number") base.fillIndex = f.properties.fill_index;
        if (layer.type === "line") {
          const grp = f.properties?.alternate_group ?? f.properties?.group;
          if (grp) base.group = grp;
          if (f.properties?.variant) base.variant = f.properties.variant;
          if (f.properties?.direction) base.direction = f.properties.direction;
          if (f.properties?.river_class) base.riverClass = f.properties.river_class;
        }
        features.push(base);
      });
      const layerObj: any = { id: layer.id, kind: layer.type, defaultVisible: layer.defaultVisible, features };
      if (layer.role) layerObj.role = layer.role;
      if (innerBorders) layerObj.innerBorders = innerBorders;
      bundleLayers.push(layerObj);
      continue;
    }
    // point / label layers
    const mine = items.filter((i) => i.layerId === layer.id);
    const features = mine.map((it) => {
      const p = it.f.properties;
      const label = labelOf.get(`${layer.id}:${p.id}`)!;
      if (layer.type === "label") {
        const isRegion = p.category === "region_label";
        const o: any = { id: p.id, x: num1(it.x), y: num1(it.y), style: isRegion ? "region" : "water", ns: isRegion ? "regions" : "places", label };
        if (it.confidence !== "high") o.confidence = it.confidence;
        if (it.importance !== 1) o.importance = it.importance;
        if (!isRegion) o.onWater = isWater(label.x, label.y - cfg.typography.water * 0.35);
        return o;
      }
      const o: any = { id: p.id, x: num1(it.x), y: num1(it.y), category: p.category, importance: it.importance, label };
      if (it.confidence !== "high") o.confidence = it.confidence;
      if (p.alternate_group) {
        o.group = p.alternate_group;
        o.variant = p.variant;
      }
      return o;
    });
    const ptLayer: any = { id: layer.id, kind: layer.type, defaultVisible: layer.defaultVisible, features };
    if (layer.type === "point" && layer.role) ptLayer.role = layer.role;
    bundleLayers.push(ptLayer);
  }

  /* automated cartographic QC gates */
  const qc = cfg.qc ?? {
    requireFullRegionCoverage: true,
    checkRegionOverlaps: true,
    checkRegionLabelContainment: true,
    regionLabelAllowOffshoreIds: [],
    checkOffshoreRiverEnds: true,
    clipRiversToLand: false,
    checkOverlandRouteWater: false,
  };
  // 1) Compiled road-in-water (and optional overland route-in-water) check
  //    (3px intervals, skipping coastal markers within 2.5px)
  const checkSegsAgainstWater = (segs: Seg[]): { hits: number; first?: string } => {
    let hits = 0;
    let first: string | undefined;
    for (const [x1, y1, x2, y2] of segs) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.ceil(len / 3));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = x1 + (x2 - x1) * t;
        const y = y1 + (y2 - y1) * t;
        if (x <= 4 || x >= W - 4 || y <= 4 || y >= H - 4) continue;
        if (nearSettlement(x, y)) continue;
        if (isWater(x, y)) {
          hits++;
          if (!first) first = `(${r1(x)}, ${r1(y)})`;
        }
      }
    }
    return { hits, first };
  };
  const settlementPts = activePointItems
    .filter((it) => ["city", "town", "site"].includes(it.f.properties.category))
    .map((it) => [it.x, it.y] as Pos);
  const nearSettlement = (x: number, y: number): boolean =>
    settlementPts.some(([sx, sy]) => Math.hypot(x - sx, y - sy) <= 2.5);
  const { hits: roadWaterHits, first: firstRoadWater } = checkSegsAgainstWater(roadSegs);
  if (roadWaterHits > 0) {
    warnings.push(`roadWaterHits=${roadWaterHits}, first at ${firstRoadWater}`);
  }
  const { hits: routeWaterHits, first: firstRouteWater } = qc.checkOverlandRouteWater
    ? checkSegsAgainstWater(routeSegs)
    : { hits: 0, first: undefined };
  if (routeWaterHits > 0) {
    warnings.push(`routeWaterHits=${routeWaterHits}, first at ${firstRouteWater}`);
  }

  // 2) Offshore river-endpoint check
  let offshoreRiverEnds = 0;
  const clippedRivers = geoByLayer.get("rivers");
  if (qc.checkOffshoreRiverEnds && clippedRivers) {
    const onOrAtShore = (x: number, y: number): boolean =>
      landMask.contains(x, y) ||
      landMask.contains(x + 1, y) ||
      landMask.contains(x - 1, y) ||
      landMask.contains(x, y + 1) ||
      landMask.contains(x, y - 1);
    const checkEnd = (id: string, coord: Pos) => {
      const [x, y] = project(coord);
      if (x > 4 && x < W - 4 && y > 4 && y < H - 4 && !onOrAtShore(x, y)) {
        offshoreRiverEnds++;
        warnings.push(`offshore river endpoint for ${id} at (${r1(x)}, ${r1(y)})`);
      }
    };
    for (const f of clippedRivers.features) {
      const id = String(f.properties?.id ?? "unknown");
      if (f.geometry.type === "LineString") {
        const coords = f.geometry.coordinates as Pos[];
        if (coords.length >= 2) {
          checkEnd(id, coords[0]!);
          checkEnd(id, coords[coords.length - 1]!);
        }
      } else if (f.geometry.type === "MultiLineString") {
        for (const seg of f.geometry.coordinates as Pos[][]) {
          if (seg.length >= 2) {
            checkEnd(id, seg[0]!);
            checkEnd(id, seg[seg.length - 1]!);
          }
        }
      }
    }
  }

  // 3) Interior region gap/overlap check (12px grid)
  let regionGaps = 0;
  let regionOverlaps = 0;
  const clippedRegions = geoByLayer.get("regions");
  if (clippedRegions && clippedRegions.features.length > 0) {
    const regionMasks = clippedRegions.features.map((f) => new Mask(polyRings(f.geometry, project)));
    for (let x = 30; x <= W - 30; x += 12) {
      for (let y = 30; y <= H - 30; y += 12) {
        if (isWater(x, y)) continue;
        let count = 0;
        for (const m of regionMasks) if (m.contains(x, y)) count++;
        if (count === 0 && qc.requireFullRegionCoverage) regionGaps++;
        else if (count > 1 && qc.checkRegionOverlaps) regionOverlaps++;
      }
    }
  }
  if (regionGaps > 0) warnings.push(`regionGaps=${regionGaps}`);
  if (regionOverlaps > 0) warnings.push(`regionOverlaps=${regionOverlaps}`);

  // 4) Region-label containment check: center and +/-42% English label span must lie inside own region polygon.
  let regionOutside = 0;
  if (qc.checkRegionLabelContainment && clippedRegions && clippedRegions.features.length > 0) {
    const allowOffshore = new Set(qc.regionLabelAllowOffshoreIds);
    const regionMaskById = new Map<string, Mask>(
      clippedRegions.features.map((f) => [String(f.properties?.id ?? ""), new Mask(polyRings(f.geometry, project))]),
    );
    const enTr = i18n.get("en");
    for (const it of fixedLabels) {
      if (it.f.properties.category !== "region_label") continue;
      const id = String(it.f.properties.id);
      if (allowOffshore.has(id)) continue;
      const mask = regionMaskById.get(id);
      const lp = labelOf.get(`${it.layerId}:${id}`);
      if (!mask || !lp) continue;
      const fs = cfg.typography.region;
      const cy = lp.y - fs * 0.35;
      const rawEn = resolveName(enTr?.regions[id], cfg.era, false) ?? id;
      const estW = [...rawEn.toUpperCase()].length * (CHAR_W * fs + 3.5);
      const rad = ((lp.rotation ?? 0) * Math.PI) / 180;
      const dx = Math.cos(rad) * (estW * 0.42);
      const dy = Math.sin(rad) * (estW * 0.42);
      const samples: Pos[] = [
        [lp.x - dx, cy - dy],
        [lp.x, cy],
        [lp.x + dx, cy + dy],
      ];
      if (samples.some(([sx, sy]) => !mask.contains(sx, sy))) {
        regionOutside++;
        warnings.push(`region label ${id} extends outside its own region polygon`);
      }
    }
  }

  /* variants (points and lines) */
  const variants: Record<string, { options: string[]; default: string }> = {};
  const addVariant = (g: string | undefined, v: string | undefined) => {
    if (!g || !v) return;
    variants[g] ??= { options: [], default: "" };
    if (!variants[g]!.options.includes(v)) variants[g]!.options.push(v);
  };
  for (const it of pointItems) addVariant(it.f.properties.alternate_group, it.f.properties.variant);
  for (const l of bundleLayers) {
    if (l.kind === "line") {
      for (const f of l.features) addVariant(f.group, f.variant);
    }
  }
  for (const [g, v] of Object.entries(variants)) {
    const def = cfg.defaultVariants[g] ?? v.options[0]!;
    v.default = def;
    v.options.push("all");
  }

  /* neatline graticule ticks */
  const degSpan = Math.max(ve - vw, vn - vs);
  const degStep = degSpan <= 6 ? 1 : degSpan <= 15 ? 2 : 5;
  const graticuleTicks: { edge: "top" | "bottom" | "left" | "right"; pos: number; label: string }[] = [];
  const solveY = (x: number, targetLat: number): number => {
    let lo = 0;
    let hi = H;
    for (let i = 0; i < 32; i++) {
      const mid = (lo + hi) / 2;
      if (projection.invert!([x, mid])![1] > targetLat) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const solveX = (y: number, targetLon: number): number => {
    let lo = 0;
    let hi = W;
    for (let i = 0; i < 32; i++) {
      const mid = (lo + hi) / 2;
      if (projection.invert!([mid, y])![0] < targetLon) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const TICK_INSET = 22;
  for (let lat = Math.ceil(vs / degStep) * degStep; lat < vn; lat += degStep) {
    if (lat <= vs) continue;
    const label = `${Math.abs(lat)}°${lat >= 0 ? "N" : "S"}`;
    const yl = solveY(TICK_INSET, lat);
    if (yl > TICK_INSET + 24 && yl < H - TICK_INSET - 24) graticuleTicks.push({ edge: "left", pos: num1(yl), label });
    const yr = solveY(W - TICK_INSET, lat);
    if (yr > TICK_INSET + 24 && yr < H - TICK_INSET - 24) graticuleTicks.push({ edge: "right", pos: num1(yr), label });
  }
  for (let lon = Math.ceil(vw / degStep) * degStep; lon < ve; lon += degStep) {
    if (lon <= vw) continue;
    const label = `${Math.abs(lon)}°${lon >= 0 ? "E" : "W"}`;
    const xt = solveX(TICK_INSET, lon);
    if (xt > TICK_INSET + 24 && xt < W - TICK_INSET - 24) graticuleTicks.push({ edge: "top", pos: num1(xt), label });
    const xb = solveX(H - TICK_INSET, lon);
    if (xb > TICK_INSET + 24 && xb < W - TICK_INSET - 24) graticuleTicks.push({ edge: "bottom", pos: num1(xb), label });
  }

  const bundle = Bundle.parse({
    id: cfg.id,
    era: cfg.era,
    viewport: cfg.viewport,
    bounds: cfg.bounds,
    scaleMetersPerUnit: Math.round(scaleMetersPerUnit * 10) / 10,
    typography: cfg.typography,
    variants,
    furniture: {
      title: fur.title,
      northArrow: fur.northArrow,
      scaleBar: { x: fur.scaleBar.x, y: fur.scaleBar.y, km, mi },
      legend: fur.legend,
      graticuleTicks,
    },
    ...(cfg.legendItems ? { legendItems: cfg.legendItems } : {}),
    layers: bundleLayers,
  });

  const json = JSON.stringify(bundle);
  const outDir = path.join(ROOT, "dist", "bundles");
  await mkdir(outDir, { recursive: true });
  const outFile = path.join(outDir, `${cfg.id}.bundle.json`);
  await writeFile(outFile, json + "\n");

  for (const l of bundle.layers) sizes[l.id] = "features" in l ? JSON.stringify(l.features).length : 0;
  console.log(`  wrote ${path.relative(ROOT, outFile)}: ${(json.length / 1024).toFixed(1)} KB`);
  console.log(
    "  layer sizes (KB):",
    Object.entries(sizes)
      .map(([k, v]) => `${k}=${(v / 1024).toFixed(1)}`)
      .join(" "),
  );
  console.log(
    `  scale: ${scaleMetersPerUnit.toFixed(1)} m/unit; labels placed: ${order.length}; collisions: ${collisions}; all-variant collisions: ${allVariantCollisions}; underwater: ${underwaterCount}`,
  );
  console.log(
    `  line crossings (diagnostic): roads=${roadCrossingIds.length} [${roadCrossingIds.join(", ")}]; rivers=${riverCrossingIds.length} [${riverCrossingIds.join(", ")}]`,
  );
  console.log(
    `  geometry QC: roadWaterHits=${roadWaterHits}; routeWaterHits=${routeWaterHits}; offshoreRiverEnds=${offshoreRiverEnds}; regionGaps=${regionGaps}; regionOverlaps=${regionOverlaps}; regionOutside=${regionOutside}`,
  );
  for (const w of warnings) console.warn(`  warning: ${w}`);
  if (
    !process.argv.includes("--allow-warnings") &&
    (collisions > 0 ||
      allVariantCollisions > 0 ||
      underwaterCount > 0 ||
      roadWaterHits > 0 ||
      routeWaterHits > 0 ||
      offshoreRiverEnds > 0 ||
      regionGaps > 0 ||
      regionOverlaps > 0 ||
      regionOutside > 0)
  ) {
    throw new Error(
      `${cfg.id} failed layout/geometry audit (collisions=${collisions}, allVariantCollisions=${allVariantCollisions}, underwater=${underwaterCount}, roadWaterHits=${roadWaterHits}, routeWaterHits=${routeWaterHits}, offshoreRiverEnds=${offshoreRiverEnds}, regionGaps=${regionGaps}, regionOverlaps=${regionOverlaps}, regionOutside=${regionOutside})`,
    );
  }
}

async function main(): Promise<void> {
  const only = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const dir = path.join(ROOT, "maps");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".map.json")).sort();
  for (const f of files) {
    if (only && f !== `${only}.map.json`) continue;
    await buildMap(path.join(dir, f));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
