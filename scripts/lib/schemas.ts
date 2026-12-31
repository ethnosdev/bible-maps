/**
 * Shared Zod schemas and types for map configs, themes, i18n files and compiled bundles.
 * The bundle format is the contract consumed by the SVG renderer, the web demo and the
 * Flutter package. See PROJECT_SPEC.md section 6 and docs/BUNDLE_FORMAT.md.
 */
import { z } from "zod";

export const Confidence = z.enum(["high", "moderate", "disputed", "traditional"]);
export type Confidence = z.infer<typeof Confidence>;

/* ------------------------------ map config ------------------------------ */

const LayerFilter = z
  .object({
    categories: z.array(z.string()).optional(),
    minImportance: z.number().int().optional(),
    maxImportance: z.number().int().optional(),
    includeIds: z.array(z.string()).optional(),
    excludeIds: z.array(z.string()).optional(),
  })
  .strict();

const LabelOverride = z
  .object({
    anchor: z.enum(["left", "center", "right"]).optional(),
    dx: z.number().default(0),
    dy: z.number().default(0),
    rotation: z.number().min(-90).max(90).optional(),
    twoLine: z.boolean().optional(),
    leader: z.boolean().optional(),
  })
  .strict();

export const LayerRole = z.enum(["regions", "empire", "route", "refuge", "capital"]);
export type LayerRole = z.infer<typeof LayerRole>;

export const LegendItem = z
  .object({
    key: z.string(),
    symbol: z.enum([
      "capital",
      "city",
      "town",
      "site",
      "refuge",
      "mountain",
      "uncertain",
      "river",
      "road",
      "road_uncertain",
      "region_border",
      "route",
      "empire",
    ]),
    group: z.string().optional(),
    direction: z.enum(["forward", "backward", "both"]).optional(),
  })
  .strict();
export type LegendItem = z.infer<typeof LegendItem>;

export const MapConfig = z
  .object({
    id: z.string(),
    era: z.string(),
    viewport: z.object({ width: z.number().positive(), height: z.number().positive() }),
    bounds: z.object({ west: z.number(), east: z.number(), south: z.number(), north: z.number() }),
    projection: z.object({
      type: z.enum(["conicConformal", "albers"]),
      parallels: z.tuple([z.number(), z.number()]),
      rotate: z.tuple([z.number(), z.number()]),
    }),
    simplification: z.object({
      coastline_percent: z.number().min(1).max(100),
      rivers_percent: z.number().min(1).max(100),
      lakes_percent: z.number().min(1).max(100),
      borders_percent: z.number().min(1).max(100),
      smooth_coastline: z.boolean().optional(),
    }),
    typography: z.object({
      place: z.object({ "1": z.number(), "2": z.number(), "3": z.number() }),
      region: z.number(),
      water: z.number(),
      /** Marker radius in viewport units by place importance. */
      marker: z.object({ "1": z.number(), "2": z.number(), "3": z.number() }),
    }),
    layers: z.array(
      z.object({
        id: z.string(),
        type: z.enum(["background", "polygon", "line", "point", "label"]),
        role: LayerRole.optional(),
        source: z.string().nullable().optional(),
        filter: LayerFilter.optional(),
        transform: z.enum(["innerlines"]).optional(),
        clipToLand: z.boolean().optional(),
        smooth: z.boolean().optional(),
        snapToPlaces: z.boolean().optional(),
        noInnerBorders: z.boolean().optional(),
        includeOuterLandBorders: z.boolean().optional(),
        inlandBorderOnly: z.boolean().optional(),
        defaultVisible: z.boolean(),
        future: z.boolean().optional(),
      }),
    ),
    qc: z
      .object({
        requireFullRegionCoverage: z.boolean().default(true),
        checkRegionOverlaps: z.boolean().default(true),
        checkRegionLabelContainment: z.boolean().default(true),
        regionLabelAllowOffshoreIds: z.array(z.string()).default([]),
        checkOffshoreRiverEnds: z.boolean().default(true),
        clipRiversToLand: z.boolean().default(false),
        checkOverlandRouteWater: z.boolean().default(false),
      })
      .strict()
      .optional(),
    legendItems: z.array(LegendItem).optional(),
    defaultVariants: z.record(z.string(), z.string()).default({}),
    importanceOverrides: z.record(z.string(), z.union([z.literal(1), z.literal(2), z.literal(3)])).optional(),
    labelOverrides: z.record(z.string(), LabelOverride).default({}),
    labelOverridesByLang: z.record(z.string(), z.record(z.string(), LabelOverride)).optional(),
    furniture: z.object({
      title: z.object({ x: z.number(), y: z.number() }),
      northArrow: z.object({ x: z.number(), y: z.number() }),
      scaleBar: z.object({ x: z.number(), y: z.number(), kmChoices: z.array(z.number()) }),
      legend: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }),
      graticuleTicks: z
        .array(
          z.object({
            edge: z.enum(["top", "bottom", "left", "right"]),
            pos: z.number(),
            label: z.string(),
          }),
        )
        .optional(),
    }),
  })
  .strict();
