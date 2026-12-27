/**
 * Bootstraps i18n/<lang>.json place names from Wikidata (CC0) labels.
 *
 * For every feature in data/places.geojson that has a `wikidata_qid` (and is not a region label),
 * fills in `places[<id>]` for each target language ONLY if that entry is missing, so hand-curated
 * names are never overwritten. Places with no Wikidata label in the language fall back to English
 * and are listed in `_meta.fallback` so translators can find them.
 *
 * Usage: npm run fetch:i18n [-- --langs he,ar,es]
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { I18n } from "./lib/schemas.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://www.wikidata.org/w/api.php";
const UA = "bible-maps-cc0/0.1 (public-domain Bible maps; https://github.com/ethnosdev)";
const BATCH = 40;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function getJson(url: string): Promise<any> {
  for (let attempt = 0; attempt < 8; attempt++) {
    await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.ok) return res.json();
    const wait = Number(res.headers.get("retry-after") ?? 0) || 20 * (attempt + 1);
    console.warn(`Wikidata HTTP ${res.status}; retrying in ${wait}s`);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
  throw new Error(`Wikidata request failed: ${url}`);
}

async function main(): Promise<void> {
  const langs = (arg("langs") ?? "he,ar,es").split(",");
  const places = JSON.parse(await readFile(path.join(ROOT, "data", "places.geojson"), "utf8"));
  const targets: { id: string; qid: string }[] = places.features
    .filter((f: any) => f.properties.wikidata_qid && f.properties.category !== "region_label")
    .map((f: any) => ({ id: f.properties.id, qid: f.properties.wikidata_qid }));

  // QID -> { lang -> label }
  const labels = new Map<string, Record<string, string>>();
  for (let i = 0; i < targets.length; i += BATCH) {
    const ids = targets.slice(i, i + BATCH).map((t) => t.qid);
    const url = `${API}?action=wbgetentities&ids=${ids.join("|")}&props=labels&languages=${langs.join("|")}&format=json`;
    const json = await getJson(url);
    for (const [qid, ent] of Object.entries<any>(json.entities ?? {})) {
      const m: Record<string, string> = {};
      for (const [l, v] of Object.entries<any>(ent.labels ?? {})) m[l] = v.value;
      labels.set(qid, m);
    }
  }

  const en = I18n.parse(JSON.parse(await readFile(path.join(ROOT, "i18n", "en.json"), "utf8")));
  for (const lang of langs) {
    const file = path.join(ROOT, "i18n", `${lang}.json`);
    const tr = I18n.parse(JSON.parse(await readFile(file, "utf8")));
    const fallback = new Set(tr._meta.fallback ?? []);
    let added = 0;
    for (const { id, qid } of targets) {
      if (tr.places[id] !== undefined) continue;
      const label = labels.get(qid)?.[lang];
      if (label) {
        tr.places[id] = label;
        fallback.delete(id);
        added++;
      } else {
        const e = en.places[id];
        tr.places[id] = typeof e === "string" ? e : (e?.default ?? id);
        fallback.add(id);
      }
    }
    tr._meta.fallback = [...fallback].sort();
    if (tr._meta.fallback.length === 0) delete tr._meta.fallback;
    await writeFile(file, JSON.stringify(tr, null, 2) + "\n");
    console.log(`${lang}: added ${added} Wikidata label(s); ${fallback.size} English fallback(s)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
