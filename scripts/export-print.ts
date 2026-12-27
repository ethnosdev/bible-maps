/**
 * Exports dist/svg/<map>/<theme>.<lang>.svg to 300-DPI PNG and vector PDF using headless Chromium
 * (HarfBuzz shaping => correct Hebrew/Arabic). Output: dist/png/<map>/..., dist/pdf/<map>/...
 *
 * Page size is 8 x 10 in (the viewport aspect ratio is 4:5), so a 2400 x 3000 px PNG is 300 DPI.
 *
 * Usage: npm run export:print [-- --map <id> --theme <id> --lang <code> --format png|pdf]
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGE_W_IN = 8;
const PAGE_H_IN = 10;
const DPI = 300;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function wrap(svg: string, dir: string, lang: string): string {
  return `<!doctype html>
<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8">
<style>
  @page { size: ${PAGE_W_IN}in ${PAGE_H_IN}in; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  svg { display: block; width: ${PAGE_W_IN}in; height: ${PAGE_H_IN}in; }
</style></head><body>${svg}</body></html>`;
}

async function main(): Promise<void> {
  const mapFilter = arg("map");
  const themeFilter = arg("theme");
  const langFilter = arg("lang");
  const formatFilter = arg("format");

  const svgRoot = path.join(ROOT, "dist", "svg");
  const browser = await chromium.launch();
  const px = { w: PAGE_W_IN * 96, h: PAGE_H_IN * 96 }; // CSS px at 96 dpi
  const context = await browser.newContext({
    viewport: { width: px.w, height: px.h },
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
      const dir = /direction="rtl"/.test(svg) ? "rtl" : "ltr";
      await page.setContent(wrap(svg, dir, lang), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const base = `${themeId}.${lang}`;
      if (!formatFilter || formatFilter === "png") {
        await page.screenshot({ path: path.join(pngDir, `${base}.png`), type: "png", clip: { x: 0, y: 0, width: px.w, height: px.h } });
      }
      if (!formatFilter || formatFilter === "pdf") {
        const pdf = await page.pdf({ width: `${PAGE_W_IN}in`, height: `${PAGE_H_IN}in`, printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
        await writeFile(path.join(pdfDir, `${base}.pdf`), pdf);
      }
      count++;
      console.log(`exported ${mapId}/${base}`);
    }
  }
  await browser.close();
  console.log(`Exported ${count} map variant(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