export type MapConfig = z.infer<typeof MapConfig>;

/* --------------------------------- theme -------------------------------- */

const Stroke = z.object({ stroke: z.string(), strokeWidth: z.number() });
export const Theme = z
  .object({
    id: z.string(),
    name: z.string(),
    print: z.boolean(),
    fontFamily: z.string(),
    background: z.string(),
    land: Stroke.extend({ fill: z.string() }),
    lakes: Stroke.extend({ fill: z.string() }),
    waterline: z
      .object({
        stroke: z.string(),
        width: z.number().positive(),
        opacity: z.number().min(0).max(1),
      })
      .optional(),
    rivers: Stroke.extend({ tributaryWidth: z.number().optional() }),
    regions: z.object({
      fills: z.array(z.string()).min(1),
      opacity: z.number(),
      stroke: z.string().nullable(),
      strokeWidth: z.number(),
      strokeDash: z.string(),
    }),
    routeColors: z.record(z.string(), z.string()).optional(),
    routeDashes: z.record(z.string(), z.string()).optional(),
    routeCasing: z.object({ stroke: z.string(), widthAdd: z.number().positive() }).optional(),
    empireColors: z
      .record(
        z.string(),
        z.object({
          fill: z.string(),
          stroke: z.string(),
          opacity: z.number().min(0).max(1),
          dash: z.string().optional(),
          strokeWidth: z.number().positive().optional(),
        }),
      )
      .optional(),
    modernBorders: Stroke.extend({ dash: z.string() }),
    roads: Stroke.extend({
      dash: z.string().nullable(),
      uncertainDash: z.string(),
      casing: z.string().optional(),
      casingWidth: z.number().optional(),
    }),
    marker: z.object({
      fill: z.string(),
      stroke: z.string(),
      strokeWidth: z.number(),
      hollowFill: z.string(),
      hollowStroke: z.string(),
    }),
    mountain: z.object({ fill: z.string(), stroke: z.string() }),
    label: z.object({ fill: z.string(), halo: z.string(), haloWidth: z.number() }),
    regionLabel: z.object({
      fill: z.string(),
      opacity: z.number(),
      letterSpacing: z.number(),
      uppercase: z.boolean().optional(),
      halo: z.string().optional(),
      haloWidth: z.number().optional(),
      haloOpacity: z.number().min(0).max(1).optional(),
    }),
    waterLabel: z.object({ fill: z.string(), halo: z.string().optional() }),
    ui: z.object({
      text: z.string(),
      panel: z.string(),
      panelStroke: z.string(),
      panelOpacity: z.number(),
      titlePanel: z.boolean().optional(),
      leaderStroke: z.string().optional(),
    }),
    frame: z
      .object({
        stroke: z.string(),
        strokeWidth: z.number(),
        inset: z.number(),
        outerBg: z.string().optional(),
        double: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();
export type Theme = z.infer<typeof Theme>;

/* --------------------------------- i18n --------------------------------- */

const NameEntry = z.union([
  z.string(),
  z.object({
    default: z.string(),
    short: z.string().optional(),
    eras: z.record(z.string(), z.string()).optional(),
  }).strict(),
]);
export type NameEntry = z.infer<typeof NameEntry>;

export const I18n = z
  .object({
    _meta: z.object({
      lang: z.string(),
      dir: z.enum(["ltr", "rtl"]),
      name: z.string(),
      /** Place ids that had no translation and fell back to English. */
      fallback: z.array(z.string()).optional(),
    }),
    maps: z.record(z.string(), z.object({ title: z.string() })),
    places: z.record(z.string(), NameEntry),
    regions: z.record(z.string(), NameEntry),
    ui: z.record(z.string(), z.string()),
  })
  .strict();
export type I18n = z.infer<typeof I18n>;

/** Resolve a display name, honoring era-specific overrides and optional short form. */
export function resolveName(entry: NameEntry | undefined, era?: string, useShort = false): string | undefined {
  if (entry === undefined) return undefined;
  if (typeof entry === "string") return entry;
  if (useShort && entry.short) return entry.short;
  return (era && entry.eras?.[era]) || entry.default;
}

/* -------------------------------- bundle -------------------------------- */

export const Anchor = z.enum(["left", "center", "right"]);
export type Anchor = z.infer<typeof Anchor>;

const LabelPosBase = z.object({
  x: z.number(),
  y: z.number(),
  anchor: Anchor,
  rotation: z.number().optional(),
  twoLine: z.boolean().optional(),
  leader: z.boolean().optional(),
});

const LabelPos = LabelPosBase.extend({
  byLang: z.record(z.string(), LabelPosBase.partial()).optional(),
});
export type LabelPos = z.infer<typeof LabelPos>;

const PolygonFeature = z.object({
  id: z.string(),
  d: z.string(),
  confidence: Confidence.optional(),
  fillIndex: z.number().int().optional(),
});
const LineFeature = z.object({
  id: z.string(),
  d: z.string(),
  confidence: Confidence.optional(),
  group: z.string().optional(),
  variant: z.string().optional(),
  direction: z.enum(["forward", "backward", "both"]).optional(),
  riverClass: z.enum(["major", "tributary"]).optional(),
});
const PointFeature = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  category: z.string(),
  importance: z.number().int(),
  confidence: Confidence.optional(),
  group: z.string().optional(),
  variant: z.string().optional(),
  label: LabelPos,
});
const LabelFeature = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  style: z.enum(["region", "water"]),
  /** i18n namespace holding this feature's name. */
  ns: z.enum(["places", "regions"]),
  importance: z.number().int().min(1).max(3).optional(),
  confidence: Confidence.optional(),
  onWater: z.boolean().optional(),
  label: LabelPos,
});

