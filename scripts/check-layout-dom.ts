/**
 * Automated Chromium HarfBuzz DOM layout QC gate.
 * Measures exact transformed OBBs via SVG getBBox() + getCTM() across all rendered
 * default variants and non-default all-toggles-strict variants.
 *
 * Usage:
 *   npm run check:layout [-- --map <id> --theme <id> --lang <code> --strict-warnings]
 */
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { renderSvg } from "./lib/render.js";
import { Bundle, I18n, Theme } from "./lib/schemas.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const FONT_PACKAGES = [
  "noto-sans",
  "noto-sans-hebrew",
  "noto-sans-arabic",
  "noto-serif",
  "noto-serif-hebrew",
  "noto-naskh-arabic",
] as const;

const WEIGHT_CSS = [
  "400.css",
  "600.css",
  "700.css",
  "400-italic.css",
  "600-italic.css",
  "700-italic.css",
] as const;

const ALL_LANGS = ["en", "es", "he", "ar"] as const;

interface Issue {
  variant: string;
  kind:
    | "graticule-clip"
    | "title-overflow"
    | "title-bloat"
    | "legend-overflow"
    | "scalebar-clip"
    | "furniture-overlap"
    | "marker-furniture"
    | "label-overlap"
    | "label-marker"
    | "label-furniture"
    | "label-frame-clip";
  severity: "error" | "warn";
  detail: string;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function buildFontFaceCss(): Promise<string> {
  const chunks: string[] = [];
  for (const pkg of FONT_PACKAGES) {
    const pkgDir = path.join(ROOT, "node_modules", "@fontsource", pkg);
    if (!existsSync(pkgDir)) {
      throw new Error(`Missing devDependency @fontsource/${pkg}. Run npm install.`);
    }
    for (const cssFile of WEIGHT_CSS) {
      const fullCss = path.join(pkgDir, cssFile);
      if (!existsSync(fullCss)) continue;
      let css = await readFile(fullCss, "utf8");
      const urlRe = /url\(\.\/files\/([^)]+\.woff2)\)\s*format\(['"]?woff2['"]?\)/g;
      const replacements = new Map<string, string>();
      for (const m of css.matchAll(urlRe)) {
        const fname = m[1]!;
        if (replacements.has(fname)) continue;
        const buf = await readFile(path.join(pkgDir, "files", fname));
        replacements.set(fname, `data:font/woff2;base64,${buf.toString("base64")}`);
      }
      css = css.replace(urlRe, (_full, fname: string) => `url(${replacements.get(fname)}) format('woff2')`);
      chunks.push(css);
    }
  }
  return chunks.join("\n");
}

function parseViewBox(svg: string): { w: number; h: number } {
  const m = svg.match(/viewBox="[\d.\-]+\s+[\d.\-]+\s+([\d.]+)\s+([\d.]+)"/);
  if (!m) return { w: 1000, h: 1250 };
  return { w: Number(m[1]), h: Number(m[2]) };
}

function wrap(svg: string, dir: string, lang: string, w: number, h: number, fontCss: string): string {
  return `<!doctype html>
<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">
<script>window.__name = (f) => f;</script>
<style>
${fontCss}
  html, body { margin: 0; padding: 0; background: #fff; }
  svg { display: block; width: ${w}px; height: ${h}px; }
</style></head><body>${svg}</body></html>`;
}

async function auditSvg(
  page: import("playwright").Page,
  variant: string,
  svg: string,
  themeId: string,
  lang: string,
  fontCss: string,
  pointLayerIds: string[],
  regionIds: string[],
  strictWarnings: boolean,
): Promise<Issue[]> {
  const { w: W, h: H } = parseViewBox(svg);
  const dir = /direction="rtl"/.test(svg) ? "rtl" : "ltr";
  await page.setViewportSize({ width: Math.ceil(W), height: Math.ceil(H) });
  await page.setContent(wrap(svg, dir, lang, W, H, fontCss), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);

  const isPrint = themeId.startsWith("print-");
  const expectedChecks: [string, string][] = [[isPrint ? "Noto Serif" : "Noto Sans", "A"]];
  if (lang === "he") expectedChecks.push([isPrint ? "Noto Serif Hebrew" : "Noto Sans Hebrew", "א"]);
  if (lang === "ar") expectedChecks.push([isPrint ? "Noto Naskh Arabic" : "Noto Sans Arabic", "م"]);
  for (const [fam, sample] of expectedChecks) {
    const loaded = await page.evaluate(
      ([name, text]) => document.fonts.check(`16px "${name}"`, text),
      [fam, sample] as const,
    );
    if (!loaded) {
      throw new Error(`Expected embedded font "${fam}" failed to load for ${variant}`);
    }
  }

  const rawIssues = await page.evaluate(
    ({ W, H, isPrint, pointLayerIds, regionIds, strictWarnings }) => {
      type Pt = [number, number];
      type Box = { x0: number; y0: number; x1: number; y1: number };
      type Poly = Pt[];
      type Found = {
        kind:
          | "graticule-clip"
          | "title-overflow"
          | "title-bloat"
          | "legend-overflow"
          | "scalebar-clip"
          | "furniture-overlap"
          | "marker-furniture"
          | "label-overlap"
          | "label-marker"
          | "label-furniture"
          | "label-frame-clip";
        severity: "error" | "warn";
        detail: string;
      };

      const svgEl = document.querySelector("svg");
      if (!svgEl) return [] as Found[];
      const svgCtm = svgEl.getCTM();
      if (!svgCtm) return [] as Found[];
      const invSvg = svgCtm.inverse();

      const frameEl = svgEl.querySelector("#map-frame");
      const inset = frameEl ? Number(frameEl.getAttribute("x") ?? "0") : 0;

      const xform = (el: SVGGraphicsElement, x: number, y: number): Pt => {
        const ctm = el.getCTM();
        if (!ctm) return [x, y];
        const m = invSvg.multiply(ctm);
        return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
      };

      const getPoly = (el: SVGGraphicsElement): Poly | null => {
        let bb: DOMRect;
        try {
          bb = el.getBBox();
        } catch {
          return null;
        }
        if (bb.width <= 0 && bb.height <= 0) return null;
        return [
          xform(el, bb.x, bb.y),
          xform(el, bb.x + bb.width, bb.y),
          xform(el, bb.x + bb.width, bb.y + bb.height),
          xform(el, bb.x, bb.y + bb.height),
        ];
      };

      const aabbOf = (p: Poly): Box => ({
        x0: Math.min(p[0]![0], p[1]![0], p[2]![0], p[3]![0]),
        y0: Math.min(p[0]![1], p[1]![1], p[2]![1], p[3]![1]),
        x1: Math.max(p[0]![0], p[1]![0], p[2]![0], p[3]![0]),
        y1: Math.max(p[0]![1], p[1]![1], p[2]![1], p[3]![1]),
      });

      const boxToPoly = (b: Box): Poly => [
        [b.x0, b.y0],
        [b.x1, b.y0],
        [b.x1, b.y1],
        [b.x0, b.y1],
      ];

      const boxOverlapDepth = (a: Box, b: Box): number => {
        const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        return ox > 0 && oy > 0 ? Math.min(ox, oy) : 0;
      };

      const satOverlapDepth = (a: Poly, b: Poly): number => {
        let minOverlap = Infinity;
        const polys = [a, b];
        for (const poly of polys) {
          for (let i = 0; i < poly.length; i++) {
            const p0 = poly[i]!;
            const p1 = poly[(i + 1) % poly.length]!;
            const nx = -(p1[1] - p0[1]);
            const ny = p1[0] - p0[0];
            const len = Math.hypot(nx, ny);
            if (len < 1e-6) continue;
            const ax = nx / len;
            const ay = ny / len;
            let aMin = Infinity,
              aMax = -Infinity;
            for (const p of a) {
              const proj = p[0] * ax + p[1] * ay;
              if (proj < aMin) aMin = proj;
              if (proj > aMax) aMax = proj;
            }
            let bMin = Infinity,
              bMax = -Infinity;
            for (const p of b) {
              const proj = p[0] * ax + p[1] * ay;
              if (proj < bMin) bMin = proj;
              if (proj > bMax) bMax = proj;
            }
            const ov = Math.min(aMax, bMax) - Math.max(aMin, bMin);
            if (ov <= 0) return 0;
            if (ov < minOverlap) minOverlap = ov;
          }
        }
        return minOverlap === Infinity ? 0 : minOverlap;
      };

      const padBox = (b: Box, p: number): Box => ({
        x0: b.x0 - p,
        y0: b.y0 - p,
        x1: b.x1 + p,
        y1: b.y1 + p,
      });

      const fmt = (n: number) => n.toFixed(1);
      const found: Found[] = [];

      // 1) Graticule clip
      for (const el of svgEl.querySelectorAll<SVGGraphicsElement>("#graticule-ticks text")) {
        const poly = getPoly(el);
        if (!poly) continue;
        const b = aabbOf(poly);
        if (b.x0 < 0 || b.y0 < 0 || b.x1 > W || b.y1 > H) {
          found.push({
            kind: "graticule-clip",
            severity: "error",
            detail: `"${el.textContent}" [${fmt(b.x0)},${fmt(b.y0)},${fmt(b.x1)},${fmt(b.y1)}] outside [0,0,${W},${H}]`,
          });
        }
      }

      // Gather furniture boxes
      const furnitureBoxes: { name: string; box: Box }[] = [];
      const titleGroup = svgEl.querySelector<SVGGraphicsElement>("#title-cartouche");
      if (titleGroup) {
        const rectEl = titleGroup.querySelector<SVGGraphicsElement>("rect");
        const rectPoly = rectEl ? getPoly(rectEl) : null;
        if (rectPoly) {
          const rb = aabbOf(rectPoly);
          furnitureBoxes.push({ name: "title-cartouche", box: rb });
          let maxTextW = 0;
          for (const tEl of titleGroup.querySelectorAll<SVGGraphicsElement>("text")) {
            const tp = getPoly(tEl);
            if (!tp) continue;
            const tb = aabbOf(tp);
            maxTextW = Math.max(maxTextW, tb.x1 - tb.x0);
            // 2) Title overflow
            if (tb.x0 < rb.x0 - 0.5 || tb.y0 < rb.y0 - 0.5 || tb.x1 > rb.x1 + 0.5 || tb.y1 > rb.y1 + 0.5) {
              found.push({
                kind: "title-overflow",
                severity: "error",
                detail: `"${tEl.textContent}" overflows #title-cartouche by >0.5px`,
              });
            }
          }
          // 3) Title bloat
          const rectW = rb.x1 - rb.x0;
          if (maxTextW > 0 && rectW > maxTextW + 65) {
            found.push({
              kind: "title-bloat",
              severity: strictWarnings ? "error" : "warn",
              detail: `#title-cartouche width ${fmt(rectW)} > textW ${fmt(maxTextW)} + 65 (+${fmt(rectW - maxTextW)}px)`,
            });
          }
        }
      } else {
        const floatTitle = svgEl.querySelector<SVGGraphicsElement>("#layer-furniture > text");
        const ftp = floatTitle ? getPoly(floatTitle) : null;
        if (ftp) {
          const fb = aabbOf(ftp);
          furnitureBoxes.push({ name: "floating-title", box: fb });
          if (fb.x0 < inset || fb.y0 < inset || fb.x1 > W - inset || fb.y1 > H - inset) {
            found.push({
              kind: "title-overflow",
              severity: "error",
              detail: `floating title "${floatTitle?.textContent}" clips frame inset ${inset}`,
            });
          }
        }
      }

      const northEl = svgEl.querySelector<SVGGraphicsElement>("#north-arrow");
      const northPoly = northEl ? getPoly(northEl) : null;
      if (northPoly) furnitureBoxes.push({ name: "north-arrow", box: aabbOf(northPoly) });

      const sbEl = svgEl.querySelector<SVGGraphicsElement>("#scale-bar");
      const sbPoly = sbEl ? getPoly(sbEl) : null;
      if (sbPoly) {
        const sbBox = aabbOf(sbPoly);
        furnitureBoxes.push({ name: "scale-bar", box: sbBox });
        // 5) Scalebar clip
        const pad = isPrint ? 4 : 0;
        if (
          sbBox.x0 < inset + pad ||
          sbBox.y0 < inset + pad ||
          sbBox.x1 > W - inset - pad ||
          sbBox.y1 > H - inset - pad
        ) {
          found.push({
            kind: "scalebar-clip",
            severity: "error",
            detail: `#scale-bar [${fmt(sbBox.x0)},${fmt(sbBox.y0)},${fmt(sbBox.x1)},${fmt(sbBox.y1)}] violates frame inset ${inset} (pad ${pad})`,
          });
        }
      }

      const legendEl = svgEl.querySelector<SVGGraphicsElement>("#legend");
      if (legendEl) {
        const rectEl = legendEl.querySelector<SVGGraphicsElement>("rect");
        const rectPoly = rectEl ? getPoly(rectEl) : null;
        if (rectPoly) {
          const rb = aabbOf(rectPoly);
          furnitureBoxes.push({ name: "legend", box: rb });
          // 4) Legend overflow
          for (const tEl of legendEl.querySelectorAll<SVGGraphicsElement>("text")) {
            const tp = getPoly(tEl);
            if (!tp) continue;
            const tb = aabbOf(tp);
            if (tb.x0 < rb.x0 - 0.5 || tb.y0 < rb.y0 - 0.5 || tb.x1 > rb.x1 + 0.5 || tb.y1 > rb.y1 + 0.5) {
              found.push({
                kind: "legend-overflow",
                severity: "error",
                detail: `"${tEl.textContent}" overflows #legend rect (text [${fmt(tb.x0)},${fmt(tb.y0)},${fmt(tb.x1)},${fmt(tb.y1)}] vs rect [${fmt(rb.x0)},${fmt(rb.y0)},${fmt(rb.x1)},${fmt(rb.y1)}])`,
              });
            }
          }
        }
      }

      // 6) Furniture overlap
      for (let i = 0; i < furnitureBoxes.length; i++) {
        for (let j = i + 1; j < furnitureBoxes.length; j++) {
          const a = furnitureBoxes[i]!;
          const b = furnitureBoxes[j]!;
          const depth = boxOverlapDepth(a.box, b.box);
          if (depth > 0.5) {
            found.push({
              kind: "furniture-overlap",
              severity: "error",
              detail: `${a.name} overlaps ${b.name} (depth ${fmt(depth)}px)`,
            });
          }
        }
      }

      // Point markers
      const ptLayerSet = new Set(pointLayerIds);
      const markers: { id: string; box: Box }[] = [];
      for (const layerEl of svgEl.querySelectorAll<SVGGElement>("#map-content > g[id^='layer-']")) {
        const lid = layerEl.id.replace(/^layer-/, "");
        if (!ptLayerSet.has(lid)) continue;
        for (const mEl of layerEl.querySelectorAll<SVGGElement>(":scope > g[data-id]")) {
          const mp = getPoly(mEl);
          if (!mp) continue;
          const mb = aabbOf(mp);
          const id = mEl.getAttribute("data-id") ?? "?";
          markers.push({ id, box: mb });
          // 7) Marker-furniture
          for (const fb of furnitureBoxes) {
            const depth = boxOverlapDepth(mb, fb.box);
            if (depth > 0.5) {
              found.push({
                kind: "marker-furniture",
                severity: "error",
                detail: `marker ${id} overlaps ${fb.name} (depth ${fmt(depth)}px)`,
              });
            }
          }
        }
      }

      // Map labels (point + label layers, splitting multi-line tspans)
      const regionSet = new Set(regionIds);
      const labels: { id: string; text: string; isRegion: boolean; poly: Poly }[] = [];
      for (const layerEl of svgEl.querySelectorAll<SVGGElement>("#map-content > g[id^='layer-']")) {
        if (layerEl.id === "layer-furniture") continue;
        for (const tEl of layerEl.querySelectorAll<SVGGraphicsElement>(":scope > text[data-id]")) {
          const id = tEl.getAttribute("data-id") ?? "?";
          const isRegion = regionSet.has(id) && tEl.hasAttribute("letter-spacing");
          const tspans = tEl.querySelectorAll<SVGGraphicsElement>("tspan");
          if (tspans.length > 0) {
            for (const sp of tspans) {
              const p = getPoly(sp);
              if (p) labels.push({ id, text: sp.textContent ?? "", isRegion, poly: p });
            }
          } else {
            const p = getPoly(tEl);
            if (p) labels.push({ id, text: tEl.textContent ?? "", isRegion, poly: p });
          }
        }
      }

      const frameMinX = inset + 2;
      const frameMinY = inset + 2;
      const frameMaxX = W - inset - 2;
      const frameMaxY = H - inset - 2;

      for (let i = 0; i < labels.length; i++) {
        const la = labels[i]!;
        const ba = aabbOf(la.poly);

        // 11) Label frame clip
        const clipDepth = Math.max(
          frameMinX - ba.x0,
          frameMinY - ba.y0,
          ba.x1 - frameMaxX,
          ba.y1 - frameMaxY,
        );
        if (clipDepth > 0.8) {
          found.push({
            kind: "label-frame-clip",
            severity: "error",
            detail: `${la.id} ("${la.text}") clips frame by ${fmt(clipDepth)}px`,
          });
        }

        // 10) Label vs furniture
        for (const fb of furnitureBoxes) {
          const depth = satOverlapDepth(la.poly, boxToPoly(fb.box));
          if (depth > 0.8) {
            found.push({
              kind: "label-furniture",
              severity: "error",
              detail: `${la.id} ("${la.text}") overlaps ${fb.name} (depth ${fmt(depth)}px)`,
            });
          }
        }

        if (la.isRegion) continue;

        // 9) Non-region label vs markers (with 1.0px marker pad)
        for (const m of markers) {
          if (m.id === la.id) continue;
          const depth = satOverlapDepth(la.poly, boxToPoly(padBox(m.box, 1.0)));
          if (depth > 0.8) {
            found.push({
              kind: "label-marker",
              severity: "error",
              detail: `${la.id} ("${la.text}") overlaps marker ${m.id} (depth ${fmt(depth)}px)`,
            });
          }
        }

        // 8) Non-region label vs non-region label
        for (let j = i + 1; j < labels.length; j++) {
          const lb = labels[j]!;
          if (lb.isRegion || lb.id === la.id) continue;
          const depth = satOverlapDepth(la.poly, lb.poly);
          if (depth > 0.8) {
            found.push({
              kind: "label-overlap",
              severity: "error",
              detail: `${la.id} ("${la.text}") overlaps ${lb.id} ("${lb.text}") (depth ${fmt(depth)}px)`,
            });
          }
        }
      }

      return found;
    },
    { W, H, isPrint, pointLayerIds, regionIds, strictWarnings },
  );

  return rawIssues.map((r) => ({ variant, ...r }));
}

async function main(): Promise<void> {
  const mapFilter = arg("map");
  const themeFilter = arg("theme");
  const langFilter = arg("lang");
  const strictWarnings = process.argv.includes("--strict-warnings");

  const fontCss = await buildFontFaceCss();
  const svgRoot = path.join(ROOT, "dist", "svg");
  const bundleDir = path.join(ROOT, "dist", "bundles");
  const i18nDir = path.join(ROOT, "i18n");
  const themeDir = path.join(ROOT, "themes");

  const i18nMap = new Map<string, I18n>();
  for (const lang of ALL_LANGS) {
    i18nMap.set(lang, I18n.parse(JSON.parse(await readFile(path.join(i18nDir, `${lang}.json`), "utf8"))));
  }
  const en = i18nMap.get("en")!;
  const printColorTheme = Theme.parse(JSON.parse(await readFile(path.join(themeDir, "print-color.json"), "utf8")));

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1250, height: 1250 } });
  const page = await context.newPage();

  const allIssues: Issue[] = [];
  let checkedVariants = 0;

  const mapIds = (await readdir(bundleDir))
    .filter((f) => f.endsWith(".bundle.json"))
    .map((f) => f.replace(/\.bundle\.json$/, ""))
    .sort();

  for (const mapId of mapIds) {
    if (mapFilter && mapId !== mapFilter) continue;
    const bundle = Bundle.parse(JSON.parse(await readFile(path.join(bundleDir, `${mapId}.bundle.json`), "utf8")));
    const pointLayerIds = bundle.layers.filter((l) => l.kind === "point").map((l) => l.id);
    const regionIds = bundle.layers
      .filter((l) => l.kind === "label")
      .flatMap((l) => l.features.filter((f) => f.style === "region").map((f) => f.id));

    const mapIssues: Issue[] = [];
    let mapVariants = 0;

    // 1) Default rendered SVGs from dist/svg/<map>/<theme>.<lang>.svg
    const mapSvgDir = path.join(svgRoot, mapId);
    if (existsSync(mapSvgDir)) {
      for (const file of (await readdir(mapSvgDir)).filter((f) => f.endsWith(".svg")).sort()) {
        const [themeId, lang] = file.replace(/\.svg$/, "").split(".") as [string, string];
        if (themeFilter && themeId !== themeFilter) continue;
        if (langFilter && lang !== langFilter) continue;
        const svg = await readFile(path.join(mapSvgDir, file), "utf8");
        const issues = await auditSvg(
          page,
          `${mapId}/${themeId}.${lang}`,
          svg,
          themeId,
          lang,
          fontCss,
          pointLayerIds,
          regionIds,
          strictWarnings,
        );
        mapIssues.push(...issues);
        mapVariants++;
        checkedVariants++;
      }
    }

    // 2) Non-default all-toggles-strict on print-color across all 4 languages
    if (!themeFilter || themeFilter === "print-color") {
      const allNonFutureLayers = new Set(
        bundle.layers.filter((l) => !(l.kind === "polygon" && l.future)).map((l) => l.id),
      );
      const allVariants = Object.fromEntries(Object.keys(bundle.variants).map((g) => [g, "all"]));
      for (const lang of ALL_LANGS) {
        if (langFilter && lang !== langFilter) continue;
        const svg = renderSvg(
          bundle,
          i18nMap.get(lang)!,
          printColorTheme,
          {
            visibleLayers: allNonFutureLayers,
            variants: allVariants,
            showUncertain: true,
            strictCertainty: true,
          },
          en,
        );
        const issues = await auditSvg(
          page,
          `${mapId}/print-color.${lang}[all-toggles-strict]`,
          svg,
          "print-color",
          lang,
          fontCss,
          pointLayerIds,
          regionIds,
          strictWarnings,
        );
        mapIssues.push(...issues);
        mapVariants++;
        checkedVariants++;
      }
    }

    const errs = mapIssues.filter((i) => i.severity === "error");
    const warns = mapIssues.filter((i) => i.severity === "warn");
    console.log(`[${mapId}] checked ${mapVariants} variant(s): ${errs.length} error(s), ${warns.length} warning(s)`);
    for (const iss of mapIssues) {
      const tag = iss.severity === "error" ? "ERROR" : "WARN";
      console.log(`  ${tag} ${iss.variant} ${iss.kind}: ${iss.detail}`);
    }
    allIssues.push(...mapIssues);
  }

  await browser.close();

  const totalErrs = allIssues.filter((i) => i.severity === "error").length;
  const totalWarns = allIssues.filter((i) => i.severity === "warn").length;
  console.log(`\nLayout DOM QC summary: ${checkedVariants} variant(s), ${totalErrs} error(s), ${totalWarns} warning(s).`);
  if (totalErrs > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
