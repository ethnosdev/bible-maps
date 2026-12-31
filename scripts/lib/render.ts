/**
 * Pure bundle -> layered SVG renderer. Dependency-free (no Node APIs) so the exact same code
 * can run in the CLI exporter and in the browser demo, guaranteeing identical cartography.
 */
import type { Bundle, Confidence, I18n, LabelPos, Theme } from "./schemas.js";

export interface RenderOptions {
  /** Layer ids to draw; defaults to each layer's `defaultVisible`. */
  visibleLayers?: Set<string>;
  /** Show disputed/traditional places and routes. Default true. */
  showUncertain?: boolean;
  /** Selected hypothesis per alternate group ("all" shows every variant). */
  variants?: Record<string, string>;
  /** Add "?" to moderate-confidence labels. Default false. */
  strictCertainty?: boolean;
  /** Draw title, scale bar, north arrow and legend. Default true. */
  furniture?: boolean;
}

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const r1 = (n: number): string => {
  const s = (Math.round(n * 10) / 10).toFixed(1);
  return s.endsWith(".0") ? s.slice(0, -2) : s;
};

function starPath(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (-90 + i * 36) * (Math.PI / 180);
    const rad = i % 2 === 0 ? outerR : innerR;
    pts.push(`${r1(cx + Math.cos(angle) * rad)},${r1(cy + Math.sin(angle) * rad)}`);
  }
  return `M${pts.join("L")}Z`;
}

const isUncertain = (c?: Confidence): boolean => c === "disputed" || c === "traditional";

/** Parse an SVG M/L polyline string into vertex arrays (one per subpath). */
function parsePolylineSubpaths(d: string): [number, number][][] {
  const subs: [number, number][][] = [];
  for (const part of d.split("M")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const pts: [number, number][] = [];
    for (const seg of trimmed.split("L")) {
      const nums = seg.trim().split(/[\s,]+/).map(Number);
      if (nums.length >= 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1])) {
        pts.push([nums[0]!, nums[1]!]);
      }
    }
    if (pts.length >= 2) subs.push(pts);
  }
  return subs;
}

