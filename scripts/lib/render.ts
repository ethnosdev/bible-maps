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

const isUncertain = (c?: Confidence): boolean => c === "disputed" || c === "traditional";

interface Names {
  places(id: string): string;
  regions(id: string): string;
  ui(key: string): string;
}

function makeNames(bundle: Bundle, tr: I18n, fallback?: I18n): Names {
  const get = (t: I18n | undefined, ns: "places" | "regions", id: string): string | undefined => {
    const e = t?.[ns][id];
    if (e === undefined) return undefined;
    if (typeof e === "string") return e;
    return e.eras?.[bundle.era] ?? e.default;
  };
  return {
    places: (id) => get(tr, "places", id) ?? get(fallback, "places", id) ?? id,
    regions: (id) => get(tr, "regions", id) ?? get(fallback, "regions", id) ?? id,
    ui: (k) => tr.ui[k] ?? fallback?.ui[k] ?? k,
  };
}

/** Physical text-anchor -> SVG text-anchor (SVG anchors are relative to the inline direction). */
function svgAnchor(anchor: LabelPos["anchor"], rtl: boolean): string {
  if (!rtl || anchor === "middle") return anchor;
  return anchor === "start" ? "end" : "start";
}

const PATTERNS: Record<string, string> = {
  dots: `<pattern id="pat-dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="0.9" fill="#000"/></pattern>`,
  hatch45: `<pattern id="pat-hatch45" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-1,8 L8,-1 M-1,1 L1,-1 M6,8 L8,6" stroke="#000" stroke-width="0.7"/></pattern>`,
  hatch135: `<pattern id="pat-hatch135" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-1,-1 L8,8 M-1,6 L1,8 M6,-1 L8,1" stroke="#000" stroke-width="0.7"/></pattern>`,
  cross: `<pattern id="pat-cross" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0,3.5 L7,3.5 M3.5,0 L3.5,7" stroke="#000" stroke-width="0.6"/></pattern>`,
};