export const Bundle = z
  .object({
    id: z.string(),
    era: z.string(),
    viewport: z.object({ width: z.number(), height: z.number() }),
    bounds: z.object({ west: z.number(), east: z.number(), south: z.number(), north: z.number() }),
    scaleMetersPerUnit: z.number().positive(),
    typography: MapConfig.shape.typography,
    variants: z.record(z.string(), z.object({ options: z.array(z.string()), default: z.string() })),
    furniture: z.object({
      title: z.object({ x: z.number(), y: z.number() }),
      northArrow: z.object({ x: z.number(), y: z.number() }),
      scaleBar: z.object({
        x: z.number(),
        y: z.number(),
        km: z.object({ value: z.number(), length: z.number() }),
        mi: z.object({ value: z.number(), length: z.number() }),
      }),
      legend: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }),
      graticuleTicks: z
        .array(
          z.object({
            edge: z.enum(["top", "bottom", "left", "right"]),
            pos: z.number(),
            label: z.string(),
          }),
        )
        .optional(),
    }),
    legendItems: z.array(LegendItem).optional(),
    layers: z.array(
      z.discriminatedUnion("kind", [
        z.object({ id: z.string(), kind: z.literal("background"), defaultVisible: z.boolean() }),
        z.object({
          id: z.string(),
          kind: z.literal("polygon"),
          role: LayerRole.optional(),
          defaultVisible: z.boolean(),
          future: z.boolean().optional(),
          innerBorders: z.string().optional(),
          features: z.array(PolygonFeature),
        }),
        z.object({
          id: z.string(),
          kind: z.literal("line"),
          role: LayerRole.optional(),
          defaultVisible: z.boolean(),
          features: z.array(LineFeature),
        }),
        z.object({ id: z.string(), kind: z.literal("point"), role: LayerRole.optional(), defaultVisible: z.boolean(), features: z.array(PointFeature) }),
        z.object({ id: z.string(), kind: z.literal("label"), defaultVisible: z.boolean(), features: z.array(LabelFeature) }),
      ]),
    ),
  })
  .strict();
export type Bundle = z.infer<typeof Bundle>;
