import { renderSvg, type RenderOptions } from "../../scripts/lib/render.js";
import type { Bundle, I18n, MapConfig, Theme } from "../../scripts/lib/schemas.js";
import { fetchBundle, fetchI18n, fetchMapConfig, fetchTheme } from "./api.js";
import { scanRenderedSvgCollisions } from "./collision.js";
import {
  annotationBadgePos,
  annotationBBox,
  createInverseProjector,
  dxDyToSvgXY,
  extractLabelMetas,
  findNearbyFeatures,
  isActuallyMultiLine,
  num1,
  resolveBundleLabelForLang,
} from "./geometry.js";
import { patchBundleWithEdits, toMapJsonOverride, type MapJsonLabelOverride } from "./patch-bundle.js";
import { countMapFindings } from "./state.js";
import type { Annotation, AuditSession, CollisionHit, LabelEdit, MapAuditData, ViewContext } from "./types.js";

const fontCssCache = new Map<string, string>();

function parseUnicodeRanges(rangeText: string): [number, number][] {
  const intervals: [number, number][] = [];
  for (const part of rangeText.split(",")) {
    const token = part.trim().replace(/^U\+/i, "");
    if (!token) continue;
    if (token.includes("?")) {
      const start = Number.parseInt(token.replace(/\?/g, "0"), 16);
      const end = Number.parseInt(token.replace(/\?/g, "F"), 16);
      if (Number.isFinite(start) && Number.isFinite(end)) intervals.push([start, end]);
    } else if (token.includes("-")) {
      const [a, b] = token.split("-");
      const start = Number.parseInt(a!, 16);
      const end = Number.parseInt(b!, 16);
      if (Number.isFinite(start) && Number.isFinite(end)) intervals.push([start, end]);
    } else {
      const cp = Number.parseInt(token, 16);
      if (Number.isFinite(cp)) intervals.push([cp, cp]);
    }
  }
  return intervals;
}

function isUnicodeRangeWanted(rangeText: string, lang: string): boolean {
  if (!rangeText.trim()) return true;
  const intervals = parseUnicodeRanges(rangeText);
  if (intervals.length === 0) return true;
  const has = (cp: number) => intervals.some(([s, e]) => cp >= s && cp <= e);
  if (has(0x00e9)) return true;
  if (lang === "he" && has(0x05d0)) return true;
  if (lang === "ar" && has(0x0627)) return true;
  return false;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
}

