/**
 * Renders dist/bundles/<map>.bundle.json + i18n/<lang>.json + themes/<theme>.json
 * to layered SVGs at dist/svg/<map>/<theme>.<lang>.svg.
 *
 * Usage: npm run render:svg [-- --map <id> --theme <id> --lang <code>]
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderSvg } from "./lib/render.js";
import { Bundle, I18n, Theme } from "./lib/schemas.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function loadAll<T>(dir: string, parse: (v: unknown) => T): Promise<Map<string, T>> {
  const out = new Map<string, T>();
  for (const f of (await readdir(dir)).filter((f) => f.endsWith(".json")).sort()) {
    out.set(f.replace(/\.json$/, ""), parse(JSON.parse(await readFile(path.join(dir, f), "utf8"))));
  }
  return out;
}

async function main(): Promise<void> {
  const mapFilter = arg("map");
  const themeFilter = arg("theme");
  const langFilter = arg("lang");

  const themes = await loadAll(path.join(ROOT, "themes"), (v) => Theme.parse(v));
  const langs = await loadAll(path.join(ROOT, "i18n"), (v) => I18n.parse(v));
  const en = langs.get("en");
  const bundleDir = path.join(ROOT, "dist", "bundles");
  let count = 0;

  for (const file of (await readdir(bundleDir)).filter((f) => f.endsWith(".bundle.json")).sort()) {
    const bundle = Bundle.parse(JSON.parse(await readFile(path.join(bundleDir, file), "utf8")));
    if (mapFilter && bundle.id !== mapFilter) continue;
    const outDir = path.join(ROOT, "dist", "svg", bundle.id);
    await mkdir(outDir, { recursive: true });
    for (const [themeId, theme] of themes) {
      if (themeFilter && themeId !== themeFilter) continue;
      for (const [lang, tr] of langs) {
        if (langFilter && lang !== langFilter) continue;
        const svg = renderSvg(bundle, tr, theme, {}, en);
        await writeFile(path.join(outDir, `${themeId}.${lang}.svg`), svg + "\n");
        count++;
      }
    }
  }
  console.log(`Rendered ${count} SVG file(s) to dist/svg/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
