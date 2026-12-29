/**
 * Packages pre-production map archives into dist/release/ for local sharing,
 * CI workflow artifacts, and GitHub Pre-releases.
 *
 * Always creates:
 *   - dist/release/bible-maps-vectors-preprod.zip (bundles, SVGs, i18n, themes)
 *
 * Also creates when dist/pdf/ or dist/png/ exist (after `npm run export:print`):
 *   - dist/release/bible-maps-print-pdf-preprod.zip
 *   - dist/release/bible-maps-print-png-preprod.zip
 *
 * Every archive includes LICENSE (CC0 1.0), SOURCES.md, and PRE_PRODUCTION_NOTICE.txt.
 *
 * Usage: npm run package:release
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RELEASE_DIR = path.join(ROOT, "dist", "release");

const PRE_PRODUCTION_NOTICE = `PUBLIC DOMAIN BIBLE MAPS (CC0) — PRE-PRODUCTION RELEASE NOTICE
==============================================================

STATUS: PRE-PRODUCTION (NOT YET PRODUCTION QUALITY)

These maps are an early pre-production snapshot published so Bible translators,
developers, churches, and reviewers can preview the current 7-map atlas,
inspect the pipeline outputs, and share feedback.

IMPORTANT:
- These maps have NOT yet completed a final visual, cartographic, or scholarly
  audit. Expect potential label overlaps, styling refinements, border/route
  revisions, or translation updates before v1.0.
- See the project README for the full list of items remaining before production:
  https://github.com/ethnosdev/bible-maps#what-needs-to-be-done-before-production-v10
- Interactive web demo:
  https://ethnosdev.github.io/bible-maps/

LICENSE:
Every file in this archive is dedicated to the Public Domain under CC0 1.0
Universal (see LICENSE). Data provenance is documented in SOURCES.md.
`;

async function createZip(zipName: string, stageFn: (stageDir: string) => Promise<void>): Promise<void> {
  const stageDir = path.join(RELEASE_DIR, `_stage_${zipName.replace(/\.zip$/, "")}`);
  const zipPath = path.join(RELEASE_DIR, zipName);
  await rm(stageDir, { recursive: true, force: true });
  await rm(zipPath, { force: true });
  await mkdir(stageDir, { recursive: true });

  await cp(path.join(ROOT, "LICENSE"), path.join(stageDir, "LICENSE"));
  await cp(path.join(ROOT, "SOURCES.md"), path.join(stageDir, "SOURCES.md"));
  await writeFile(path.join(stageDir, "PRE_PRODUCTION_NOTICE.txt"), PRE_PRODUCTION_NOTICE, "utf8");
  await stageFn(stageDir);

  execFileSync("zip", ["-rq", zipPath, "."], { cwd: stageDir, stdio: "inherit" });
  await rm(stageDir, { recursive: true, force: true });
  const { size } = await stat(zipPath);
  console.log(`Packaged ${path.relative(ROOT, zipPath)} (${(size / 1024).toFixed(1)} KB)`);
}

async function main(): Promise<void> {
  await mkdir(RELEASE_DIR, { recursive: true });

  await createZip("bible-maps-vectors-preprod.zip", async (stageDir) => {
    await cp(path.join(ROOT, "dist", "bundles"), path.join(stageDir, "bundles"), { recursive: true });
    await cp(path.join(ROOT, "dist", "svg"), path.join(stageDir, "svg"), { recursive: true });
    await cp(path.join(ROOT, "i18n"), path.join(stageDir, "i18n"), { recursive: true });
    await cp(path.join(ROOT, "themes"), path.join(stageDir, "themes"), { recursive: true });
  });

  const pdfDir = path.join(ROOT, "dist", "pdf");
  if (existsSync(pdfDir)) {
    await createZip("bible-maps-print-pdf-preprod.zip", async (stageDir) => {
      await cp(pdfDir, path.join(stageDir, "pdf"), { recursive: true });
    });
  }

  const pngDir = path.join(ROOT, "dist", "png");
  if (existsSync(pngDir)) {
    await createZip("bible-maps-print-png-preprod.zip", async (stageDir) => {
      await cp(pngDir, path.join(stageDir, "png"), { recursive: true });
    });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
