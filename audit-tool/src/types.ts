import type { Anchor, LabelPos } from "../../scripts/lib/schemas.js";

export interface LanguageMeta {
  code: string;
  name: string;
  dir: "ltr" | "rtl";
}

export interface Manifest {
  maps: string[];
  themes: string[];
  languages: LanguageMeta[];
}

export interface SavedReportInfo {
  folder: string;
  updatedAt: string;
  hasSession: boolean;
  hasReport: boolean;
}

export type LabelScope = "global" | string; // "global" or lang code e.g. "en" | "es" | "he" | "ar"

export interface LabelEdit {
  /** Offset in SVG viewport units relative to feature base (f.x, f.y), matching maps/*.map.json. */
  dx: number;
  dy: number;
  anchor: Anchor;
  /** True if the user manually picked/locked anchor instead of letting drag auto-adjust it. */
  anchorLocked?: boolean;
  rotation?: number;
  twoLine?: boolean;
  leader?: boolean;
  /** Optional human note/flag attached directly to this label (e.g. "wrong name", "remove"). */
  note?: string;
  /** View context where this edit was last made (used for PNG capture). */
  viewTheme?: string;
  viewLang?: string;
}

export type AnnotationKind = "ellipse" | "freehand";
export type AnnotationTag = "issue" | "question" | "historical";

export interface ViewContext {
  theme: string;
  lang: string;
  visibleLayers: string[];
  variants: Record<string, string>;
  showUncertain: boolean;
  strictCertainty: boolean;
}

export interface AnnotationBase {
  id: string;
  number: number;
  kind: AnnotationKind;
  tag: AnnotationTag;
  note: string;
  view: ViewContext;
  createdAt: string;
}

export interface EllipseAnnotation extends AnnotationBase {
  kind: "ellipse";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface FreehandAnnotation extends AnnotationBase {
  kind: "freehand";
  points: [number, number][];
}

export type Annotation = EllipseAnnotation | FreehandAnnotation;

export type NewAnnotation =
  | Omit<EllipseAnnotation, "id" | "number" | "createdAt">
  | Omit<FreehandAnnotation, "id" | "number" | "createdAt">;

export interface MapAuditData {
  mapId: string;
  generalNote: string;
  /** Global label overrides (maps/<id>.map.json -> labelOverrides). */
  globalEdits: Record<string, LabelEdit>;
  /** Per-language label overrides (maps/<id>.map.json -> labelOverridesByLang[lang]). */
  langEdits: Record<string, Record<string, LabelEdit>>;
  annotations: Annotation[];
  /** Last view used on this map (fallback when rendering PNGs). */
  lastView?: ViewContext;
}

export interface AuditSession {
  version: 1;
  createdAt: string;
  updatedAt: string;
  sessionNote: string;
  reportFolder: string;
  maps: Record<string, MapAuditData>;
}

export interface LabelMeta {
  id: string;
  layerId: string;
  kind: "point" | "label";
  style: "place" | "region" | "water";
  ns: "places" | "regions";
  /** Base projected anchor in viewport units (f.x, f.y from bundle). */
  baseX: number;
  baseY: number;
  /** Font size used by build-bundles.ts for baseline calculation. */
  bundleFontSize: number;
  /** Actual rendered font size (may differ slightly for Arabic regions or importance=3 water). */
  renderFontSize: number;
  markerRadius: number;
  origLabel: LabelPos;
  displayName: string;
  group?: string;
  variant?: string;
  confidence?: string;
}

export interface CollisionHit {
  lang: string;
  labelId: string;
  labelName: string;
  kind: "label-overlap" | "label-marker" | "label-furniture" | "label-frame-clip";
  targetId: string;
  detail: string;
}

export interface NearbyFeatures {
  places: string[];
  regions: string[];
  rivers: string[];
  roads: string[];
  water: string[];
  labels: string[];
}
