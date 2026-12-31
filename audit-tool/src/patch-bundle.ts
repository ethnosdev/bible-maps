import type { Anchor, Bundle, I18n, LabelPos } from "../../scripts/lib/schemas.js";
import {
  dxDyToSvgXY,
  extractLabelMetas,
  isActuallyMultiLine,
  num1,
  resolveBundleLabelForLang,
  resolveRenderedName,
  svgXYToDxDy,
} from "./geometry.js";
import type { LabelEdit, LabelMeta, MapAuditData } from "./types.js";

/** Compute the effective LabelEdit (dx, dy, anchor, rotation, twoLine, leader) for a label in a language. */
export function getEffectiveLabelEdit(
  meta: LabelMeta,
  mapData: MapAuditData | undefined,
  lang: string,
): { edit: LabelEdit; source: "lang" | "global" | "original" } {
  const langEdit = mapData?.langEdits[lang]?.[meta.id];
  if (langEdit) return { edit: { ...langEdit }, source: "lang" };
  const globalEdit = mapData?.globalEdits[meta.id];
  if (globalEdit) return { edit: { ...globalEdit }, source: "global" };

  const base = resolveBundleLabelForLang(meta.origLabel, lang);
  const multi = isActuallyMultiLine(meta.displayName, base.twoLine);
  const { dx, dy } = svgXYToDxDy(meta, base.x, base.y, multi);
  return {
    edit: {
      dx,
      dy,
      anchor: base.anchor,
      rotation: base.rotation,
      twoLine: base.twoLine,
      leader: base.leader,
    },
    source: "original",
  };
}

/**
 * Produce a shallow-cloned Bundle with the user's label edits applied so that
 * `renderSvg(patched, tr, theme, opts, fallback)` renders the exact live preview.
 */
export function patchBundleWithEdits(
  bundle: Bundle,
  mapData: MapAuditData | undefined,
  tr: I18n,
  fallback: I18n | undefined,
  opts: { variants?: Record<string, string>; strictCertainty?: boolean } = {},
): Bundle {
  if (!mapData) return bundle;
  const hasGlobal = Object.keys(mapData.globalEdits).length > 0;
  const hasLang = Object.values(mapData.langEdits).some((m) => Object.keys(m).length > 0);
  if (!hasGlobal && !hasLang) return bundle;

  const lang = tr._meta.lang;
  const metas = extractLabelMetas(bundle, tr, fallback, opts);

  const buildLabelPos = (id: string, orig: LabelPos): LabelPos => {
    const meta = metas.get(id);
    if (!meta) return orig;
    const gEdit = mapData.globalEdits[id];
    const lEdit = mapData.langEdits[lang]?.[id];
    if (!gEdit && !lEdit) return orig;

    // Start from the original label position for the active language, then layer global & lang edits
    const active = lEdit ?? gEdit!;
    const name = resolveRenderedName(bundle, tr, fallback, meta.ns, id, {
      useShort: Boolean(meta.group && (opts.variants?.[meta.group] ?? bundle.variants[meta.group]?.default) !== "all"),
      confidence: meta.confidence,
      isRegion: meta.style === "region",
      strictCertainty: opts.strictCertainty,
    });
    const multi = isActuallyMultiLine(name, active.twoLine);
    const { x, y } = dxDyToSvgXY(meta, active.dx, active.dy, multi);

    const nextBase: LabelPos = {
      x,
      y,
      anchor: active.anchor,
    };
    if (active.rotation) nextBase.rotation = active.rotation;
    if (active.twoLine) nextBase.twoLine = true;
    if (active.leader) nextBase.leader = true;

    // Note: intentionally omit orig.byLang[lang] when patched so render.ts uses nextBase directly
    return nextBase;
  };

  return {
    ...bundle,
    layers: bundle.layers.map((layer) => {
      if (layer.kind === "label") {
        return {
          ...layer,
          features: layer.features.map((f) => ({
            ...f,
            label: buildLabelPos(f.id, f.label),
          })),
        };
      }
      if (layer.kind === "point") {
        return {
          ...layer,
          features: layer.features.map((f) => ({
            ...f,
            label: buildLabelPos(f.id, f.label),
          })),
        };
      }
      return layer;
    }),
  };
}

/** Convert a LabelEdit into the exact clean JSON shape used by maps/<id>.map.json. */
export interface MapJsonLabelOverride {
  anchor?: Anchor;
  dx: number;
  dy: number;
  rotation?: number;
  twoLine?: boolean;
  leader?: boolean;
}

export function toMapJsonOverride(edit: LabelEdit): MapJsonLabelOverride {
  const out: MapJsonLabelOverride = {
    anchor: edit.anchor,
    dx: num1(edit.dx),
    dy: num1(edit.dy),
  };
  if (edit.rotation && edit.rotation !== 0) out.rotation = Math.round(edit.rotation);
  if (edit.twoLine) out.twoLine = true;
  if (edit.leader) out.leader = true;
  return out;
}

export function isLabelEditDifferentFromOriginal(meta: LabelMeta, edit: LabelEdit, lang: string): boolean {
  const base = resolveBundleLabelForLang(meta.origLabel, lang);
  const multi = isActuallyMultiLine(meta.displayName, base.twoLine);
  const origDxDy = svgXYToDxDy(meta, base.x, base.y, multi);
  if (Math.abs(edit.dx - origDxDy.dx) >= 0.1) return true;
  if (Math.abs(edit.dy - origDxDy.dy) >= 0.1) return true;
  if (edit.anchor !== base.anchor) return true;
  if ((edit.rotation ?? 0) !== (base.rotation ?? 0)) return true;
  if (Boolean(edit.twoLine) !== Boolean(base.twoLine)) return true;
  if (Boolean(edit.leader) !== Boolean(base.leader)) return true;
  if ((edit.note ?? "").trim().length > 0) return true;
  return false;
}