export function renderSvg(bundle: Bundle, tr: I18n, theme: Theme, opts: RenderOptions = {}, fallback?: I18n): string {
  const { width: W, height: H } = bundle.viewport;
  const rtl = tr._meta.dir === "rtl";
  const names = makeNames(bundle, tr, fallback);
  const showUncertain = opts.showUncertain ?? true;
  const showFurniture = opts.furniture ?? true;
  const visible = opts.visibleLayers ?? new Set(bundle.layers.filter((l) => l.defaultVisible).map((l) => l.id));
  const ty = bundle.typography;
  const fontFamily = esc(theme.fontFamily);
  const usedPatterns = new Set<string>();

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
  ): string =>
    `<text x="${x}" y="${y}" text-anchor="${svgAnchor(anchor, rtl)}" font-size="${size}"${extra}>${esc(s)}</text>`;

  const haloAttrs = (fill: string) =>
    ` fill="${fill}" stroke="${theme.label.halo}" stroke-width="${theme.label.haloWidth}" stroke-linejoin="round" paint-order="stroke"`;

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" lang="${esc(tr._meta.lang)}" font-family="${fontFamily}"${rtl ? ' direction="rtl"' : ""}>`,
  );
  out.push(`<title>${esc(tr.maps[bundle.id]?.title ?? bundle.id)}</title>`);
  const defsIndex = out.length;
  out.push("");

  for (const layer of bundle.layers) {
    if (!visible.has(layer.id)) continue;
    const g = (inner: string[]) => out.push(`<g id="layer-${layer.id}">`, ...inner, `</g>`);

    if (layer.kind === "background") {
      g([`<rect width="${W}" height="${H}" fill="${theme.background}"/>`]);
    } else if (layer.kind === "polygon") {
      if (layer.features.length === 0) continue;
      const rows: string[] = [];
      for (const f of layer.features) {
        if (layer.id === "land") {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="${theme.land.fill}" stroke="${theme.land.stroke}" stroke-width="${theme.land.strokeWidth}" stroke-linejoin="round"/>`);
        } else if (layer.id === "water") {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="${theme.lakes.fill}" stroke="${theme.lakes.stroke}" stroke-width="${theme.lakes.strokeWidth}" stroke-linejoin="round"/>`);
        } else if (layer.id === "regions") {
          const r = theme.regions;
          const idx = (f.fillIndex ?? 0) % r.fills.length;
          const noBorder = f.confidence === "disputed";
          const stroke = noBorder ? "none" : r.stroke;
          rows.push(
            `<path data-id="${esc(f.id)}" d="${f.d}" fill="${r.fills[idx]}" fill-opacity="${r.opacity}" stroke="${stroke}" stroke-width="${r.strokeWidth}" stroke-dasharray="${r.strokeDash}" stroke-linejoin="round"/>`,
          );
          const pat = r.patterns?.[idx];
          if (pat && pat !== "none") {
            usedPatterns.add(pat);
            rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="url(#pat-${pat})" fill-opacity="0.35" stroke="none"/>`);
          }
        } else {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="#888"/>`);
        }
      }
      g(rows);
    } else if (layer.kind === "line") {
      const rows: string[] = [];
      for (const f of layer.features) {
        if (!showUncertain && isUncertain(f.confidence)) continue;
        if (layer.id === "rivers") {
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${theme.rivers.stroke}" stroke-width="${theme.rivers.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`);
        } else if (layer.id === "modern_borders") {
          const b = theme.modernBorders;
          rows.push(`<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${b.stroke}" stroke-width="${b.strokeWidth}" stroke-dasharray="${b.dash}" stroke-linejoin="round"/>`);
        } else if (layer.id === "roads") {
          const ro = theme.roads;
          const dash = isUncertain(f.confidence) || f.confidence === "disputed" ? ro.uncertainDash : ro.dash;
          rows.push(
            `<path data-id="${esc(f.id)}" d="${f.d}" fill="none" stroke="${ro.stroke}" stroke-width="${ro.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`,
          );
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
        const label = name + (isUncertain(f.confidence) && !isRegion ? " (?)" : "");
        const size = isRegion ? ty.region : ty.water;
        if (isRegion) {
          const ls = rtl ? 0 : theme.regionLabel.letterSpacing; // letter-spacing breaks Arabic joining
          rows.push(
            text(label, f.label.x, f.label.y, f.label.anchor, size, ` data-id="${esc(f.id)}" fill="${theme.regionLabel.fill}" fill-opacity="${theme.regionLabel.opacity}" font-weight="600" letter-spacing="${ls}"`),
          );
        } else {
          rows.push(
            text(label, f.label.x, f.label.y, f.label.anchor, size, ` data-id="${esc(f.id)}" font-style="italic"${haloAttrs(theme.waterLabel.fill)}`),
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
          shape = `<path d="M${f.x},${f.y - h} L${f.x + h},${f.y + r * 0.8} L${f.x - h},${f.y + r * 0.8} Z" fill="${hollow ? m.hollowFill : mt.fill}" stroke="${hollow ? m.hollowStroke : mt.stroke}" stroke-width="${hollow ? 1.8 : 1.2}" stroke-linejoin="round"/>`;
        } else if (f.category === "site") {
          const h = r * 1.15;
          shape = `<path d="M${f.x},${f.y - h} L${f.x + h},${f.y} L${f.x},${f.y + h} L${f.x - h},${f.y} Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
        } else {
          shape = `<circle cx="${f.x}" cy="${f.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
        }
        markers.push(`<g data-id="${esc(f.id)}">${shape}</g>`);
        let label = names.places(f.id);
        if (hollow) label += " (?)";
        else if (opts.strictCertainty && f.confidence === "moderate") label += " ?";
        labels.push(
          text(
            label,
            f.label.x,
            f.label.y,
            f.label.anchor,
            size,
            ` data-id="${esc(f.id)}"${f.importance === 1 ? ' font-weight="700"' : ""}${hollow ? ' font-style="italic"' : ""}${haloAttrs(theme.label.fill)}`,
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
      text(tr.maps[bundle.id]?.title ?? bundle.id, f.title.x, f.title.y, "start", 24, ` font-weight="700" fill="${ui.text}" stroke="${theme.label.halo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"`),
    );
    // north arrow
    const { x: nx, y: ny } = f.northArrow;
    rows.push(
      `<g id="north-arrow"><path d="M${nx},${ny - 28} L${nx + 10},${ny + 14} L${nx},${ny + 6} L${nx - 10},${ny + 14} Z" fill="${ui.text}" stroke="${theme.label.halo}" stroke-width="1.5" stroke-linejoin="round" paint-order="stroke"/>${text(names.ui("north_letter"), nx, ny - 34, "middle", 14, ` font-weight="700"${haloAttrs(ui.text)}`)}</g>`,
    );
    // scale bar
    const sb = f.scaleBar;
    const bar = (y: number, len: number, value: number, unit: string): string => {
      const x = sb.x;
      return (
        `<path d="M${x},${y - 5} L${x},${y} L${x + len},${y} L${x + len},${y - 5} M${x + len / 2},${y - 3} L${x + len / 2},${y}" fill="none" stroke="${ui.text}" stroke-width="1.6" stroke-linejoin="miter"/>` +
        text("0", x, y + 14, "middle", 11, haloAttrs(ui.text)) +
        text(`${value} ${unit}`, x + len, y + 14, "middle", 11, haloAttrs(ui.text))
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
      { key: "legend_mountain", sym: (cx, cy) => `<path d="M${cx},${cy - 7} L${cx + 7},${cy + 4} L${cx - 7},${cy + 4} Z" fill="${theme.mountain.fill}" stroke="${theme.mountain.stroke}" stroke-width="1.2" stroke-linejoin="round"/>` },
      { key: "legend_uncertain", sym: (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="${ty.marker["2"]}" fill="${theme.marker.hollowFill}" stroke="${theme.marker.hollowStroke}" stroke-width="1.8"/>` },
      { key: "legend_road", sym: (cx, cy) => `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" stroke="${theme.roads.stroke}" stroke-width="${theme.roads.strokeWidth}" stroke-linecap="round"${theme.roads.dash ? ` stroke-dasharray="${theme.roads.dash}"` : ""}/>` },
      { key: "legend_road_uncertain", sym: (cx, cy) => `<path d="M${cx - 14},${cy} L${cx + 14},${cy}" stroke="${theme.roads.stroke}" stroke-width="${theme.roads.strokeWidth}" stroke-linecap="round" stroke-dasharray="${theme.roads.uncertainDash}"/>` },
    ];
    rows.push(
      `<g id="legend"><rect x="${lg.x}" y="${lg.y}" width="${lg.width}" height="${lg.height}" rx="6" fill="${ui.panel}" fill-opacity="${ui.panelOpacity}" stroke="${ui.panelStroke}" stroke-width="1"/>`,
    );
    const symX = rtl ? lg.x + lg.width - 26 : lg.x + 26;
    const txtX = rtl ? lg.x + lg.width - 52 : lg.x + 52;
    const titleX = rtl ? lg.x + lg.width - 14 : lg.x + 14;
    const lgAnchor: LabelPos["anchor"] = rtl ? "end" : "start";
    rows.push(text(names.ui("legend_title"), titleX, lg.y + 24, lgAnchor, 14, ` font-weight="700" fill="${ui.text}"`));
    items.forEach((it, i) => {
      const cy = lg.y + 50 + i * 21;
      rows.push(it.sym(symX, cy));
      rows.push(text(names.ui(it.key), txtX, cy + 4, lgAnchor, 12, ` fill="${ui.text}"`));
    });
    rows.push(`</g>`, `</g>`);
    return rows;
  }

  out[defsIndex] = usedPatterns.size
    ? `<defs>${[...usedPatterns].map((p) => PATTERNS[p]).join("")}</defs>`
    : "";
  out.push("</svg>");
  return out.filter(Boolean).join("\n");
}
