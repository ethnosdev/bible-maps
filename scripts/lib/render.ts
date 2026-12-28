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

/** Build 1-3 evenly spaced V-shaped chevron arrowheads along a polyline (pure SVG paths, no <marker>). */
export function routeArrows(
  d: string,
  direction: "forward" | "backward" | "both",
  stroke: string,
  strokeWidth: number,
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
    out.push(
      `<path d="M${ax},${ay} L${bx},${by} L${cx},${cy}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  };
  for (const pts of parsePolylineSubpaths(d)) {
    const lens: number[] = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
      lens.push(total);
    }
    if (total < 16) continue;
    const count = total < 90 ? 1 : total < 240 ? 2 : 3;
    const fracs =
      direction === "both" && count === 1
        ? [0.35, 0.65]
        : Array.from({ length: count }, (_, i) => (i + 1) / (count + 1));
    fracs.forEach((f, idx) => {
      const target = total * f;
      let seg = 0;
      while (seg < lens.length - 2 && lens[seg + 1]! < target) seg++;
      const segLen = lens[seg + 1]! - lens[seg]!;
      const t = segLen > 0 ? (target - lens[seg]!) / segLen : 0;
      const p0 = pts[seg]!;
      const p1 = pts[seg + 1]!;
      const x = p0[0] + (p1[0] - p0[0]) * t;
      const y = p0[1] + (p1[1] - p0[1]) * t;
      let deg = (Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180) / Math.PI;
      if (direction === "backward" || (direction === "both" && idx % 2 === 1)) deg += 180;
      drawChevron(x, y, deg);
    });
  }
  return out;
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

  const haloAttrs = (fill: string) =>
    ` fill="${fill}" stroke="${theme.label.halo}" stroke-width="${theme.label.haloWidth}" stroke-linejoin="round" paint-order="stroke"`;

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" lang="${esc(tr._meta.lang)}" font-family="${fontFamily}"${rtl ? ' direction="rtl"' : ""}>`,
  );
  out.push(`<title>${esc(tr.maps[bundle.id]?.title ?? bundle.id)}</title>`);

  for (const layer of bundle.layers) {
    if (!visible.has(layer.id)) continue;
    const g = (inner: string[]) => out.push(`<g id="layer-${layer.id}">`, ...inner, `</g>`);

    if (layer.kind === "background") {
      g([`<rect width="${W}" height="${H}" fill="${theme.background}"/>`]);
    } else if (layer.kind === "polygon") {
      if (layer.features.length === 0) continue;
      const rows: string[] = [];
      if (layer.id === "land" && theme.waterline) {
        const wl = theme.waterline;
        for (const f of layer.features) {
          rows.push(`<path d="${f.d}" fill="none" stroke="${wl.stroke}" stroke-width="${wl.width * 2}" stroke-opacity="${wl.opacity}" stroke-linejoin="round"/>`);
        }
      }
      for (const f of layer.features) {
        if (layer.id === "land") {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="${theme.land.fill}" stroke="${theme.land.stroke}" stroke-width="${theme.land.strokeWidth}" stroke-linejoin="round"/>`);
        } else if (layer.id === "water") {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="${theme.lakes.fill}" stroke="${theme.lakes.stroke}" stroke-width="${theme.lakes.strokeWidth}" stroke-linejoin="round"/>`);
        } else if (layer.id === "regions") {
          const r = theme.regions;
          const idx = (f.fillIndex ?? 0) % r.fills.length;
          const stroke = f.confidence === "disputed" || !r.stroke ? "none" : r.stroke;
          rows.push(
            `<path data-id="${esc(f.id)}" d="${f.d}" fill="${r.fills[idx]}" fill-opacity="${r.opacity}" stroke="${stroke}" stroke-width="${r.strokeWidth}"${r.strokeDash ? ` stroke-dasharray="${r.strokeDash}"` : ""} stroke-linejoin="round"/>`,
          );
        } else {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="#888"/>`);
        }
      }
      g(rows);
    } else if (layer.kind === "line") {
      const rows: string[] = [];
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
        } else if (layer.id === "roads" || layer.id === "routes" || (f.group && theme.routeColors?.[f.group])) {
          const ro = theme.roads;
          const dash = isUncertain(f.confidence) || f.confidence === "disputed" ? ro.uncertainDash : ro.dash;
          const stroke =
            layer.id === "routes" || (f.group && theme.routeColors?.[f.group])
              ? (theme.routeColors?.[f.group ?? ""] ?? ro.stroke)
              : ro.stroke;
          const sw = layer.id === "routes" ? Math.max(ro.strokeWidth, 2) : ro.strokeWidth;
          rows.push(
            `<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`,
          );
          if (f.direction) rows.push(...routeArrows(f.d, f.direction, stroke, sw));
        } else {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="#888"/>`);
        }
      }
      if (rows.length) g(rows);
    } else if (layer.kind === "label") {
      const rows: string[] = [];
      for (const f of layer.features) {
        const isRegion = f.style === "region";
        const name = f.ns === "regions" ? names.regions(f.id) : names.places(f.id);
        const label = isUncertain(f.confidence) && !isRegion ? uncertainTag(name, tr._meta.lang) : name;
        const size = isRegion
          ? ty.region
          : f.importance === 3
            ? Number((ty.water * 0.8).toFixed(1))
            : ty.water;
        if (isRegion) {
          const ls = rtl ? 0 : theme.regionLabel.letterSpacing; // letter-spacing breaks Arabic joining
          const regionText = theme.regionLabel.uppercase && !rtl ? label.toLocaleUpperCase(tr._meta.lang) : label;
          rows.push(
            text(regionText, f.label.x, f.label.y, f.label.anchor, size, ` data-id="${esc(f.id)}" fill="${theme.regionLabel.fill}" fill-opacity="${theme.regionLabel.opacity}" font-weight="600" letter-spacing="${ls}"`, f.label.rotation, f.label.twoLine),
          );
        } else {
          rows.push(
            text(
              label,
              f.label.x,
              f.label.y,
              f.label.anchor,
              size,
              ` data-id="${esc(f.id)}"${rtl ? "" : ' font-style="italic"'}${haloAttrs(theme.waterLabel.fill)}`,
              f.label.rotation,
              f.label.twoLine,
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
        const imp = String(f.importance) as "1" | "2" | "3";
        const r = ty.marker[imp];
        const size = ty.place[imp];
        const hollow = isUncertain(f.confidence);
        const m = theme.marker;
        const fill = hollow ? m.hollowFill : m.fill;
        const stroke = hollow ? m.hollowStroke : m.stroke;
        const sw = hollow ? 1.8 : m.strokeWidth;
        let shape: string;
        if (f.category === "mountain") {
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
        const useShort = Boolean(f.group && (opts.variants?.[f.group] ?? bundle.variants[f.group]?.default) !== "all");
        let label = names.places(f.id, useShort);
        if (hollow) label = uncertainTag(label, tr._meta.lang);
        else if (opts.strictCertainty && f.confidence === "moderate") label += ` ${qMark(tr._meta.lang)}`;
        labels.push(
          text(
            label,
            f.label.x,
            f.label.y,
            f.label.anchor,
            size,
            ` data-id="${esc(f.id)}"${f.importance === 1 ? ' font-weight="700"' : ""}${hollow && !rtl ? ' font-style="italic"' : ""}${haloAttrs(theme.label.fill)}`,
            f.label.rotation,
            f.label.twoLine,
          ),
        );
      }
      if (markers.length) g([...markers, ...labels]);
    }
  }

  if (showFurniture) out.push(...furniture());

  function furniture(): string[] {
    const f = bundle.furniture;
    const ui = theme.ui;
    const rows: string[] = [`<g id="layer-furniture">`];
    // title
    rows.push(
      text(tr.maps[bundle.id]?.title ?? bundle.id, f.title.x, f.title.y, "left", 24, ` font-weight="700" fill="${ui.text}" stroke="${theme.label.halo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"`),
    );
    // north arrow
    const { x: nx, y: ny } = f.northArrow;
    rows.push(
      `<g id="north-arrow"><path d="M${nx},${ny - 28} L${nx + 10},${ny + 14} L${nx},${ny + 6} L${nx - 10},${ny + 14} Z" fill="${ui.text}" stroke="${theme.label.halo}" stroke-width="1.5" stroke-linejoin="round" paint-order="stroke"/>${text(names.ui("north_letter"), nx, ny - 34, "center", 14, ` font-weight="700"${haloAttrs(ui.text)}`)}</g>`,
    );
    // scale bar
    const sb = f.scaleBar;
    const bar = (y: number, len: number, value: number, unit: string): string => {
      const x = sb.x;
      const midLabel =
        value % 2 === 0
          ? text(String(value / 2), x + len / 2, y + 14, "center", 11, haloAttrs(ui.text))
          : "";
      return (
        `<path d="M${x},${y - 5} L${x},${y} L${x + len},${y} L${x + len},${y - 5} M${x + len / 2},${y - 4} L${x + len / 2},${y}" fill="none" stroke="${ui.text}" stroke-width="1.6" stroke-linejoin="miter"/>` +
        text("0", x, y + 14, "center", 11, haloAttrs(ui.text)) +
        midLabel +
        text(`${value} ${unit}`, x + len, y + 14, "center", 11, haloAttrs(ui.text))
      );
    };
    rows.push(
      `<g id="scale-bar">${bar(sb.y, sb.km.length, sb.km.value, names.ui("scale_km"))}${bar(sb.y + 30, sb.mi.length, sb.mi.value, names.ui("scale_mi"))}</g>`,
    );
    // legend
    const lg = f.legend;
    const items: { key: string; sym: (cx: number, cy: number) => string }[] = [
      { key: "legend_city", sym: (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="${ty.marker["1"]}" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>` },
      { key: "legend_town", sym: (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="${ty.marker["3"]}" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>` },
      {
        key: "legend_site",
        sym: (cx, cy) => {
          const h = ty.marker["3"] * 1.15;
          return `<path d="M${r1(cx)},${r1(cy - h)} L${r1(cx + h)},${r1(cy)} L${r1(cx)},${r1(cy + h)} L${r1(cx - h)},${r1(cy)} Z" fill="${theme.marker.fill}" stroke="${theme.marker.stroke}" stroke-width="${theme.marker.strokeWidth}"/>`;
        },
      },
      { key: "legend_mountain", sym: (cx, cy) => `<path d="M${cx},${cy - 7} L${cx + 7},${cy + 4} L${cx - 7},${cy + 4} Z" fill="${theme.mountain.fill}" stroke="${theme.mountain.stroke}" stroke-width="1.2" stroke-linejoin="round"/>` },
      { key: "legend_uncertain", sym: (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="${ty.marker["2"]}" fill="${theme.marker.hollowFill}" stroke="${theme.marker.hollowStroke}" stroke-width="1.8"/>` },
      {
        key: "legend_river",
        sym: (cx, cy) =>
          `<path d="M${cx - 14},${cy} Q${cx - 5},${cy - 3} ${cx},${cy} T${cx + 14},${cy}" fill="none" stroke="${theme.rivers.stroke}" stroke-width="${theme.rivers.strokeWidth}" stroke-linecap="round"/>`,
      },
      { key: "legend_road", sym: (cx, cy) => `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" stroke="${theme.roads.stroke}" stroke-width="${theme.roads.strokeWidth}" stroke-linecap="round"${theme.roads.dash ? ` stroke-dasharray="${theme.roads.dash}"` : ""}/>` },
      { key: "legend_road_uncertain", sym: (cx, cy) => `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" stroke="${theme.roads.stroke}" stroke-width="${theme.roads.strokeWidth}" stroke-linecap="round" stroke-dasharray="${theme.roads.uncertainDash}"/>` },
    ];
    rows.push(
      `<g id="legend"><rect x="${lg.x}" y="${lg.y}" width="${lg.width}" height="${lg.height}" rx="6" fill="${ui.panel}" fill-opacity="${ui.panelOpacity}" stroke="${ui.panelStroke}" stroke-width="1"/>`,
    );
    const symX = rtl ? lg.x + lg.width - 26 : lg.x + 26;
    const txtX = rtl ? lg.x + lg.width - 52 : lg.x + 52;
    const titleX = rtl ? lg.x + lg.width - 14 : lg.x + 14;
    const lgAnchor: LabelPos["anchor"] = rtl ? "right" : "left";
    rows.push(text(names.ui("legend_title"), titleX, lg.y + 24, lgAnchor, 14, ` font-weight="700" fill="${ui.text}"`));
    items.forEach((it, i) => {
      const cy = lg.y + 46 + i * 20;
      rows.push(it.sym(symX, cy));
      rows.push(text(names.ui(it.key), txtX, cy + 4, lgAnchor, 12, ` fill="${ui.text}"`));
    });
    rows.push(`</g>`);
    if (theme.frame) {
      const { stroke, strokeWidth, inset } = theme.frame;
      rows.push(
        `<rect id="map-frame" x="${inset}" y="${inset}" width="${W - inset * 2}" height="${H - inset * 2}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}"/>`,
      );
      if (theme.print && f.graticuleTicks?.length) {
        const furBoxes = [
          { x0: f.title.x - 6, y0: f.title.y - 32, x1: f.title.x + 450, y1: f.title.y + 10 },
          { x0: f.northArrow.x - 30, y0: f.northArrow.y - 40, x1: f.northArrow.x + 30, y1: f.northArrow.y + 40 },
          { x0: f.scaleBar.x - 8, y0: f.scaleBar.y - 26, x1: f.scaleBar.x + 260, y1: f.scaleBar.y + 36 },
          { x0: f.legend.x, y0: f.legend.y, x1: f.legend.x + f.legend.width, y1: f.legend.y + f.legend.height },
        ];
        const hitsFur = (x0: number, y0: number, x1: number, y1: number) =>
          furBoxes.some((b) => x0 < b.x1 + 2 && x1 > b.x0 - 2 && y0 < b.y1 + 2 && y1 > b.y0 - 2);
        const tickParts: string[] = [];
        for (const t of f.graticuleTicks) {
          const txHalo = `fill="${stroke}" fill-opacity="0.75" stroke="${theme.label.halo}" stroke-width="2" stroke-linejoin="round" paint-order="stroke" direction="ltr"`;
          if (t.edge === "left" && !hitsFur(inset + 6, t.pos - 6, inset + 36, t.pos + 6)) {
            tickParts.push(
              `<line x1="${inset}" y1="${t.pos}" x2="${inset + 4.5}" y2="${t.pos}" stroke="${stroke}" stroke-width="0.9"/>`,
              `<text x="${inset + 7}" y="${t.pos + 3}" text-anchor="start" font-size="8.5" ${txHalo}>${esc(t.label)}</text>`,
            );
          } else if (t.edge === "right" && !hitsFur(W - inset - 36, t.pos - 6, W - inset - 6, t.pos + 6)) {
            tickParts.push(
              `<line x1="${W - inset}" y1="${t.pos}" x2="${W - inset - 4.5}" y2="${t.pos}" stroke="${stroke}" stroke-width="0.9"/>`,
              `<text x="${W - inset - 7}" y="${t.pos + 3}" text-anchor="end" font-size="8.5" ${txHalo}>${esc(t.label)}</text>`,
            );
          } else if (t.edge === "top" && !hitsFur(t.pos - 16, inset + 5, t.pos + 16, inset + 17)) {
            tickParts.push(
              `<line x1="${t.pos}" y1="${inset}" x2="${t.pos}" y2="${inset + 4.5}" stroke="${stroke}" stroke-width="0.9"/>`,
              `<text x="${t.pos}" y="${inset + 14}" text-anchor="middle" font-size="8.5" ${txHalo}>${esc(t.label)}</text>`,
            );
          } else if (t.edge === "bottom" && !hitsFur(t.pos - 16, H - inset - 17, t.pos + 16, H - inset - 5)) {
            tickParts.push(
              `<line x1="${t.pos}" y1="${H - inset}" x2="${t.pos}" y2="${H - inset - 4.5}" stroke="${stroke}" stroke-width="0.9"/>`,
              `<text x="${t.pos}" y="${H - inset - 7}" text-anchor="middle" font-size="8.5" ${txHalo}>${esc(t.label)}</text>`,
            );
          }
        }
        if (tickParts.length) rows.push(`<g id="graticule-ticks">${tickParts.join("")}</g>`);
      }
    }
    rows.push(`</g>`);
    return rows;
  }

  out.push("</svg>");
  return out.filter(Boolean).join("\n");
}