/** Build length-scaled V-shaped chevron arrowheads along a polyline (pure SVG paths, no <marker>). */
export function routeArrows(
  d: string,
  direction: "forward" | "backward" | "both",
  stroke: string,
  strokeWidth: number,
  avoidPts: [number, number][] = [],
  haloStroke?: string,
): string[] {
  const out: string[] = [];
  const drawChevron = (x: number, y: number, angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rot = (dx: number, dy: number): [number, number] => [
      Number((x + dx * cos - dy * sin).toFixed(1)),
      Number((y + dx * sin + dy * cos).toFixed(1)),
    ];
    const [ax, ay] = rot(-5, -3.5);
    const [bx, by] = rot(1, 0);
    const [cx, cy] = rot(-5, 3.5);
    const pathD = `M${ax},${ay} L${bx},${by} L${cx},${cy}`;
    if (haloStroke) {
      out.push(
        `<path d="${pathD}" fill="none" stroke="${haloStroke}" stroke-width="${r1(strokeWidth + 1.6)}" stroke-linecap="round" stroke-linejoin="round"/>`,
      );
    }
    out.push(
      `<path d="${pathD}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  };
  const isClear = (x: number, y: number): boolean =>
    avoidPts.every(([px, py]) => Math.hypot(x - px, y - py) >= 18);

  for (const pts of parsePolylineSubpaths(d)) {
    const lens: number[] = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
      lens.push(total);
    }
    if (total < 24) continue;
    const count = Math.max(1, Math.min(8, Math.round(total / 170)));
    const fracs =
      direction === "both" && count === 1
        ? [0.35, 0.65]
        : Array.from({ length: count }, (_, i) => (i + 1) / (count + 1));
    const minDist = Math.min(14, total / 2);
    const maxDist = Math.max(minDist, total - 14);
    const sampleAt = (dist: number) => {
      const target = Math.max(minDist, Math.min(maxDist, dist));
      let seg = 0;
      while (seg < lens.length - 2 && lens[seg + 1]! < target) seg++;
      const segLen = lens[seg + 1]! - lens[seg]!;
      const t = segLen > 0 ? (target - lens[seg]!) / segLen : 0;
      const p0 = pts[seg]!;
      const p1 = pts[seg + 1]!;
      return {
        x: p0[0] + (p1[0] - p0[0]) * t,
        y: p0[1] + (p1[1] - p0[1]) * t,
        deg: (Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180) / Math.PI,
      };
    };
    const offsets = [0, 18, -18, 36, -36, 54, -54];
    fracs.forEach((f, idx) => {
      const baseDist = total * f;
      for (const off of offsets) {
        const cand = baseDist + off;
        if (off !== 0 && (cand < minDist || cand > maxDist)) continue;
        const s = sampleAt(cand);
        if (!isClear(s.x, s.y)) continue;
        let deg = s.deg;
        if (direction === "backward" || (direction === "both" && idx % 2 === 1)) deg += 180;
        drawChevron(s.x, s.y, deg);
        break;
      }
    });
  }
  return out;
}

const AR_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"] as const;

/** Format numerals using Eastern Arabic-Indic digits when lang === "ar". */
export function formatNum(n: number | string, lang: string): string {
  const s = String(n);
  if (lang !== "ar") return s;
  return s.replace(/\d/g, (d) => AR_DIGITS[Number(d)]!);
}

function resolveLabel(base: LabelPos, lang: string): Omit<LabelPos, "byLang"> {
  const ov = base.byLang?.[lang];
  if (!ov) return base;
  return { ...base, ...ov };
}

/** Script-aware title cartouche text width estimator (px), calibrated to Noto Serif Bold. */
export function estimateTitleWidth(title: string, lang: string, fontSize = 21): number {
  let ems = 0;
  for (const ch of title) {
    if (ch === " ") ems += 0.28;
    else if (lang === "ar") ems += 0.42;
    else if (lang === "he") ems += 0.52;
    else if ("iltfjrI.,;:'!|()".includes(ch)) ems += 0.34;
    else if ("MWmw".includes(ch)) ems += 0.88;
    else if (ch === "–" || ch === "—") ems += 0.72;
    else if (ch >= "A" && ch <= "Z") ems += 0.72;
    else if (ch >= "0" && ch <= "9") ems += 0.58;
    else ems += 0.59;
  }
  return Math.round(ems * fontSize);
}

/** Avoid ugly double parentheses like "Emmaus (Nicopolis) (?)", localized for Arabic. */
export const qMark = (lang: string): string => (lang === "ar" ? "؟" : "?");
export const uncertainTag = (name: string, lang = "en"): string => {
  const q = qMark(lang);
  return name.endsWith(")") ? `${name}${q}` : `${name} (${q})`;
};

/** Exact 2-line wrap rule shared with Flutter (docs/BUNDLE_FORMAT.md). */
export function splitTwoLines(raw: string): [string] | [string, string] {
  const text = raw.trim();
  if (!text.includes(" ")) return [text];
  const parenIdx = text.indexOf(" (");
  if (parenIdx > 0) {
    const tail = text.slice(parenIdx + 1).trim();
    if (tail === "(?)" || tail === "(؟)") {
      const head = text.slice(0, parenIdx).trim();
      if (!head.includes(" ")) return [text];
    } else {
      return [text.slice(0, parenIdx).trim(), tail];
    }
  }
  const mid = text.length / 2;
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === " ") {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  if (bestIdx === -1) return [text];
  return [text.slice(0, bestIdx).trim(), text.slice(bestIdx + 1).trim()];
}

interface Names {
  places(id: string, useShort?: boolean): string;
  regions(id: string): string;
  ui(key: string): string;
}

function makeNames(bundle: Bundle, tr: I18n, fallback?: I18n): Names {
  const get = (t: I18n | undefined, ns: "places" | "regions", id: string, useShort = false): string | undefined => {
    const e = t?.[ns][id];
    if (e === undefined) return undefined;
    if (typeof e === "string") return e;
    if (useShort && e.short) return e.short;
    return e.eras?.[bundle.era] ?? e.default;
  };
  return {
    places: (id, useShort = false) =>
      get(tr, "places", id, useShort) ?? get(fallback, "places", id, useShort) ?? id,
    regions: (id) => get(tr, "regions", id) ?? get(fallback, "regions", id) ?? id,
    ui: (k) => tr.ui[k] ?? fallback?.ui[k] ?? k,
  };
}

/** Physical anchor ("left" | "center" | "right") -> SVG text-anchor (direction-aware). */
export function svgAnchor(anchor: LabelPos["anchor"], rtl: boolean): "start" | "middle" | "end" {
  if (anchor === "center") return "middle";
  if (!rtl) return anchor === "left" ? "start" : "end";
  // Inside <svg direction="rtl">, "start" aligns right and "end" aligns left.
  return anchor === "left" ? "end" : "start";
}

export function renderSvg(bundle: Bundle, tr: I18n, theme: Theme, opts: RenderOptions = {}, fallback?: I18n): string {
  const { width: W, height: H } = bundle.viewport;
  const rtl = tr._meta.dir === "rtl";
  const names = makeNames(bundle, tr, fallback);
  const showUncertain = opts.showUncertain ?? true;
  const showFurniture = opts.furniture ?? true;
  const visible = opts.visibleLayers ?? new Set(bundle.layers.filter((l) => l.defaultVisible).map((l) => l.id));
  const ty = bundle.typography;
  const fontFamily = esc(theme.fontFamily);

  const variantOk = (group?: string, variant?: string): boolean => {
    if (!group) return true;
    const sel = opts.variants?.[group] ?? bundle.variants[group]?.default ?? "all";
    return sel === "all" || sel === variant;
  };

  // Collect all active rendered point coordinates so route chevrons avoid covering markers.
  const activeMarkerPts: [number, number][] = [];
  for (const layer of bundle.layers) {
    if (layer.kind !== "point" || !visible.has(layer.id)) continue;
    for (const f of layer.features) {
      if (!variantOk(f.group, f.variant)) continue;
      if (!showUncertain && isUncertain(f.confidence)) continue;
      activeMarkerPts.push([f.x, f.y]);
    }
  }

  const text = (
    s: string,
    x: number,
    y: number,
    anchor: LabelPos["anchor"],
    size: number,
    extra = "",
    rotation?: number,
    twoLine?: boolean,
  ): string => {
    const rot = rotation ? ` transform="rotate(${rotation} ${x} ${y})"` : "";
    const ta = svgAnchor(anchor, rtl);
    if (twoLine) {
      const lines = splitTwoLines(s);
      if (lines.length === 2) {
        const lh = size * 1.15;
        const y1 = Number((y - lh * 0.45).toFixed(1));
        const y2 = Number((y + lh * 0.55).toFixed(1));
        return `<text x="${x}" y="${y}" text-anchor="${ta}" font-size="${size}"${rot}${extra}><tspan x="${x}" y="${y1}">${esc(lines[0])}</tspan><tspan x="${x}" y="${y2}">${esc(lines[1])}</tspan></text>`;
      }
    }
    return `<text x="${x}" y="${y}" text-anchor="${ta}" font-size="${size}"${rot}${extra}>${esc(s)}</text>`;
  };

  const haloAttrs = (fill: string, halo = theme.label.halo) =>
    ` fill="${fill}" stroke="${halo}" stroke-width="${theme.label.haloWidth}" stroke-linejoin="round" paint-order="stroke"`;

  const inset = theme.frame?.outerBg ? theme.frame.inset : 0;
  const clipW = W - inset * 2;
  const clipH = H - inset * 2;

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" lang="${esc(tr._meta.lang)}" font-family="${fontFamily}"${rtl ? ' direction="rtl"' : ""}>`,
  );
  out.push(`<title>${esc(tr.maps[bundle.id]?.title ?? bundle.id)}</title>`);
  out.push(
    `<defs><clipPath id="map-clip"><rect x="${inset}" y="${inset}" width="${clipW}" height="${clipH}"/></clipPath></defs>`,
  );
  if (theme.frame?.outerBg) {
    out.push(`<rect id="page-bg" width="${W}" height="${H}" fill="${theme.frame.outerBg}"/>`);
  }
  out.push(`<g id="map-content" clip-path="url(#map-clip)">`);

  let hasLandClip = false;

  for (const layer of bundle.layers) {
    if (!visible.has(layer.id)) continue;
    const g = (inner: string[], attrs = "") => out.push(`<g id="layer-${layer.id}"${attrs}>`, ...inner, `</g>`);

    if (layer.kind === "background") {
      g([`<rect width="${W}" height="${H}" fill="${theme.background}"/>`]);
    } else if (layer.kind === "polygon") {
      if (layer.features.length === 0) continue;
      const rows: string[] = [];
      if (layer.id === "land") {
        hasLandClip = true;
        rows.push(`<defs>`);
        layer.features.forEach((f, idx) => {
          rows.push(`<path id="land-geom-${idx}" d="${f.d}"/>`);
        });
        rows.push(
          `<clipPath id="land-clip">${layer.features.map((_f, idx) => `<use href="#land-geom-${idx}"/>`).join("")}</clipPath>`,
        );
        rows.push(`</defs>`);
        if (theme.waterline) {
          const wl = theme.waterline;
          const steps: [number, number][] = [
            [wl.width * 2.8, wl.opacity * 0.28],
            [wl.width * 1.8, wl.opacity * 0.55],
            [wl.width * 0.9, wl.opacity],
          ];
          for (const [sw, op] of steps) {
            layer.features.forEach((_f, idx) => {
              rows.push(
                `<use href="#land-geom-${idx}" fill="none" stroke="${wl.stroke}" stroke-width="${r1(sw)}" stroke-opacity="${Number(op.toFixed(2))}" stroke-linejoin="round"/>`,
              );
            });
          }
        }
      }
      layer.features.forEach((f, idx) => {
        if (layer.id === "land") {
          rows.push(`<use data-id="${esc(f.id)}" href="#land-geom-${idx}" fill="${theme.land.fill}" stroke="${theme.land.stroke}" stroke-width="${theme.land.strokeWidth}" stroke-linejoin="round"/>`);
        } else if (layer.id === "water") {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="${theme.lakes.fill}" stroke="${theme.lakes.stroke}" stroke-width="${theme.lakes.strokeWidth}" stroke-linejoin="round"/>`);
        } else if (layer.id === "regions" || layer.role === "regions") {
          const r = theme.regions;
          const fillIdx = (f.fillIndex ?? 0) % r.fills.length;
          rows.push(
            `<path data-id="${esc(f.id)}" d="${f.d}" fill="${r.fills[fillIdx]}" fill-opacity="${r.opacity}" stroke="none"/>`,
          );
        } else if (layer.role === "empire") {
          const emp = theme.empireColors?.[layer.id];
          const fill = emp?.fill ?? theme.regions.fills[(f.fillIndex ?? 0) % theme.regions.fills.length];
          const op = emp?.opacity ?? theme.regions.opacity;
          const stroke = emp?.stroke ?? theme.regions.stroke ?? "#555";
          const sw = emp?.strokeWidth ?? 1.5;
          const dash = emp?.dash ? ` stroke-dasharray="${emp.dash}"` : "";
          if (layer.innerBorders) {
            rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="${fill}" fill-opacity="${op}" stroke="none"/>`);
          } else {
            rows.push(
              `<path data-id="${esc(f.id)}" d="${f.d}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${dash}/>`,
            );
          }
        } else {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="#888"/>`);
        }
      });
      if (layer.role === "empire" && layer.innerBorders) {
        const emp = theme.empireColors?.[layer.id];
        const stroke = emp?.stroke ?? theme.regions.stroke ?? "#555";
        const sw = emp?.strokeWidth ?? 1.5;
        const dash = emp?.dash ? ` stroke-dasharray="${emp.dash}"` : "";
        rows.push(
          `<path data-id="${esc(layer.id)}-border" d="${layer.innerBorders}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`,
        );
      } else if ((layer.id === "regions" || layer.role === "regions") && theme.regions.stroke && layer.innerBorders) {
        rows.push(
          `<path data-id="region-inner-borders" d="${layer.innerBorders}" fill="none" stroke="${theme.regions.stroke}" stroke-width="${theme.regions.strokeWidth}"${theme.regions.strokeDash ? ` stroke-dasharray="${theme.regions.strokeDash}"` : ""} stroke-linecap="round" stroke-linejoin="round"/>`,
        );
      }
      g(rows);
    } else if (layer.kind === "line") {
      const rows: string[] = [];
      if (layer.id === "roads" && theme.roads.casing && theme.roads.casingWidth) {
        const ro = theme.roads;
        const solid: { id: string; d: string; direction?: "forward" | "backward" | "both" }[] = [];
        const uncertain: { id: string; d: string; direction?: "forward" | "backward" | "both" }[] = [];
        for (const f of layer.features) {
          if (!variantOk(f.group, f.variant)) continue;
          if (!showUncertain && isUncertain(f.confidence)) continue;
          if (isUncertain(f.confidence) || f.confidence === "disputed") uncertain.push(f);
          else solid.push(f);
        }
        for (const f of solid) {
          rows.push(
            `<path data-id="${esc(f.id)}-casing" d="${f.d}" fill="none" stroke="${ro.casing}" stroke-width="${ro.casingWidth}" stroke-linecap="round" stroke-linejoin="round"/>`,
          );
        }
        for (const f of solid) {
          rows.push(
            `<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${ro.stroke}" stroke-width="${ro.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`,
          );
          if (f.direction) rows.push(...routeArrows(f.d, f.direction, ro.casing!, ro.strokeWidth, activeMarkerPts));
        }
        const uw = Math.max(1.1, ro.strokeWidth + 0.3);
        for (const f of uncertain) {
          rows.push(
            `<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${ro.casing}" stroke-width="${uw}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${ro.uncertainDash}"/>`,
          );
          if (f.direction) rows.push(...routeArrows(f.d, f.direction, ro.casing!, uw, activeMarkerPts));
        }
      } else {
        for (const f of layer.features) {
          if (!variantOk(f.group, f.variant)) continue;
          if (!showUncertain && isUncertain(f.confidence)) continue;
          if (layer.id === "rivers") {
            const rw =
              f.riverClass === "tributary"
                ? (theme.rivers.tributaryWidth ?? theme.rivers.strokeWidth * 0.65)
                : theme.rivers.strokeWidth;
            rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${theme.rivers.stroke}" stroke-width="${rw}" stroke-linecap="round" stroke-linejoin="round"/>`);
          } else if (layer.id === "modern_borders") {
            const b = theme.modernBorders;
            rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${b.stroke}" stroke-width="${b.strokeWidth}" stroke-dasharray="${b.dash}" stroke-linejoin="round"/>`);
          } else if (
            layer.id === "roads" ||
            layer.id === "routes" ||
            layer.role === "route" ||
            (f.variant && theme.routeColors?.[f.variant]) ||
            (f.group && theme.routeColors?.[f.group])
          ) {
            const ro = theme.roads;
            const hasVariantStyle = Boolean(
              f.variant &&
                (theme.routeColors?.[f.variant] ||
                  (theme.routeDashes && f.variant in theme.routeDashes)),
            );
            const isRoute =
              layer.id === "routes" ||
              layer.role === "route" ||
              hasVariantStyle ||
              Boolean(f.group && theme.routeColors?.[f.group]);
            const routeKey = hasVariantStyle ? f.variant! : (f.group ?? layer.id);
            const stroke = isRoute ? (theme.routeColors?.[routeKey] ?? ro.stroke) : ro.stroke;
            const sw = isRoute ? Math.max(ro.strokeWidth, 2) : ro.strokeWidth;
            let dash: string | null;
            if (isRoute && theme.routeDashes && routeKey in theme.routeDashes) {
              const customDash = theme.routeDashes[routeKey];
              dash = customDash || (isUncertain(f.confidence) ? ro.uncertainDash : null);
            } else if (isUncertain(f.confidence) || f.confidence === "disputed") {
              dash = ro.uncertainDash;
            } else {
              dash = ro.dash;
            }
            if (isRoute && theme.routeCasing) {
              rows.push(
                `<path data-id="${esc(f.id)}-casing" d="${f.d}" fill="none" stroke="${theme.routeCasing.stroke}" stroke-width="${r1(sw + theme.routeCasing.widthAdd)}" stroke-linecap="round" stroke-linejoin="round"/>`,
              );
            }
            rows.push(
              `<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`,
            );
            if (f.direction) {
              rows.push(
                ...routeArrows(
                  f.d,
                  f.direction,
                  stroke,
                  sw,
                  activeMarkerPts,
                  isRoute && theme.routeCasing ? theme.routeCasing.stroke : undefined,
                ),
              );
            }
          } else {
            rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="#888"/>`);
          }
        }
      }
      if (rows.length) g(rows, layer.id === "rivers" && hasLandClip ? ' clip-path="url(#land-clip)"' : "");
    } else if (layer.kind === "label") {
      const rows: string[] = [];
      const isArabic = tr._meta.lang === "ar";
      for (const f of layer.features) {
        const isRegion = f.style === "region";
        const name = f.ns === "regions" ? names.regions(f.id) : names.places(f.id);
        const label = isUncertain(f.confidence) && !isRegion ? uncertainTag(name, tr._meta.lang) : name;
        const size = isRegion
          ? (isArabic ? ty.region + 2 : ty.region)
          : f.importance === 3
            ? Number((ty.water * 0.8).toFixed(1))
            : ty.water;
        const lbl = resolveLabel(f.label, tr._meta.lang);
        if (isRegion) {
          const ls = isArabic ? 0 : theme.regionLabel.letterSpacing;
          const fw = isArabic ? "700" : "600";
          const op = isArabic ? Number((theme.regionLabel.opacity * 0.85).toFixed(2)) : theme.regionLabel.opacity;
          const regionText = theme.regionLabel.uppercase && !rtl ? label.toLocaleUpperCase(tr._meta.lang) : label;
          const rHalo = theme.regionLabel.halo
            ? ` stroke="${theme.regionLabel.halo}" stroke-width="${theme.regionLabel.haloWidth ?? 2.4}" stroke-opacity="${theme.regionLabel.haloOpacity ?? 0.72}" stroke-linejoin="round" paint-order="stroke"`
            : "";
          rows.push(
            text(regionText, lbl.x, lbl.y, lbl.anchor, size, ` data-id="${esc(f.id)}" fill="${theme.regionLabel.fill}" fill-opacity="${op}" font-weight="${fw}" letter-spacing="${ls}"${rHalo}`, lbl.rotation, lbl.twoLine),
          );
        } else {
          const waterHalo = f.onWater === false ? theme.label.halo : (theme.waterLabel.halo ?? theme.background);
          rows.push(
            text(
              label,
              lbl.x,
              lbl.y,
              lbl.anchor,
              size,
              ` data-id="${esc(f.id)}"${rtl ? "" : ' font-style="italic"'}${haloAttrs(theme.waterLabel.fill, waterHalo)}`,
              lbl.rotation,
              lbl.twoLine,
            ),
          );
        }
      }
      if (rows.length) g(rows);
    } else if (layer.kind === "point") {
      const markers: string[] = [];
      const labels: string[] = [];
      for (const f of layer.features) {
        if (!variantOk(f.group, f.variant)) continue;
        if (!showUncertain && isUncertain(f.confidence)) continue;
        const isCapital = layer.role === "capital";
        const imp = String(f.importance) as "1" | "2" | "3";
        const r = ty.marker[imp];
        const size = isCapital ? ty.place["1"] : ty.place[imp];
        const hollow = isUncertain(f.confidence);
        const m = theme.marker;
        const fill = hollow ? m.hollowFill : m.fill;
        const stroke = hollow ? m.hollowStroke : m.stroke;
        const sw = hollow ? 1.8 : m.strokeWidth;
        let shape: string;
        if (isCapital) {
          const outerR = ty.marker["1"] * 1.6;
          const innerR = ty.marker["1"] * 0.69;
          shape = `<path d="${starPath(f.x, f.y, outerR, innerR)}" fill="${fill}" stroke="${stroke}" stroke-width="${hollow ? 1.6 : 1.1}" stroke-linejoin="round"/>`;
        } else if (layer.role === "refuge") {
          const baseR = ty.marker["2"];
          const outerR = Number((baseR + 2.6).toFixed(1));
          const innerR = Number(Math.max(1.8, baseR * 0.65).toFixed(1));
          const ringColor = hollow ? m.hollowStroke : m.fill;
          shape =
            `<circle cx="${r1(f.x)}" cy="${r1(f.y)}" r="${outerR}" fill="${m.hollowFill}" stroke="${ringColor}" stroke-width="1.4"/>` +
            (hollow
              ? `<circle cx="${r1(f.x)}" cy="${r1(f.y)}" r="${innerR}" fill="${m.hollowFill}" stroke="${m.hollowStroke}" stroke-width="1.2"/>`
              : `<circle cx="${r1(f.x)}" cy="${r1(f.y)}" r="${innerR}" fill="${m.fill}"/>`);
        } else if (f.category === "mountain") {
          const mt = theme.mountain;
          const h = r * 1.5;
          shape = `<path d="M${r1(f.x)},${r1(f.y - h)} L${r1(f.x + h)},${r1(f.y + r * 0.8)} L${r1(f.x - h)},${r1(f.y + r * 0.8)} Z" fill="${hollow ? m.hollowFill : mt.fill}" stroke="${hollow ? m.hollowStroke : mt.stroke}" stroke-width="${hollow ? 1.8 : 1.2}" stroke-linejoin="round"/>`;
        } else if (f.category === "site") {
          const h = r * 1.15;
          shape = `<path d="M${r1(f.x)},${r1(f.y - h)} L${r1(f.x + h)},${r1(f.y)} L${r1(f.x)},${r1(f.y + h)} L${r1(f.x - h)},${r1(f.y)} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
        } else {
          shape = `<circle cx="${r1(f.x)}" cy="${r1(f.y)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
        }
        markers.push(`<g data-id="${esc(f.id)}">${shape}</g>`);
        const lbl = resolveLabel(f.label, tr._meta.lang);
        if (lbl.leader) {
          const lx = lbl.anchor === "right" ? lbl.x + 2 : lbl.anchor === "left" ? lbl.x - 2 : lbl.x;
          const ly = lbl.y - size * 0.3;
          const dxL = lx - f.x;
          const dyL = ly - f.y;
          const dist = Math.hypot(dxL, dyL);
          const startPad = r + 2.5;
          if (dist > startPad + 3) {
            const sx = f.x + (dxL / dist) * startPad;
            const sy = f.y + (dyL / dist) * startPad;
            const lStroke = theme.ui.leaderStroke ?? theme.ui.text;
            markers.push(
              `<line data-id="${esc(f.id)}-leader" x1="${r1(sx)}" y1="${r1(sy)}" x2="${r1(lx)}" y2="${r1(ly)}" stroke="${theme.label.halo}" stroke-width="2.2" stroke-linecap="round"/>` +
                `<line data-id="${esc(f.id)}-leader-core" x1="${r1(sx)}" y1="${r1(sy)}" x2="${r1(lx)}" y2="${r1(ly)}" stroke="${lStroke}" stroke-width="0.75" stroke-opacity="0.7" stroke-linecap="round"/>`,
            );
          }
        }
        const useShort = Boolean(f.group && (opts.variants?.[f.group] ?? bundle.variants[f.group]?.default) !== "all");
        let label = names.places(f.id, useShort);
        if (hollow) label = uncertainTag(label, tr._meta.lang);
        else if (opts.strictCertainty && f.confidence === "moderate") label += ` ${qMark(tr._meta.lang)}`;
        labels.push(
          text(
            label,
            lbl.x,
            lbl.y,
            lbl.anchor,
            size,
            ` data-id="${esc(f.id)}"${isCapital || f.importance === 1 ? ' font-weight="700"' : ""}${hollow && !rtl ? ' font-style="italic"' : ""}${haloAttrs(theme.label.fill)}`,
            lbl.rotation,
            lbl.twoLine,
          ),
        );
      }
      if (markers.length) g([...markers, ...labels]);
    }
  }

  if (showFurniture) out.push(...innerFurniture());
  out.push("</g>");
  if (showFurniture) out.push(...frameFurniture());

  function innerFurniture(): string[] {
    const f = bundle.furniture;
    const ui = theme.ui;
    const rows: string[] = [`<g id="layer-furniture">`];
    // title
    const titleStr = tr.maps[bundle.id]?.title ?? bundle.id;
    if (ui.titlePanel) {
      const padX = 18;
      const estW = Math.max(140, Math.min(W - 150, estimateTitleWidth(titleStr, tr._meta.lang, 21) + padX * 2));
      const boxX = inset + 12;
      const boxY = inset + 12;
      const boxH = 44;
      const tx = Number((boxX + estW / 2).toFixed(1));
      rows.push(
        `<g id="title-cartouche"><rect x="${boxX}" y="${boxY}" width="${estW}" height="${boxH}" rx="4" fill="${ui.panel}" fill-opacity="${ui.panelOpacity}" stroke="${ui.panelStroke}" stroke-width="1"/>` +
          text(titleStr, tx, boxY + 29, "center", 21, ` font-weight="700" fill="${ui.text}"`) +
          `</g>`,
      );
    } else {
      rows.push(
        text(titleStr, f.title.x, f.title.y, "left", 24, ` font-weight="700" fill="${ui.text}" stroke="${theme.label.halo}" stroke-width="5.5" stroke-linejoin="round" paint-order="stroke"`),
      );
    }
    // north arrow
    const { x: nx, y: ny } = f.northArrow;
    rows.push(
      `<g id="north-arrow">` +
        `<path d="M${nx},${ny - 28} L${nx},${ny + 6} L${nx - 10},${ny + 14} Z" fill="${ui.text}" stroke="${ui.text}" stroke-width="1" stroke-linejoin="round"/>` +
        `<path d="M${nx},${ny - 28} L${nx + 10},${ny + 14} L${nx},${ny + 6} Z" fill="${ui.panel}" stroke="${ui.text}" stroke-width="1" stroke-linejoin="round"/>` +
        text(names.ui("north_letter"), nx, ny - 34, "center", 14, ` font-weight="700"${haloAttrs(ui.text)}`) +
        `</g>`,
    );
    // scale bar
    const sb = f.scaleBar;
    const langCode = tr._meta.lang;
    const bar = (y: number, len: number, value: number, unit: string): string => {
      const x = sb.x;
      const half = len / 2;
      const bh = 4;
      const midLabel =
        value % 2 === 0
          ? text(formatNum(value / 2, langCode), x + half, y + 15, "center", 11, haloAttrs(ui.text))
          : "";
      return (
        `<rect x="${x}" y="${y - bh}" width="${r1(half)}" height="${bh}" fill="${ui.text}" stroke="${ui.text}" stroke-width="0.9"/>` +
        `<rect x="${r1(x + half)}" y="${y - bh}" width="${r1(half)}" height="${bh}" fill="${ui.panel}" stroke="${ui.text}" stroke-width="0.9"/>` +
        `<path d="M${x},${y - bh - 3} L${x},${y} M${r1(x + half)},${y - bh - 2} L${r1(x + half)},${y} M${r1(x + len)},${y - bh - 3} L${r1(x + len)},${y}" fill="none" stroke="${ui.text}" stroke-width="1.2"/>` +
        text(formatNum(0, langCode), x, y + 15, "center", 11, haloAttrs(ui.text)) +
        midLabel +
        text(formatNum(value, langCode), x + len, y + 15, "center", 11, haloAttrs(ui.text)) +
        `<text x="${r1(x + len + 16)}" y="${y + 15}" text-anchor="start" direction="ltr" font-size="11"${haloAttrs(ui.text)}>${esc(unit)}</text>`
      );
    };
    rows.push(
      `<g id="scale-bar">${bar(sb.y, sb.km.length, sb.km.value, names.ui("scale_km"))}${bar(sb.y + 30, sb.mi.length, sb.mi.value, names.ui("scale_mi"))}</g>`,
    );
    // legend
    const lg = f.legend;
    const roadDash = theme.roads.dash ? ` stroke-dasharray="${theme.roads.dash}"` : "";
    type UncertainShape = "circle" | "site" | "refuge" | "mountain" | "capital";
    const uncertainShapeSet = new Set<UncertainShape>();
    for (const layer of bundle.layers) {
      if (layer.kind !== "point" || !visible.has(layer.id)) continue;
      for (const pt of layer.features) {
        if (!variantOk(pt.group, pt.variant)) continue;
        if (!isUncertain(pt.confidence)) continue;
        if (layer.role === "capital") uncertainShapeSet.add("capital");
        else if (layer.role === "refuge") uncertainShapeSet.add("refuge");
        else if (pt.category === "mountain") uncertainShapeSet.add("mountain");
        else if (pt.category === "site") uncertainShapeSet.add("site");
        else uncertainShapeSet.add("circle");
      }
    }
    const uncertainOrder: UncertainShape[] = ["circle", "site", "refuge", "mountain", "capital"];
    const activeUncertainShapes = uncertainOrder.filter((s) => uncertainShapeSet.has(s));
    if (activeUncertainShapes.length === 0) activeUncertainShapes.push("circle");

    const drawHollowShape = (kind: UncertainShape, sx: number, sy: number, compact: boolean): string => {
      const m = theme.marker;
      switch (kind) {
        case "circle": {
          const rad = compact ? Math.min(ty.marker["2"], 3.0) : Math.min(ty.marker["2"], 3.5);
          return `<circle cx="${r1(sx)}" cy="${r1(sy)}" r="${r1(rad)}" fill="${m.hollowFill}" stroke="${m.hollowStroke}" stroke-width="${compact ? 1.5 : 1.7}"/>`;
        }
        case "site": {
          const h = compact ? 3.2 : 3.8;
          return `<path d="M${r1(sx)},${r1(sy - h)} L${r1(sx + h)},${r1(sy)} L${r1(sx)},${r1(sy + h)} L${r1(sx - h)},${r1(sy)} Z" fill="${m.hollowFill}" stroke="${m.hollowStroke}" stroke-width="${compact ? 1.5 : 1.7}" stroke-linejoin="round"/>`;
        }
        case "mountain": {
          const w = compact ? 3.9 : 4.5;
          const top = compact ? 3.9 : 4.5;
          const bot = compact ? 2.8 : 3.3;
          return `<path d="M${r1(sx)},${r1(sy - top)} L${r1(sx + w)},${r1(sy + bot)} L${r1(sx - w)},${r1(sy + bot)} Z" fill="${m.hollowFill}" stroke="${m.hollowStroke}" stroke-width="${compact ? 1.5 : 1.7}" stroke-linejoin="round"/>`;
        }
        case "refuge": {
          const outerR = compact ? 3.8 : 4.3;
          const innerR = compact ? 1.5 : 1.7;
          return (
            `<circle cx="${r1(sx)}" cy="${r1(sy)}" r="${outerR}" fill="${m.hollowFill}" stroke="${m.hollowStroke}" stroke-width="1.4"/>` +
            `<circle cx="${r1(sx)}" cy="${r1(sy)}" r="${innerR}" fill="${m.hollowFill}" stroke="${m.hollowStroke}" stroke-width="1.1"/>`
          );
        }
        case "capital": {
          const outerR = compact ? 4.2 : 4.8;
          const innerR = compact ? 1.8 : 2.1;
          return `<path d="${starPath(sx, sy, outerR, innerR)}" fill="${m.hollowFill}" stroke="${m.hollowStroke}" stroke-width="1.4" stroke-linejoin="round"/>`;
        }
      }
    };

    const drawLegendSym = (
      symbol: string,
      group?: string,
      direction?: "forward" | "backward" | "both",
    ): ((cx: number, cy: number) => string) => {
      switch (symbol) {
        case "capital":
          return (cx, cy) =>
            `<path d="${starPath(cx, cy, ty.marker["1"] * 1.45, ty.marker["1"] * 0.62)}" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="1" stroke-linejoin="round"/>`;
        case "city":
          return (cx, cy) =>
            `<circle cx="${cx}" cy="${cy}" r="${ty.marker["1"]}" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>`;
        case "town":
          return (cx, cy) =>
            `<circle cx="${cx}" cy="${cy}" r="${ty.marker["3"]}" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>`;
        case "site":
          return (cx, cy) => {
            const h = Math.max(ty.marker["3"], 3.0) * 1.3;
            return `<path d="M${r1(cx)},${r1(cy - h)} L${r1(cx + h)},${r1(cy)} L${r1(cx)},${r1(cy + h)} L${r1(cx - h)},${r1(cy)} Z" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>`;
          };
        case "refuge":
          return (cx, cy) => {
            const outerR = Number((ty.marker["2"] + 2.6).toFixed(1));
            const innerR = Number(Math.max(1.8, ty.marker["2"] * 0.65).toFixed(1));
            return (
              `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="${theme.marker.hollowFill}" stroke="${theme.marker.fill}" stroke-width="1.4"/>` +
              `<circle cx="${cx}" cy="${cy}" r="${innerR}" fill="${theme.marker.fill}"/>`
            );
          };
        case "mountain":
          return (cx, cy) =>
            `<path d="M${cx},${r1(cy - 5.5)} L${r1(cx + 5.8)},${r1(cy + 4)} L${r1(cx - 5.8)},${r1(cy + 4)} Z" fill="${theme.mountain.fill}" stroke="${theme.mountain.stroke}" stroke-width="1.2" stroke-linejoin="round"/>`;
        case "uncertain":
          return (cx, cy) => {
            const shapes = activeUncertainShapes;
            const total = shapes.length + 1; // hollow shape(s) + "?"
            const compact = shapes.length >= 3;
            const offsets =
              total === 2
                ? [-6, 7]
                : total === 3
                  ? [-12, 0, 12]
                  : total === 4
                    ? [-15, -5, 5, 15]
                    : Array.from({ length: total }, (_, idx) => -16 + (32 * idx) / (total - 1));
            const parts: string[] = [];
            shapes.forEach((shape, idx) => {
              const off = offsets[idx]!;
              const sx = rtl ? cx - off : cx + off;
              parts.push(drawHollowShape(shape, sx, cy, compact));
            });
            const qOff = offsets[total - 1]!;
            const qX = rtl ? cx - qOff : cx + qOff;
            parts.push(
              `<text x="${r1(qX)}" y="${r1(cy + 3.5)}" text-anchor="middle" font-size="10" font-weight="700" fill="${ui.text}">${esc(qMark(tr._meta.lang))}</text>`,
            );
            return parts.join("");
          };
        case "river":
          return (cx, cy) =>
            `<path d="M${cx - 17},${cy} Q${cx - 6},${cy - 3} ${cx},${cy} T${cx + 17},${cy}" fill="none" stroke="${theme.rivers.stroke}" stroke-width="${theme.rivers.strokeWidth}" stroke-linecap="round"/>`;
        case "road":
          return (cx, cy) =>
            theme.roads.casing && theme.roads.casingWidth
              ? `<path d="M${cx - 17},${cy} L${cx + 17},${cy}" stroke="${theme.roads.casing}" stroke-width="${theme.roads.casingWidth}" stroke-linecap="round"/>` +
                `<path d="M${cx - 17},${cy} L${cx + 17},${cy}" stroke="${theme.roads.stroke}" stroke-width="${theme.roads.strokeWidth}" stroke-linecap="round"${roadDash}/>`
              : `<path d="M${cx - 17},${cy} L${cx + 17},${cy}" stroke="${theme.roads.stroke}" stroke-width="${theme.roads.strokeWidth}" stroke-linecap="round"${roadDash}/>`;
        case "road_uncertain":
          return (cx, cy) =>
            `<path d="M${cx - 17},${cy} L${cx + 17},${cy}" stroke="${theme.roads.casing ?? theme.roads.stroke}" stroke-width="${theme.roads.casing ? Math.max(1.1, theme.roads.strokeWidth + 0.3) : theme.roads.strokeWidth}" stroke-linecap="round" stroke-dasharray="${theme.roads.uncertainDash}"/>`;
        case "region_border":
          return (cx, cy) =>
            `<path d="M${cx - 17},${cy} L${cx + 17},${cy}" fill="none" stroke="${theme.regions.stroke ?? "#7a7a7a"}" stroke-width="${theme.regions.strokeWidth || 0.7}"${theme.regions.strokeDash ? ` stroke-dasharray="${theme.regions.strokeDash}"` : ""} stroke-linecap="round"/>`;
        case "route": {
          const key = group ?? "";
          const stroke = theme.routeColors?.[key] ?? theme.roads.stroke;
          const sw = Math.max(theme.roads.strokeWidth, 2);
          const dashVal = theme.routeDashes && key in theme.routeDashes ? theme.routeDashes[key] : "";
          const dashAttr = dashVal ? ` stroke-dasharray="${dashVal}"` : "";
          return (cx, cy) => {
            const casing = theme.routeCasing
              ? `<path d="M${cx - 17},${cy} L${cx + 17},${cy}" fill="none" stroke="${theme.routeCasing.stroke}" stroke-width="${r1(sw + theme.routeCasing.widthAdd)}" stroke-linecap="round"/>`
              : "";
            const line = `<path d="M${cx - 17},${cy} L${cx + 17},${cy}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dashAttr}/>`;
            if (!direction) return casing + line;
            const arrowPath =
              direction === "backward"
                ? `M${cx - 5},${cy - 3} L${cx - 10},${cy} L${cx - 5},${cy + 3}`
                : `M${cx + 5},${cy - 3} L${cx + 10},${cy} L${cx + 5},${cy + 3}`;
            const arrowHalo = theme.routeCasing
              ? `<path d="${arrowPath}" fill="none" stroke="${theme.routeCasing.stroke}" stroke-width="${r1(sw + 1.6)}" stroke-linecap="round" stroke-linejoin="round"/>`
              : "";
            const arrow = `<path d="${arrowPath}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
            return casing + line + arrowHalo + arrow;
          };
        }
        case "empire": {
          const emp = theme.empireColors?.[group ?? ""];
          const fill = emp?.fill ?? theme.regions.fills[0];
          const op = emp?.opacity ?? theme.regions.opacity;
          const stroke = emp?.stroke ?? theme.regions.stroke ?? "#555";
          const dashAttr = emp?.dash ? ` stroke-dasharray="${emp.dash}"` : "";
          return (cx, cy) =>
            `<rect x="${cx - 12}" y="${cy - 5}" width="24" height="10" rx="1.5" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="1.3"${dashAttr}/>`;
        }
        default:
          return (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="3" fill="${theme.marker.fill}"/>`;
      }
    };
    const defaultLegendDefs: { key: string; symbol: string; group?: string; direction?: "forward" | "backward" | "both" }[] = [
      { key: "legend_city", symbol: "city" },
      { key: "legend_town", symbol: "town" },
      { key: "legend_site", symbol: "site" },
      { key: "legend_mountain", symbol: "mountain" },
      { key: "legend_uncertain", symbol: "uncertain" },
      { key: "legend_river", symbol: "river" },
      { key: "legend_road", symbol: "road" },
      { key: "legend_road_uncertain", symbol: "road_uncertain" },
    ];
    const hasInnerBorders = bundle.layers.some(
      (l) => l.kind === "polygon" && (l.id === "regions" || l.role === "regions") && Boolean(l.innerBorders),
    );
    const showRegionBorders = Boolean(theme.regions.stroke) && hasInnerBorders;
    const rawLegendDefs = bundle.legendItems?.length ? [...bundle.legendItems] : defaultLegendDefs;
    const legendDefs = rawLegendDefs.filter((d) => d.symbol !== "region_border" || showRegionBorders);
    if (showRegionBorders && !legendDefs.some((d) => d.symbol === "region_border")) {
      legendDefs.push({ key: "legend_region_border", symbol: "region_border" });
    }
    const items = legendDefs.map((d) => ({
      key: d.key,
      sym: drawLegendSym(d.symbol, d.group, d.direction),
    }));
    const lgRowPitch = 20;
    const lgHeight = 40 + items.length * lgRowPitch;
    const lgY = lg.y + lg.height - lgHeight;
    rows.push(
      `<g id="legend"><rect x="${lg.x}" y="${lgY}" width="${lg.width}" height="${lgHeight}" rx="6" fill="${ui.panel}" fill-opacity="${ui.panelOpacity}" stroke="${ui.panelStroke}" stroke-width="1"/>`,
    );
    const symX = rtl ? lg.x + lg.width - 30 : lg.x + 30;
    const txtX = rtl ? lg.x + lg.width - 58 : lg.x + 58;
    const titleX = rtl ? lg.x + lg.width - 14 : lg.x + 14;
    const lgAnchor: LabelPos["anchor"] = rtl ? "right" : "left";
    rows.push(text(names.ui("legend_title"), titleX, lgY + 24, lgAnchor, 14, ` font-weight="700" fill="${ui.text}"`));
    items.forEach((it, i) => {
      const cy = lgY + 46 + i * lgRowPitch;
      rows.push(it.sym(symX, cy));
      rows.push(text(names.ui(it.key), txtX, cy + 4, lgAnchor, 12, ` fill="${ui.text}"`));
    });
    rows.push(`</g>`);
    rows.push(`</g>`);
    return rows;
  }

  function frameFurniture(): string[] {
    if (!theme.frame) return [];
    const f = bundle.furniture;
    const { stroke, strokeWidth, inset: fi, outerBg, double } = theme.frame;
    const fRows: string[] = [`<g id="layer-frame">`];
    fRows.push(
      `<rect id="map-frame" x="${fi}" y="${fi}" width="${W - fi * 2}" height="${H - fi * 2}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}"/>`,
    );
    if (double && fi >= 6) {
      const o = fi - 3.5;
      fRows.push(
        `<rect id="map-frame-outer" x="${o}" y="${o}" width="${W - o * 2}" height="${H - o * 2}" fill="none" stroke="${stroke}" stroke-width="0.7"/>`,
      );
    }
    if (theme.print && f.graticuleTicks?.length) {
      const tickParts: string[] = [];
      const outerEdge = double && fi >= 6 ? fi - 3.5 : fi;
      const tAttr = `fill="${stroke}" fill-opacity="0.85" direction="ltr"`;
      for (const t of f.graticuleTicks) {
        if (outerBg && fi >= 18) {
          if (t.edge === "left") {
            const lx = r1(outerEdge / 2);
            tickParts.push(
              `<line x1="${outerEdge}" y1="${t.pos}" x2="${outerEdge - 3.5}" y2="${t.pos}" stroke="${stroke}" stroke-width="0.8"/>`,
              `<text x="${lx}" y="${t.pos}" text-anchor="middle" dominant-baseline="central" font-size="8.5" transform="rotate(-90 ${lx} ${t.pos})" ${tAttr}>${esc(t.label)}</text>`,
            );
          } else if (t.edge === "right") {
            const rx = W - outerEdge;
            const lx = r1(W - outerEdge / 2);
            tickParts.push(
              `<line x1="${rx}" y1="${t.pos}" x2="${rx + 3.5}" y2="${t.pos}" stroke="${stroke}" stroke-width="0.8"/>`,
              `<text x="${lx}" y="${t.pos}" text-anchor="middle" dominant-baseline="central" font-size="8.5" transform="rotate(90 ${lx} ${t.pos})" ${tAttr}>${esc(t.label)}</text>`,
            );
          } else if (t.edge === "top") {
            tickParts.push(
              `<line x1="${t.pos}" y1="${outerEdge}" x2="${t.pos}" y2="${outerEdge - 3.5}" stroke="${stroke}" stroke-width="0.8"/>`,
              `<text x="${t.pos}" y="${r1(outerEdge / 2)}" text-anchor="middle" dominant-baseline="central" font-size="8.5" ${tAttr}>${esc(t.label)}</text>`,
            );
          } else if (t.edge === "bottom") {
            const by = H - outerEdge;
            tickParts.push(
              `<line x1="${t.pos}" y1="${by}" x2="${t.pos}" y2="${by + 3.5}" stroke="${stroke}" stroke-width="0.8"/>`,
              `<text x="${t.pos}" y="${r1(H - outerEdge / 2)}" text-anchor="middle" dominant-baseline="central" font-size="8.5" ${tAttr}>${esc(t.label)}</text>`,
            );
          }
        }
      }
      if (tickParts.length) fRows.push(`<g id="graticule-ticks">${tickParts.join("")}</g>`);
    }
    fRows.push(`</g>`);
    return fRows;
  }

  out.push("</svg>");
  return out.filter(Boolean).join("\n");
}