async function buildEmbeddedFontCss(theme: Theme, lang: string): Promise<string> {
  const key = `${theme.print ? "serif" : "sans"}:${lang}`;
  const cached = fontCssCache.get(key);
  if (cached !== undefined) return cached;

  const wanted = new Set<string>([theme.print ? "Noto Serif" : "Noto Sans"]);
  if (lang === "he") wanted.add(theme.print ? "Noto Serif Hebrew" : "Noto Sans Hebrew");
  if (lang === "ar") wanted.add(theme.print ? "Noto Naskh Arabic" : "Noto Sans Arabic");

  const rules: string[] = [];
  const urlDataCache = new Map<string, string>();
  const urlRe = /url\((['"]?)([^'")]+)\1\)/g;

  for (const sheet of Array.from(document.styleSheets)) {
    let cssRules: CSSRuleList;
    try {
      cssRules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(cssRules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const fam = rule.style.getPropertyValue("font-family").replace(/['"]/g, "").trim();
      if (!wanted.has(fam)) continue;
      const unicodeRange = rule.style.getPropertyValue("unicode-range");
      if (!isUnicodeRangeWanted(unicodeRange, lang)) continue;
      let text = rule.cssText;
      const matches = [...text.matchAll(urlRe)];
      for (const m of matches) {
        const rawUrl = m[2]!;
        if (rawUrl.startsWith("data:")) continue;
        const absUrl = new URL(rawUrl, sheet.href ?? window.location.href).href;
        if (!urlDataCache.has(absUrl)) {
          const res = await fetch(absUrl);
          if (!res.ok) continue;
          urlDataCache.set(absUrl, await blobToDataUrl(await res.blob()));
        }
        const dataUrl = urlDataCache.get(absUrl);
        if (dataUrl) text = text.split(rawUrl).join(dataUrl);
      }
      rules.push(text);
    }
  }
  const combined = rules.join("\n");
  fontCssCache.set(key, combined);
  return combined;
}

function escXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Build SVG markup for moved-label ghosts/arrows and numbered red annotations. */
export function buildAuditOverlaySvg(
  bundle: Bundle,
  mapData: MapAuditData,
  tr: I18n,
  fallback: I18n | undefined,
  view: ViewContext,
  includeGhosts = true,
): string {
  const parts: string[] = [`<g id="audit-report-overlay">`];
  const metas = extractLabelMetas(bundle, tr, fallback, {
    variants: view.variants,
    strictCertainty: view.strictCertainty,
  });

  if (includeGhosts) {
    const editedIds = new Set<string>([
      ...Object.keys(mapData.globalEdits),
      ...Object.keys(mapData.langEdits[view.lang] ?? {}),
    ]);
    for (const id of editedIds) {
      const meta = metas.get(id);
      if (!meta) continue;
      const edit = mapData.langEdits[view.lang]?.[id] ?? mapData.globalEdits[id];
      if (!edit) continue;
      const orig = resolveBundleLabelForLang(meta.origLabel, view.lang);
      const multi = isActuallyMultiLine(meta.displayName, edit.twoLine);
      const next = dxDyToSvgXY(meta, edit.dx, edit.dy, multi);
      const dist = Math.hypot(next.x - orig.x, next.y - orig.y);
      if (dist >= 1) {
        parts.push(
          `<circle cx="${num1(orig.x)}" cy="${num1(orig.y)}" r="3.5" fill="none" stroke="#2563eb" stroke-width="1.4" stroke-dasharray="2 2" opacity="0.75"/>`,
        );
        parts.push(
          `<line x1="${num1(orig.x)}" y1="${num1(orig.y)}" x2="${num1(next.x)}" y2="${num1(next.y)}" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.75"/>`,
        );
        // Small arrowhead at destination
        const ang = Math.atan2(next.y - orig.y, next.x - orig.x);
        const ax = next.x - Math.cos(ang - 0.5) * 7;
        const ay = next.y - Math.sin(ang - 0.5) * 7;
        const bx = next.x - Math.cos(ang + 0.5) * 7;
        const by = next.y - Math.sin(ang + 0.5) * 7;
        parts.push(
          `<path d="M${num1(ax)},${num1(ay)} L${num1(next.x)},${num1(next.y)} L${num1(bx)},${num1(by)}" fill="none" stroke="#2563eb" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>`,
        );
      }
    }
  }

  for (const ann of mapData.annotations) {
    const badgeR = 11;
    const { x: badgeX, y: badgeY } = annotationBadgePos(ann, badgeR, bundle.viewport);
    if (ann.kind === "ellipse") {
      parts.push(
        `<ellipse cx="${num1(ann.cx)}" cy="${num1(ann.cy)}" rx="${num1(ann.rx)}" ry="${num1(ann.ry)}" fill="rgba(220,38,38,0.08)" stroke="#ffffff" stroke-width="5.2" stroke-opacity="0.8"/>`,
      );
      parts.push(
        `<ellipse cx="${num1(ann.cx)}" cy="${num1(ann.cy)}" rx="${num1(ann.rx)}" ry="${num1(ann.ry)}" fill="none" stroke="#dc2626" stroke-width="2.8"/>`,
      );
    } else if (ann.points.length >= 2) {
      const d = `M${ann.points.map(([x, y]) => `${num1(x)},${num1(y)}`).join("L")}`;
      parts.push(
        `<path d="${d}" fill="none" stroke="#ffffff" stroke-width="5.4" stroke-opacity="0.8" stroke-linecap="round" stroke-linejoin="round"/>`,
      );
      parts.push(
        `<path d="${d}" fill="none" stroke="#dc2626" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
      );
    }
    parts.push(
      `<g direction="ltr">` +
        `<circle cx="${badgeX}" cy="${badgeY}" r="11" fill="#dc2626" stroke="#ffffff" stroke-width="2"/>` +
        `<text x="${badgeX}" y="${num1(badgeY + 4)}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="12" font-weight="700" fill="#ffffff">${escXml(String(ann.number))}</text>` +
        `</g>`,
    );
  }

  parts.push(`</g>`);
  return parts.join("");
}

/** Rasterize an annotated SVG view into a 2x PNG data URL with embedded Noto fonts. */
export async function renderAnnotatedPng(
  bundle: Bundle,
  mapData: MapAuditData,
  tr: I18n,
  fallback: I18n | undefined,
  theme: Theme,
  view: ViewContext,
): Promise<string> {
  const renderOpts: RenderOptions = {
    visibleLayers: new Set(view.visibleLayers),
    variants: view.variants,
    showUncertain: view.showUncertain,
    strictCertainty: view.strictCertainty,
  };
  const patched = patchBundleWithEdits(bundle, mapData, tr, fallback, {
    variants: view.variants,
    strictCertainty: view.strictCertainty,
  });
  let rawSvg = renderSvg(patched, tr, theme, renderOpts, fallback);
  const overlay = buildAuditOverlaySvg(bundle, mapData, tr, fallback, view, true);
  rawSvg = rawSvg.replace("</svg>", `${overlay}</svg>`);

  const fontCss = await buildEmbeddedFontCss(theme, view.lang);
  const svg = fontCss
    ? rawSvg.replace(/(<svg[^>]*>)/, (m) => `${m}<style><![CDATA[${fontCss}]]></style>`)
    : rawSvg;

  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "sync";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Could not rasterize ${bundle.id}.${view.theme}.${view.lang}`));
      img.src = url;
    });
    const factor = 2;
    const canvas = document.createElement("canvas");
    canvas.width = bundle.viewport.width * factor;
    canvas.height = bundle.viewport.height * factor;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function defaultViewForBundle(bundle: Bundle, fallbackTheme: string, fallbackLang: string): ViewContext {
  return {
    theme: fallbackTheme,
    lang: fallbackLang,
    visibleLayers: bundle.layers.filter((l) => l.defaultVisible).map((l) => l.id),
    variants: Object.fromEntries(Object.entries(bundle.variants).map(([k, v]) => [k, v.default])),
    showUncertain: true,
    strictCertainty: false,
  };
}

/** Collect all unique (theme, lang) views that need a PNG for a map. */
function collectViewsForMap(
  bundle: Bundle,
  mapData: MapAuditData,
  activeMapId: string,
  activeView: ViewContext,
): ViewContext[] {
  const byKey = new Map<string, ViewContext>();
  const baseView =
    mapData.mapId === activeMapId
      ? activeView
      : (mapData.lastView ?? defaultViewForBundle(bundle, activeView.theme, activeView.lang));

  const addView = (v: ViewContext) => {
    const key = `${v.theme}__${v.lang}`;
    if (!byKey.has(key)) byKey.set(key, v);
  };

  // Every annotation's view gets captured
  for (const ann of mapData.annotations) {
    addView(ann.view);
  }

  // Every language-specific label edit's view gets captured
  for (const [lang, edits] of Object.entries(mapData.langEdits)) {
    if (Object.keys(edits).length === 0) continue;
    const first = Object.values(edits)[0]!;
    addView({
      ...baseView,
      theme: first.viewTheme ?? baseView.theme,
      lang,
    });
  }

  // Global label edits or general notes -> ensure at least the base view is captured
  if (Object.keys(mapData.globalEdits).length > 0 || mapData.generalNote.trim().length > 0 || byKey.size === 0) {
    addView(baseView);
  }

  return [...byKey.values()];
}

function fmtOverrideCompact(ov: Partial<MapJsonLabelOverride> | undefined): string {
  if (!ov) return "_auto_";
  const parts: string[] = [];
  if (ov.anchor) parts.push(`anchor=${ov.anchor}`);
  parts.push(`dx=${ov.dx ?? 0}`, `dy=${ov.dy ?? 0}`);
  if (ov.rotation) parts.push(`rot=${ov.rotation}°`);
  if (ov.twoLine) parts.push("twoLine");
  if (ov.leader) parts.push("leader");
  return `\`${parts.join(", ")}\``;
}

export interface CompiledReport {
  reportMd: string;
  images: { filename: string; dataUrl: string }[];
  totalCollisionWarnings: number;
}

export async function compileFullReport(
  session: AuditSession,
  allLangCodes: string[],
  activeMapId: string,
  activeView: ViewContext,
  onProgress?: (msg: string) => void,
): Promise<CompiledReport> {
  const enI18n = await fetchI18n("en");
  const i18nByLang = new Map<string, I18n>([["en", enI18n]]);
  for (const code of allLangCodes) {
    if (!i18nByLang.has(code)) i18nByLang.set(code, await fetchI18n(code));
  }

  const auditedMaps = Object.values(session.maps)
    .filter((m) => countMapFindings(m).total > 0)
    .sort((a, b) => a.mapId.localeCompare(b.mapId));

  const images: { filename: string; dataUrl: string }[] = [];
  let totalCollisionWarnings = 0;

  const md: string[] = [];
  md.push(`# Visual Map Audit Report`);
  md.push("");
  md.push(`- **Generated:** ${new Date().toISOString()}`);
  md.push(`- **Folder:** \`docs/visual-audit/reports/${session.reportFolder}/\``);
  md.push(`- **Audited maps:** ${auditedMaps.length > 0 ? auditedMaps.map((m) => `\`${m.mapId}\``).join(", ") : "_none_"}`);
  md.push("");
  md.push(
    "> **Instructions for fixing agent:** This report was generated by the local visual audit tool. Original map/data files have **not** been modified. Apply the requested `labelOverrides` / `labelOverridesByLang` into `maps/<map-id>.map.json`, inspect every numbered red circle in the attached PNG screenshots, resolve the notes/questions, and then run `npm run build`, `npm run check:layout`, and inspect regenerated PNGs.",
  );
  md.push("");

  if (session.sessionNote.trim()) {
    md.push(`## General Session Notes (All Maps)`);
    md.push("");
    md.push(session.sessionNote.trim());
    md.push("");
  }

  if (auditedMaps.length > 0) {
    md.push(`## Summary`);
    md.push("");
    md.push(`| Map | Global Label Edits | Per-Language Edits | Red-Circle Annotations | General Note |`);
    md.push(`| --- | ---: | ---: | ---: | :---: |`);
    for (const m of auditedMaps) {
      const c = countMapFindings(m);
      md.push(
        `| \`${m.mapId}\` | ${c.globalLabels} | ${c.langLabels} | ${c.annotations} | ${c.hasGeneralNote ? "Yes" : "—"} |`,
      );
    }
    md.push("");
  }

  for (const mapData of auditedMaps) {
    onProgress?.(`Compiling ${mapData.mapId}...`);
    const [bundle, cfg] = await Promise.all([fetchBundle(mapData.mapId), fetchMapConfig(mapData.mapId)]);
    const invert = createInverseProjector(cfg);
    const metasEn = extractLabelMetas(bundle, enI18n, enI18n);

    md.push(`---`);
    md.push("");
    md.push(`## Map: \`${mapData.mapId}\``);
    md.push("");
    md.push(`- **Config file:** \`maps/${mapData.mapId}.map.json\``);
    md.push(`- **Viewport:** ${bundle.viewport.width} × ${bundle.viewport.height}`);
    md.push("");

    if (mapData.generalNote.trim()) {
      md.push(`### Map General Notes`);
      md.push("");
      md.push(mapData.generalNote.trim());
      md.push("");
    }

    // 1. Capture annotated PNGs for every unique (theme, lang) view used
    const views = collectViewsForMap(bundle, mapData, activeMapId, activeView);
    md.push(`### Annotated Screenshots`);
    md.push("");
    for (const view of views) {
      onProgress?.(`Rendering PNG: ${mapData.mapId}.${view.theme}.${view.lang}...`);
      const theme = await fetchTheme(view.theme);
      const tr = i18nByLang.get(view.lang) ?? enI18n;
      const filename = `${mapData.mapId}.${view.theme}.${view.lang}.png`;
      const dataUrl = await renderAnnotatedPng(bundle, mapData, tr, enI18n, theme, view);
      images.push({ filename, dataUrl });
      md.push(`- ![${filename}](./${filename}) — \`${filename}\` (theme: \`${view.theme}\`, lang: \`${view.lang}\`)`);
    }
    md.push("");

    // 2. Global labelOverrides
    const globalEntries = Object.entries(mapData.globalEdits).sort(([a], [b]) => a.localeCompare(b));
    if (globalEntries.length > 0) {
      md.push(`### Proposed \`labelOverrides\` (Global — \`maps/${mapData.mapId}.map.json\`)`);
      md.push("");
      const jsonBlock: Record<string, MapJsonLabelOverride> = {};
      for (const [id, edit] of globalEntries) {
        jsonBlock[id] = toMapJsonOverride(edit);
      }
      md.push("```json");
      md.push(JSON.stringify(jsonBlock, null, 2));
      md.push("```");
      md.push("");
      md.push(`| Label ID | Name (en) | Previous in \`map.json\` | Proposed | Note / Flag |`);
      md.push(`| --- | --- | --- | --- | --- |`);
      for (const [id, edit] of globalEntries) {
        const prev = cfg.labelOverrides?.[id];
        const name = metasEn.get(id)?.displayName ?? id;
        const note = edit.note?.trim() ? edit.note.trim().replace(/\n/g, " ") : "—";
        md.push(
          `| \`${id}\` | ${name} | ${fmtOverrideCompact(prev)} | ${fmtOverrideCompact(toMapJsonOverride(edit))} | ${note} |`,
        );
      }
      md.push("");
    }

    // 3. Per-language labelOverridesByLang
    const langKeys = Object.keys(mapData.langEdits)
      .filter((k) => Object.keys(mapData.langEdits[k] ?? {}).length > 0)
      .sort();
    if (langKeys.length > 0) {
      md.push(`### Proposed \`labelOverridesByLang\` (\`maps/${mapData.mapId}.map.json\`)`);
      md.push("");
      const byLangJson: Record<string, Record<string, MapJsonLabelOverride>> = {};
      for (const lang of langKeys) {
        byLangJson[lang] = {};
        const entries = Object.entries(mapData.langEdits[lang]!).sort(([a], [b]) => a.localeCompare(b));
        for (const [id, edit] of entries) {
          byLangJson[lang]![id] = toMapJsonOverride(edit);
        }
      }
      md.push("```json");
      md.push(JSON.stringify(byLangJson, null, 2));
      md.push("```");
      md.push("");
      md.push(`| Lang | Label ID | Previous | Proposed | Note / Flag |`);
      md.push(`| --- | --- | --- | --- | --- |`);
      for (const lang of langKeys) {
        const entries = Object.entries(mapData.langEdits[lang]!).sort(([a], [b]) => a.localeCompare(b));
        for (const [id, edit] of entries) {
          const prev = cfg.labelOverridesByLang?.[lang]?.[id];
          const note = edit.note?.trim() ? edit.note.trim().replace(/\n/g, " ") : "—";
          md.push(
            `| \`${lang}\` | \`${id}\` | ${fmtOverrideCompact(prev)} | ${fmtOverrideCompact(toMapJsonOverride(edit))} | ${note} |`,
          );
        }
      }
      md.push("");
    }

    // 4. Cross-language collision check on moved labels
    const allEditedIds = new Set<string>([
      ...Object.keys(mapData.globalEdits),
      ...langKeys.flatMap((k) => Object.keys(mapData.langEdits[k] ?? {})),
    ]);
    if (allEditedIds.size > 0) {
      onProgress?.(`Checking en/es/he/ar collisions on ${mapData.mapId}...`);
      const primaryView = views[0]!;
      const theme = await fetchTheme(primaryView.theme);
      const renderOpts: RenderOptions = {
        visibleLayers: new Set(primaryView.visibleLayers),
        variants: primaryView.variants,
        showUncertain: primaryView.showUncertain,
        strictCertainty: primaryView.strictCertainty,
      };
      const mapHits: CollisionHit[] = [];
      for (const code of allLangCodes) {
        const tr = i18nByLang.get(code) ?? enI18n;
        mapHits.push(
          ...scanRenderedSvgCollisions(bundle, mapData, tr, enI18n, theme, renderOpts, allEditedIds),
        );
      }
      totalCollisionWarnings += mapHits.length;
      if (mapHits.length > 0) {
        md.push(`### Multi-Language Collision Warnings (Browser DOM Check)`);
        md.push("");
        for (const h of mapHits) {
          md.push(`- **[\`${h.lang}\`]** \`${h.labelId}\` (${h.kind}): ${h.detail}`);
        }
        md.push("");
      } else {
        md.push(`### Multi-Language Collision Check`);
        md.push("");
        md.push(`- Zero collisions detected across \`${allLangCodes.join("`, `")}\` for the ${allEditedIds.size} edited label(s).`);
        md.push("");
      }
    }

    // 5. Numbered red-circle / freehand annotations
    if (mapData.annotations.length > 0) {
      md.push(`### Red-Circle & Freehand Annotations`);
      md.push("");
      for (const ann of mapData.annotations) {
        const box = annotationBBox(ann);
        const geo = invert(box.cx, box.cy);
        const nearby = findNearbyFeatures(bundle, ann);
        const tagLabel = ann.tag.toUpperCase();
        md.push(`#### #${ann.number} [${tagLabel}] (${ann.kind === "ellipse" ? "Circle/Ellipse" : "Freehand"})`);
        md.push("");
        md.push(`- **Note / Question:** ${ann.note.trim() || "_No note entered (see circled area in PNG)_"}`);
        md.push(
          `- **View:** theme \`${ann.view.theme}\`, lang \`${ann.view.lang}\`, showUncertain=\`${ann.view.showUncertain}\`, strictCertainty=\`${ann.view.strictCertainty}\``,
        );
        const variantPairs = Object.entries(ann.view.variants);
        if (variantPairs.length > 0) {
          md.push(`- **Variants:** ${variantPairs.map(([k, v]) => `\`${k}=${v}\``).join(", ")}`);
        }
        if (ann.kind === "ellipse") {
          md.push(
            `- **Viewport coords:** center \`(${num1(ann.cx)}, ${num1(ann.cy)})\`, radii \`rx=${num1(ann.rx)}, ry=${num1(ann.ry)}\`, bbox \`[${box.x0}, ${box.y0}, ${box.x1}, ${box.y1}]\``,
          );
        } else {
          md.push(
            `- **Viewport coords:** center \`(${box.cx}, ${box.cy})\`, bbox \`[${box.x0}, ${box.y0}, ${box.x1}, ${box.y1}]\` (${ann.points.length} stroke vertices)`,
          );
        }
        if (geo) {
          md.push(`- **Approx. geographic center:** \`lat ${geo.lat}, lon ${geo.lon}\``);
        }
        const nearParts: string[] = [];
        if (nearby.places.length) nearParts.push(`places: ${nearby.places.map((s) => `\`${s}\``).join(", ")}`);
        if (nearby.regions.length) nearParts.push(`regions: ${nearby.regions.map((s) => `\`${s}\``).join(", ")}`);
        if (nearby.rivers.length) nearParts.push(`rivers: ${nearby.rivers.map((s) => `\`${s}\``).join(", ")}`);
        if (nearby.roads.length) nearParts.push(`roads/routes: ${nearby.roads.map((s) => `\`${s}\``).join(", ")}`);
        if (nearby.water.length) nearParts.push(`water: ${nearby.water.map((s) => `\`${s}\``).join(", ")}`);
        if (nearby.labels.length) nearParts.push(`labels: ${nearby.labels.map((s) => `\`${s}\``).join(", ")}`);
        md.push(`- **Enclosed / nearby features:** ${nearParts.length ? nearParts.join(" | ") : "_none within radius_"}`);
        md.push("");
      }
    }
  }

  md.push(`---`);
  md.push("");
  md.push(`## Agent Verification Steps`);
  md.push("");
  md.push("```sh");
  md.push("npm run build");
  md.push("npm run check:layout");
  md.push("npm run validate");
  md.push("```");
  md.push("");

  return {
    reportMd: md.join("\n"),
    images,
    totalCollisionWarnings,
  };
}
