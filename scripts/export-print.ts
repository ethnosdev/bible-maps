/**
 * Exports dist/svg/<map>/<theme>.<lang>.svg to 300-DPI PNG and vector PDF using headless Chromium
 * (HarfBuzz shaping => correct Hebrew/Arabic). Output: dist/png/<map>/..., dist/pdf/<map>/...
 *
 * Page dimensions are derived dynamically from each SVG's viewBox (long side = 10 in).
 * Open-licensed Noto fonts from node_modules/@fontsource/* are embedded as @font-face data URIs
 * so exports are deterministic across OSes and never fall back to proprietary system fonts.
 *
 * Usage: npm run export:print [-- --map <id> --theme <id> --lang <code> --format png|pdf]
 */
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { injectPngDpi } from "./lib/png-dpi.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LONG_SIDE_IN = 10;
const DPI = 300;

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

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Build a single <style> block of @font-face rules with base64-inlined .woff2 files from @fontsource. */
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

function wrap(svg: string, dir: string, lang: string, pageWIn: number, pageHIn: number, fontCss: string): string {
  return `<!doctype html>
<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">
<style>
${fontCss}
  @page { size: ${pageWIn}in ${pageHIn}in; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  svg { display: block; width: ${pageWIn}in; height: ${pageHIn}in; }
</style></head><body>${svg}</body></html>`;
}

async function main(): Promise<void> {
  const mapFilter = arg("map");
  const themeFilter = arg("theme");
  const langFilter = arg("lang");
  const formatFilter = arg("format");

  const fontCss = await buildFontFaceCss();
  const svgRoot = path.join(ROOT, "dist", "svg");
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 960, height: 960 },
    deviceScaleFactor: DPI / 96,
  });
  const page = await context.newPage();
  let count = 0;

  for (const mapId of (await readdir(svgRoot)).sort()) {
    if (mapFilter && mapId !== mapFilter) continue;
    const pngDir = path.join(ROOT, "dist", "png", mapId);
    const pdfDir = path.join(ROOT, "dist", "pdf", mapId);
    await mkdir(pngDir, { recursive: true });
    await mkdir(pdfDir, { recursive: true });
    for (const file of (await readdir(path.join(svgRoot, mapId))).filter((f) => f.endsWith(".svg")).sort()) {
      const [themeId, lang] = file.replace(/\.svg$/, "").split(".") as [string, string];
      if (themeFilter && themeId !== themeFilter) continue;
      if (langFilter && lang !== langFilter) continue;
      const svg = await readFile(path.join(svgRoot, mapId, file), "utf8");
      const { w: W, h: H } = parseViewBox(svg);
      const pageWIn = W >= H ? LONG_SIDE_IN : Number(((W / H) * LONG_SIDE_IN).toFixed(4));
      const pageHIn = H > W ? LONG_SIDE_IN : Number(((H / W) * LONG_SIDE_IN).toFixed(4));
      const px = { w: Math.round(pageWIn * 96), h: Math.round(pageHIn * 96) };
      await page.setViewportSize({ width: px.w, height: px.h });

      const dir = /direction="rtl"/.test(svg) ? "rtl" : "ltr";
      await page.setContent(wrap(svg, dir, lang, pageWIn, pageHIn, fontCss), { waitUntil: "load" });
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
          throw new Error(`Expected embedded font "${fam}" failed to load for ${mapId}/${themeId}.${lang}`);
        }
      }

      const base = `${themeId}.${lang}`;
      if (!formatFilter || formatFilter === "png") {
        const rawPng = await page.screenshot({
          type: "png",
          clip: { x: 0, y: 0, width: px.w, height: px.h },
        });
        await writeFile(path.join(pngDir, `${base}.png`), injectPngDpi(rawPng, DPI));
      }
      if (!formatFilter || formatFilter === "pdf") {
        const pdf = await page.pdf({
          width: `${pageWIn}in`,
          height: `${pageHIn}in`,
          printBackground: true,
          margin: { top: "0", right: "0", bottom: "0", left: "0" },
        });
        await writeFile(path.join(pdfDir, `${base}.pdf`), pdf);
      }
      count++;
      console.log(`exported ${mapId}/${base} (${pageWIn}x${pageHIn}in)`);
    }
  }
  await browser.close();
  console.log(`Exported ${count} map variant(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
