/**
 * Copies compiled bundles, translations and themes from the single source of truth
 * (dist/bundles/, i18n/, themes/) into consumer apps:
 *   - web-demo/public/data/
 *   - packages/flutter_bible_maps/example/assets/
 *
 * Also writes a manifest.json listing available maps, themes and languages.
 *
 * Usage: npm run sync:assets
 */
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const TARGETS = [
  path.join(ROOT, "web-demo", "public", "data"),
  path.join(ROOT, "packages", "flutter_bible_maps", "example", "assets"),
];

async function jsonFiles(dir: string, suffix = ".json"): Promise<string[]> {
  return (await readdir(dir))
    .filter((f) => f.endsWith(suffix))
    .sort();
}

async function main(): Promise<void> {
  const bundleDir = path.join(ROOT, "dist", "bundles");
  const i18nDir = path.join(ROOT, "i18n");
  const themesDir = path.join(ROOT, "themes");

  const bundles = (await jsonFiles(bundleDir, ".bundle.json")).map((f) => f.replace(/\.bundle\.json$/, ""));
  const languages = (await jsonFiles(i18nDir)).map((f) => f.replace(/\.json$/, ""));
  const themes = (await jsonFiles(themesDir)).map((f) => f.replace(/\.json$/, ""));

  const langMeta = await Promise.all(
    languages.map(async (code) => {
      const data = JSON.parse(await readFile(path.join(i18nDir, `${code}.json`), "utf8"));
      return { code, name: data._meta.name as string, dir: data._meta.dir as "ltr" | "rtl" };
    }),
  );

  const manifest = { maps: bundles, themes, languages: langMeta };

  for (const target of TARGETS) {
    await rm(target, { recursive: true, force: true });
    await mkdir(path.join(target, "bundles"), { recursive: true });
    await mkdir(path.join(target, "i18n"), { recursive: true });
    await mkdir(path.join(target, "themes"), { recursive: true });

    await cp(bundleDir, path.join(target, "bundles"), { recursive: true });
    await cp(i18nDir, path.join(target, "i18n"), { recursive: true });
    await cp(themesDir, path.join(target, "themes"), { recursive: true });
    await writeFile(path.join(target, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    console.log(`Synced assets to ${path.relative(ROOT, target)}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
