import { renderSvg, svgAnchor, type RenderOptions } from "../../scripts/lib/render.js";
import type { Anchor, Bundle, I18n, Theme } from "../../scripts/lib/schemas.js";
import {
  annotationBadgePos,
  autoPhysicalAnchor,
  clampRotation,
  dxDyToSvgXY,
  extractLabelMetas,
  isActuallyMultiLine,
  num1,
  resolveBundleLabelForLang,
  simplifyPoints,
  svgXYToDxDy,
} from "./geometry.js";
import { getEffectiveLabelEdit, patchBundleWithEdits } from "./patch-bundle.js";
import type { Annotation, EllipseAnnotation, LabelEdit, LabelMeta, MapAuditData, NewAnnotation } from "./types.js";

export type CanvasMode = "edit" | "circle" | "freehand";

export interface CanvasCallbacks {
  onSelectLabel(labelId: string | null): void;
  onSelectAnnotation(annId: string | null): void;
  onCommitLabelEdit(labelId: string, edit: LabelEdit): void;
  onCreateAnnotation(ann: NewAnnotation): void;
  onUpdateAnnotation(annId: string, updater: (prev: Annotation) => Annotation): void;
  onZoomChange(scale: number): void;
  getViewContext(): {
    theme: string;
    lang: string;
    visibleLayers: string[];
    variants: Record<string, string>;
    showUncertain: boolean;
    strictCertainty: boolean;
  };
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

type DragAction =
  | { kind: "pan"; startClientX: number; startClientY: number; startPanX: number; startPanY: number }
  | {
      kind: "label-move";
      labelId: string;
      meta: LabelMeta;
      textEl: SVGTextElement;
      origEdit: LabelEdit;
      startSvgX: number;
      startSvgY: number;
      startAnchorX: number;
      startAnchorY: number;
      startBoxLeft: number;
      startBoxRight: number;
      rtl: boolean;
      multiLine: boolean;
      moved: boolean;
      currentEdit: LabelEdit;
    }
  | {
      kind: "label-rotate";
      labelId: string;
      meta: LabelMeta;
      textEl: SVGTextElement;
      origEdit: LabelEdit;
      pivotX: number;
      pivotY: number;
      currentRot: number;
      moved: boolean;
    }
  | {
      kind: "draw-ellipse";
      startX: number;
      startY: number;
      currX: number;
      currY: number;
      shiftKey: boolean;
      previewEl: SVGEllipseElement;
    }
  | {
      kind: "draw-freehand";
      points: [number, number][];
      previewEl: SVGPathElement;
    }
  | {
      kind: "move-ann";
      annId: string;
      orig: Annotation;
      startX: number;
      startY: number;
      dx: number;
      dy: number;
      moved: boolean;
    }
  | {
      kind: "resize-ellipse";
      annId: string;
      orig: EllipseAnnotation;
      handle: "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";
      next: EllipseAnnotation;
      moved: boolean;
    };

interface SafariGestureEvent extends UIEvent {
  scale: number;
  rotation: number;
  clientX: number;
  clientY: number;
}

export class AuditCanvas {
  private stage: HTMLElement;
  private canvasEl: HTMLElement;
  private cb: CanvasCallbacks;

  private bundle: Bundle | null = null;
  private theme: Theme | null = null;
  private tr: I18n | null = null;
  private fallback: I18n | undefined = undefined;
  private mapData: MapAuditData | undefined = undefined;
  private renderOpts: RenderOptions = {};
  private metas = new Map<string, LabelMeta>();

  private mode: CanvasMode = "edit";
  private showGhosts = true;
  private selectedLabelId: string | null = null;
  private selectedAnnId: string | null = null;

  private scale = 1;
  private panX = 0;
  private panY = 0;
  private spaceHeld = false;
  private drag: DragAction | null = null;
  private gestureActive = false;
  private gestureScale = 1;
  private lastPointerX: number | undefined = undefined;
  private lastPointerY: number | undefined = undefined;

  constructor(stage: HTMLElement, canvasEl: HTMLElement, cb: CanvasCallbacks) {
    this.stage = stage;
    this.canvasEl = canvasEl;
    this.cb = cb;
    this.bindEvents();
  }

  setMode(mode: CanvasMode): void {
    this.mode = mode;
    this.stage.dataset.mode = mode;
    this.updateCursor();
  }

  getMode(): CanvasMode {
    return this.mode;
  }

  setShowGhosts(show: boolean): void {
    this.showGhosts = show;
    this.rebuildOverlay();
  }

  setSelection(labelId: string | null, annId: string | null): void {
    this.selectedLabelId = labelId;
    this.selectedAnnId = annId;
    this.rebuildOverlay();
  }

  getScale(): number {
    return this.scale;
  }

  fitToStage(): void {
    if (!this.bundle) return;
    const rect = this.stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const pad = 28;
    const s = Math.min(
      (rect.width - pad * 2) / this.bundle.viewport.width,
      (rect.height - pad * 2) / this.bundle.viewport.height,
      1.25,
    );
    this.scale = Math.max(0.25, s);
    this.panX = (rect.width - this.bundle.viewport.width * this.scale) / 2;
    this.panY = (rect.height - this.bundle.viewport.height * this.scale) / 2;
    this.applyTransform();
  }

  zoomBy(factor: number, clientX?: number, clientY?: number): void {
    const rect = this.stage.getBoundingClientRect();
    const cx = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const cy = clientY !== undefined ? clientY - rect.top : rect.height / 2;
    const prev = this.scale;
    const next = Math.max(0.25, Math.min(8, prev * factor));
    if (next === prev) return;
    const ratio = next / prev;
    this.panX = cx - (cx - this.panX) * ratio;
    this.panY = cy - (cy - this.panY) * ratio;
    this.scale = next;
    this.clampPan();
    this.applyTransform(true);
  }

  panBy(dx: number, dy: number): void {
    this.panX += dx;
    this.panY += dy;
    this.clampPan();
    this.applyTransform(false);
  }

  centerOnPoint(svgX: number, svgY: number, minScale = 1.6): void {
    const rect = this.stage.getBoundingClientRect();
    this.scale = Math.max(this.scale, minScale);
    this.panX = rect.width / 2 - svgX * this.scale;
    this.panY = rect.height / 2 - svgY * this.scale;
    this.clampPan();
    this.applyTransform(true);
  }

  private clampPan(): void {
    if (!this.bundle) return;
    const rect = this.stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const mapW = this.bundle.viewport.width * this.scale;
    const mapH = this.bundle.viewport.height * this.scale;
    const margin = Math.min(80, rect.width / 2, rect.height / 2, mapW / 2, mapH / 2);
    const minX = margin - mapW;
    const maxX = rect.width - margin;
    const minY = margin - mapH;
    const maxY = rect.height - margin;
    if (minX <= maxX) this.panX = Math.max(minX, Math.min(maxX, this.panX));
    if (minY <= maxY) this.panY = Math.max(minY, Math.min(maxY, this.panY));
  }

  private applyTransform(scaleChanged = true): void {
    this.canvasEl.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.scale})`;
    if (scaleChanged) {
      this.cb.onZoomChange(this.scale);
      this.rebuildOverlay();
    }
  }

  private updateCursor(): void {
    if (this.spaceHeld || this.drag?.kind === "pan") {
      this.stage.style.cursor = this.drag?.kind === "pan" ? "grabbing" : "grab";
    } else if (this.mode === "circle" || this.mode === "freehand") {
      this.stage.style.cursor = "crosshair";
    } else {
      this.stage.style.cursor = "default";
    }
  }

  render(
    bundle: Bundle,
    tr: I18n,
    fallback: I18n | undefined,
    theme: Theme,
    mapData: MapAuditData | undefined,
    renderOpts: RenderOptions,
  ): void {
    this.bundle = bundle;
    this.tr = tr;
    this.fallback = fallback;
    this.theme = theme;
    this.mapData = mapData;
    this.renderOpts = renderOpts;
    this.metas = extractLabelMetas(bundle, tr, fallback, {
      variants: renderOpts.variants,
      strictCertainty: renderOpts.strictCertainty,
    });

    const patched = patchBundleWithEdits(bundle, mapData, tr, fallback, {
      variants: renderOpts.variants,
      strictCertainty: renderOpts.strictCertainty,
    });
    const svgStr = renderSvg(patched, tr, theme, renderOpts, fallback);
    this.canvasEl.innerHTML = svgStr;

    const svg = this.getSvg();
    if (svg) {
      svg.style.display = "block";
      svg.style.userSelect = "none";
      // Mark editable label elements for hover styling
      for (const t of Array.from(svg.querySelectorAll<SVGTextElement>("text[data-id]"))) {
        const id = t.getAttribute("data-id")!;
        if (this.metas.has(id)) {
          t.classList.add("audit-editable-label");
          const isEdited = Boolean(
            mapData?.globalEdits[id] || mapData?.langEdits[tr._meta.lang]?.[id],
          );
          if (isEdited) t.classList.add("audit-edited-label");
        }
      }
      this.rebuildOverlay();
    }
  }

  private getSvg(): SVGSVGElement | null {
    return this.canvasEl.querySelector("svg");
  }

  private clientToSvg(clientX: number, clientY: number): [number, number] | null {
    const svg = this.getSvg();
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const res = pt.matrixTransform(ctm.inverse());
    return [res.x, res.y];
  }

  private getTextElement(labelId: string): SVGTextElement | null {
    const svg = this.getSvg();
    if (!svg) return null;
    return svg.querySelector<SVGTextElement>(`text[data-id="${CSS.escape(labelId)}"]`);
  }

  private rebuildOverlay(liveAngleDeg?: number): void {
    const svg = this.getSvg();
    if (!svg || !this.bundle || !this.tr) return;
    svg.querySelector("#audit-interactive-overlay")?.remove();
    const g = svgEl("g", { id: "audit-interactive-overlay", direction: "ltr" });
    const invScale = 1 / Math.max(0.4, this.scale);
    const lang = this.tr._meta.lang;

    // 1. Ghost markers & arrows for moved labels
    if (this.showGhosts && this.mapData) {
      const editedIds = new Set<string>([
        ...Object.keys(this.mapData.globalEdits),
        ...Object.keys(this.mapData.langEdits[lang] ?? {}),
      ]);
      for (const id of editedIds) {
        const meta = this.metas.get(id);
        if (!meta) continue;
        const edit = this.mapData.langEdits[lang]?.[id] ?? this.mapData.globalEdits[id];
        if (!edit) continue;
        const orig = resolveBundleLabelForLang(meta.origLabel, lang);
        const multi = isActuallyMultiLine(meta.displayName, edit.twoLine);
        const next = dxDyToSvgXY(meta, edit.dx, edit.dy, multi);
        const dist = Math.hypot(next.x - orig.x, next.y - orig.y);
        if (dist >= 1) {
          g.appendChild(
            svgEl("circle", {
              cx: num1(orig.x),
              cy: num1(orig.y),
              r: num1(3.2 * invScale),
              fill: "none",
              stroke: "#3b82f6",
              "stroke-width": num1(1.3 * invScale),
              "stroke-dasharray": `${num1(2 * invScale)} ${num1(2 * invScale)}`,
              opacity: "0.75",
              "pointer-events": "none",
            }),
          );
          g.appendChild(
            svgEl("line", {
              x1: num1(orig.x),
              y1: num1(orig.y),
              x2: num1(next.x),
              y2: num1(next.y),
              stroke: "#3b82f6",
              "stroke-width": num1(1.4 * invScale),
              "stroke-dasharray": `${num1(4 * invScale)} ${num1(3 * invScale)}`,
              opacity: "0.75",
              "pointer-events": "none",
            }),
          );
        }
      }
    }

    // 2. Red-circle & freehand annotations
    if (this.mapData) {
      for (const ann of this.mapData.annotations) {
        const selected = ann.id === this.selectedAnnId;
        const annG = svgEl("g", {
          "data-ann-id": ann.id,
          class: selected ? "audit-ann selected" : "audit-ann",
        });

        const badgeR = num1(10.5 * invScale);
        const { x: badgeX, y: badgeY } = annotationBadgePos(ann, badgeR, this.bundle.viewport);

        if (ann.kind === "ellipse") {
          annG.appendChild(
            svgEl("ellipse", {
              cx: num1(ann.cx),
              cy: num1(ann.cy),
              rx: num1(ann.rx),
              ry: num1(ann.ry),
              fill: selected ? "rgba(220,38,38,0.14)" : "rgba(220,38,38,0.06)",
              stroke: "#ffffff",
              "stroke-width": num1(5 * invScale),
              "stroke-opacity": "0.8",
              cursor: "move",
              "data-ann-body": ann.id,
            }),
          );
          annG.appendChild(
            svgEl("ellipse", {
              cx: num1(ann.cx),
              cy: num1(ann.cy),
              rx: num1(ann.rx),
              ry: num1(ann.ry),
              fill: "none",
              stroke: selected ? "#ef4444" : "#dc2626",
              "stroke-width": num1((selected ? 3.2 : 2.5) * invScale),
              cursor: "move",
              "data-ann-body": ann.id,
            }),
          );
          if (selected) {
            const handles: { key: "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se"; x: number; y: number; cur: string }[] = [
              { key: "n", x: ann.cx, y: ann.cy - ann.ry, cur: "ns-resize" },
              { key: "s", x: ann.cx, y: ann.cy + ann.ry, cur: "ns-resize" },
              { key: "e", x: ann.cx + ann.rx, y: ann.cy, cur: "ew-resize" },
              { key: "w", x: ann.cx - ann.rx, y: ann.cy, cur: "ew-resize" },
              { key: "nw", x: ann.cx - ann.rx, y: ann.cy - ann.ry, cur: "nwse-resize" },
              { key: "se", x: ann.cx + ann.rx, y: ann.cy + ann.ry, cur: "nwse-resize" },
              { key: "ne", x: ann.cx + ann.rx, y: ann.cy - ann.ry, cur: "nesw-resize" },
              { key: "sw", x: ann.cx - ann.rx, y: ann.cy + ann.ry, cur: "nesw-resize" },
            ];
            const hs = num1(4.8 * invScale);
            for (const h of handles) {
              annG.appendChild(
                svgEl("rect", {
                  x: num1(h.x - hs),
                  y: num1(h.y - hs),
                  width: num1(hs * 2),
                  height: num1(hs * 2),
                  rx: num1(1.5 * invScale),
                  fill: "#ffffff",
                  stroke: "#dc2626",
                  "stroke-width": num1(1.6 * invScale),
                  cursor: h.cur,
                  "data-ann-resize": h.key,
                  "data-ann-id": ann.id,
                }),
              );
            }
          }
        } else if (ann.points.length >= 2) {
          const d = `M${ann.points.map(([x, y]) => `${num1(x)},${num1(y)}`).join("L")}`;
          annG.appendChild(
            svgEl("path", {
              d,
              fill: "none",
              stroke: "transparent",
              "stroke-width": num1(14 * invScale),
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
              cursor: "move",
              "data-ann-body": ann.id,
            }),
          );
          annG.appendChild(
            svgEl("path", {
              d,
              fill: "none",
              stroke: "#ffffff",
              "stroke-width": num1(5.2 * invScale),
              "stroke-opacity": "0.8",
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
              "pointer-events": "none",
            }),
          );
          annG.appendChild(
            svgEl("path", {
              d,
              fill: "none",
              stroke: selected ? "#ef4444" : "#dc2626",
              "stroke-width": num1((selected ? 3.4 : 2.7) * invScale),
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
              "pointer-events": "none",
            }),
          );
        }

        annG.appendChild(
          svgEl("circle", {
            cx: badgeX,
            cy: badgeY,
            r: badgeR,
            fill: selected ? "#b91c1c" : "#dc2626",
            stroke: "#ffffff",
            "stroke-width": num1(2 * invScale),
            cursor: "pointer",
            "data-ann-body": ann.id,
          }),
        );
        const numTxt = svgEl("text", {
          x: badgeX,
          y: num1(badgeY + 4 * invScale),
          "text-anchor": "middle",
          "font-family": "Noto Sans, sans-serif",
          "font-size": num1(11.5 * invScale),
          "font-weight": "700",
          fill: "#ffffff",
          "pointer-events": "none",
        });
        numTxt.textContent = String(ann.number);
        annG.appendChild(numTxt);
        g.appendChild(annG);
      }
    }

    // 3. Selected label selection box, marker tether, and rotation handle
    if (this.selectedLabelId) {
      const meta = this.metas.get(this.selectedLabelId);
      const textEl = this.getTextElement(this.selectedLabelId);
      if (meta && textEl) {
        try {
          const bb = textEl.getBBox();
          const x = Number(textEl.getAttribute("x") ?? "0");
          const y = Number(textEl.getAttribute("y") ?? "0");
          const { edit } = getEffectiveLabelEdit(meta, this.mapData, lang);
          const rot = liveAngleDeg ?? edit.rotation ?? 0;

          // Tether line from place marker (f.x, f.y) to label anchor (x, y)
          if (meta.kind === "point") {
            g.appendChild(
              svgEl("circle", {
                cx: num1(meta.baseX),
                cy: num1(meta.baseY),
                r: num1(Math.max(meta.markerRadius + 3, 6 * invScale)),
                fill: "none",
                stroke: "#0ea5e9",
                "stroke-width": num1(1.4 * invScale),
                "pointer-events": "none",
              }),
            );
            g.appendChild(
              svgEl("line", {
                x1: num1(meta.baseX),
                y1: num1(meta.baseY),
                x2: num1(x),
                y2: num1(y),
                stroke: "#0ea5e9",
                "stroke-width": num1(1.2 * invScale),
                "stroke-dasharray": `${num1(3 * invScale)} ${num1(2.5 * invScale)}`,
                "pointer-events": "none",
              }),
            );
          }

          const pad = 3.5 * invScale;
          const bx = bb.x - pad;
          const by = bb.y - pad;
          const bw = bb.width + pad * 2;
          const bh = bb.height + pad * 2;
          const topCx = bx + bw / 2;
          const handleDist = 24 * invScale;
          const handleY = by - handleDist;

          const selG = svgEl("g", rot ? { transform: `rotate(${rot} ${x} ${y})` } : {});
          selG.appendChild(
            svgEl("rect", {
              x: num1(bx),
              y: num1(by),
              width: num1(bw),
              height: num1(bh),
              rx: num1(2.5 * invScale),
              fill: "rgba(37,99,235,0.08)",
              stroke: "#2563eb",
              "stroke-width": num1(1.5 * invScale),
              "pointer-events": "none",
            }),
          );
          // Anchor dot
          selG.appendChild(
            svgEl("circle", {
              cx: num1(x),
              cy: num1(y),
              r: num1(3.2 * invScale),
              fill: "#2563eb",
              stroke: "#ffffff",
              "stroke-width": num1(1.2 * invScale),
              "pointer-events": "none",
            }),
          );
          // Rotation stem & handle
          selG.appendChild(
            svgEl("line", {
              x1: num1(topCx),
              y1: num1(by),
              x2: num1(topCx),
              y2: num1(handleY),
              stroke: "#2563eb",
              "stroke-width": num1(1.4 * invScale),
              "pointer-events": "none",
            }),
          );
          selG.appendChild(
            svgEl("circle", {
              cx: num1(topCx),
              cy: num1(handleY),
              r: num1(6.2 * invScale),
              fill: "#ffffff",
              stroke: "#2563eb",
              "stroke-width": num1(2 * invScale),
              cursor: "grab",
              "data-handle": "rotate",
            }),
          );
          // Tiny curved rotation glyph inside knob
          selG.appendChild(
            svgEl("circle", {
              cx: num1(topCx),
              cy: num1(handleY),
              r: num1(2.2 * invScale),
              fill: "#2563eb",
              "pointer-events": "none",
            }),
          );

          if (liveAngleDeg !== undefined) {
            const pillW = 42 * invScale;
            const pillH = 18 * invScale;
            const pillX = topCx + 10 * invScale;
            const pillY = handleY - pillH / 2;
            selG.appendChild(
              svgEl("rect", {
                x: num1(pillX),
                y: num1(pillY),
                width: num1(pillW),
                height: num1(pillH),
                rx: num1(4 * invScale),
                fill: "#1e293b",
                "pointer-events": "none",
              }),
            );
            const degTxt = svgEl("text", {
              x: num1(pillX + pillW / 2),
              y: num1(pillY + 12.5 * invScale),
              "text-anchor": "middle",
              "font-family": "Noto Sans, sans-serif",
              "font-size": num1(10.5 * invScale),
              "font-weight": "700",
              fill: "#ffffff",
              "pointer-events": "none",
            });
            degTxt.textContent = `${liveAngleDeg}°`;
            selG.appendChild(degTxt);
          }

          g.appendChild(selG);
        } catch {
          // ignore if text element is hidden
        }
      }
    }

    svg.appendChild(g);
  }

  private applyLiveTextTransform(
    textEl: SVGTextElement,
    x: number,
    y: number,
    anchor: Anchor,
    rotation: number | undefined,
    rtl: boolean,
  ): void {
    const oldX = Number(textEl.getAttribute("x") ?? "0");
    const oldY = Number(textEl.getAttribute("y") ?? "0");
    const dx = x - oldX;
    const dy = y - oldY;
    textEl.setAttribute("x", String(num1(x)));
    textEl.setAttribute("y", String(num1(y)));
    textEl.setAttribute("text-anchor", svgAnchor(anchor, rtl));
    for (const tsp of Array.from(textEl.querySelectorAll("tspan"))) {
      const tx = Number(tsp.getAttribute("x") ?? String(oldX));
      const ty = Number(tsp.getAttribute("y") ?? String(oldY));
      tsp.setAttribute("x", String(num1(tx + dx)));
      tsp.setAttribute("y", String(num1(ty + dy)));
    }
    if (rotation && rotation !== 0) {
      textEl.setAttribute("transform", `rotate(${rotation} ${num1(x)} ${num1(y)})`);
    } else {
      textEl.removeAttribute("transform");
    }
  }

  private bindEvents(): void {
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && !isTextInput(e.target)) {
        if (!this.spaceHeld) {
          this.spaceHeld = true;
          this.updateCursor();
        }
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "Space") {
        this.spaceHeld = false;
        this.updateCursor();
      }
    });

    this.stage.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        if (this.gestureActive) return;

        let dx = e.deltaX;
        let dy = e.deltaY;
        if (e.deltaMode === WheelEvent.DOM_DELTA_LINE) {
          dx *= 16;
          dy *= 16;
        } else if (e.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
          const rect = this.stage.getBoundingClientRect();
          dx *= rect.width || 400;
          dy *= rect.height || 400;
        }

        if (e.ctrlKey || e.metaKey) {
          // Trackpad pinch-to-zoom (ctrlKey in Chrome/Firefox) or Cmd/Ctrl + scroll
          if (dy === 0) return;
          const isPinch = e.ctrlKey && !e.metaKey;
          const sensitivity = isPinch ? 0.01 : 0.005;
          const maxDelta = isPinch ? 25 : 50;
          const clampedDy = Math.max(-maxDelta, Math.min(maxDelta, dy));
          const factor = Math.exp(-clampedDy * sensitivity);
          this.zoomBy(factor, e.clientX, e.clientY);
          return;
        }

        // Two-finger trackpad scroll or mouse wheel -> pan (matches native macOS scrolling)
        if (e.shiftKey && dx === 0 && dy !== 0) {
          dx = dy;
          dy = 0;
        }
        this.panBy(-dx, -dy);
      },
      { passive: false },
    );

    // Safari macOS trackpad pinch-to-zoom emits gesturestart/gesturechange/gestureend
    this.stage.addEventListener(
      "gesturestart",
      ((ev: Event) => {
        const e = ev as SafariGestureEvent;
        e.preventDefault();
        this.gestureActive = true;
        this.gestureScale = e.scale || 1;
      }) as EventListener,
      { passive: false },
    );
    this.stage.addEventListener(
      "gesturechange",
      ((ev: Event) => {
        const e = ev as SafariGestureEvent;
        e.preventDefault();
        if (!this.gestureActive || !e.scale || this.gestureScale <= 0) return;
        const factor = e.scale / this.gestureScale;
        this.gestureScale = e.scale;
        const hasClient = Number.isFinite(e.clientX) && Number.isFinite(e.clientY) && (e.clientX !== 0 || e.clientY !== 0);
        this.zoomBy(factor, hasClient ? e.clientX : this.lastPointerX, hasClient ? e.clientY : this.lastPointerY);
      }) as EventListener,
      { passive: false },
    );
    this.stage.addEventListener(
      "gestureend",
      ((ev: Event) => {
        ev.preventDefault();
        this.gestureActive = false;
        this.gestureScale = 1;
      }) as EventListener,
      { passive: false },
    );

    this.stage.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      const svgPt = this.clientToSvg(e.clientX, e.clientY);
      if (!svgPt) return;
      const [sx, sy] = svgPt;

      // Middle click or Space+drag always pans
      if (e.button === 1 || this.spaceHeld) {
        this.startPan(e);
        return;
      }

      const target = e.target as Element | null;

      // 1. Rotation handle of selected label
      if (target?.getAttribute("data-handle") === "rotate" && this.selectedLabelId && this.tr) {
        const meta = this.metas.get(this.selectedLabelId);
        const textEl = this.getTextElement(this.selectedLabelId);
        if (meta && textEl) {
          const { edit } = getEffectiveLabelEdit(meta, this.mapData, this.tr._meta.lang);
          const pivotX = Number(textEl.getAttribute("x") ?? "0");
          const pivotY = Number(textEl.getAttribute("y") ?? "0");
          this.drag = {
            kind: "label-rotate",
            labelId: this.selectedLabelId,
            meta,
            textEl,
            origEdit: edit,
            pivotX,
            pivotY,
            currentRot: edit.rotation ?? 0,
            moved: false,
          };
          this.stage.setPointerCapture(e.pointerId);
          e.preventDefault();
          return;
        }
      }

      // 2. Resize handle of selected ellipse annotation
      const resizeKey = target?.getAttribute("data-ann-resize") as
        | "n"
        | "s"
        | "e"
        | "w"
        | "nw"
        | "ne"
        | "sw"
        | "se"
        | null;
      const resizeAnnId = target?.getAttribute("data-ann-id");
      if (resizeKey && resizeAnnId && this.mapData) {
        const ann = this.mapData.annotations.find((a) => a.id === resizeAnnId);
        if (ann && ann.kind === "ellipse") {
          this.drag = {
            kind: "resize-ellipse",
            annId: ann.id,
            orig: { ...ann },
            handle: resizeKey,
            next: { ...ann },
            moved: false,
          };
          this.stage.setPointerCapture(e.pointerId);
          e.preventDefault();
          return;
        }
      }

      // 3. Draw mode: Circle/Ellipse or Freehand
      if (this.mode === "circle") {
        const svg = this.getSvg();
        if (!svg) return;
        const invScale = 1 / Math.max(0.4, this.scale);
        const previewEl = svgEl("ellipse", {
          cx: num1(sx),
          cy: num1(sy),
          rx: 1,
          ry: 1,
          fill: "rgba(220,38,38,0.12)",
          stroke: "#dc2626",
          "stroke-width": num1(2.6 * invScale),
          "stroke-dasharray": `${num1(4 * invScale)} ${num1(3 * invScale)}`,
          "pointer-events": "none",
        });
        svg.appendChild(previewEl);
        this.drag = {
          kind: "draw-ellipse",
          startX: sx,
          startY: sy,
          currX: sx,
          currY: sy,
          shiftKey: e.shiftKey,
          previewEl,
        };
        this.stage.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }

      if (this.mode === "freehand") {
        const svg = this.getSvg();
        if (!svg) return;
        const invScale = 1 / Math.max(0.4, this.scale);
        const previewEl = svgEl("path", {
          d: `M${num1(sx)},${num1(sy)}`,
          fill: "none",
          stroke: "#dc2626",
          "stroke-width": num1(2.8 * invScale),
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "pointer-events": "none",
        });
        svg.appendChild(previewEl);
        this.drag = {
          kind: "draw-freehand",
          points: [[num1(sx), num1(sy)]],
          previewEl,
        };
        this.stage.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }

      // 4. Edit mode: click/drag existing annotation
      const annBodyId = target?.getAttribute("data-ann-body");
      if (annBodyId && this.mapData) {
        const ann = this.mapData.annotations.find((a) => a.id === annBodyId);
        if (ann) {
          this.selectedLabelId = null;
          this.selectedAnnId = ann.id;
          this.cb.onSelectLabel(null);
          this.cb.onSelectAnnotation(ann.id);
          this.rebuildOverlay();
          this.drag = {
            kind: "move-ann",
            annId: ann.id,
            orig: JSON.parse(JSON.stringify(ann)) as Annotation,
            startX: sx,
            startY: sy,
            dx: 0,
            dy: 0,
            moved: false,
          };
          this.stage.setPointerCapture(e.pointerId);
          e.preventDefault();
          return;
        }
      }

      // 5. Edit mode: click/drag editable label
      const textTarget = target?.closest?.("text[data-id]") as SVGTextElement | null;
      const labelId = textTarget?.getAttribute("data-id") ?? null;
      if (textTarget && labelId && this.metas.has(labelId) && this.tr) {
        const meta = this.metas.get(labelId)!;
        const lang = this.tr._meta.lang;
        const { edit } = getEffectiveLabelEdit(meta, this.mapData, lang);
        const startAnchorX = Number(textTarget.getAttribute("x") ?? "0");
        const startAnchorY = Number(textTarget.getAttribute("y") ?? "0");
        const bb = textTarget.getBBox();
        const multiLine = isActuallyMultiLine(meta.displayName, edit.twoLine);

        this.selectedLabelId = labelId;
        this.selectedAnnId = null;
        this.cb.onSelectAnnotation(null);
        this.cb.onSelectLabel(labelId);
        this.rebuildOverlay();

        this.drag = {
          kind: "label-move",
          labelId,
          meta,
          textEl: textTarget,
          origEdit: edit,
          startSvgX: sx,
          startSvgY: sy,
          startAnchorX,
          startAnchorY,
          startBoxLeft: bb.x,
          startBoxRight: bb.x + bb.width,
          rtl: this.tr._meta.dir === "rtl",
          multiLine,
          moved: false,
          currentEdit: { ...edit },
        };
        this.stage.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }

      // 6. Empty canvas background in Edit mode -> pan
      this.startPan(e);
    });

    this.stage.addEventListener("pointermove", (e) => {
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (!this.drag) return;
      if (this.drag.kind === "pan") {
        this.panX = this.drag.startPanX + (e.clientX - this.drag.startClientX);
        this.panY = this.drag.startPanY + (e.clientY - this.drag.startClientY);
        this.clampPan();
        this.applyTransform(false);
        return;
      }

      const svgPt = this.clientToSvg(e.clientX, e.clientY);
      if (!svgPt) return;
      const [sx, sy] = svgPt;

      if (this.drag.kind === "label-move") {
        const moveDx = sx - this.drag.startSvgX;
        const moveDy = sy - this.drag.startSvgY;
        if (Math.hypot(moveDx, moveDy) >= 0.8) this.drag.moved = true;

        let nextAnchor = this.drag.origEdit.anchor;
        let nextX = num1(this.drag.startAnchorX + moveDx);
        const nextY = num1(this.drag.startAnchorY + moveDy);

        // Auto-adjust physical anchor for place labels when not locked & unrotated
        if (
          this.drag.meta.kind === "point" &&
          !this.drag.origEdit.anchorLocked &&
          !(this.drag.origEdit.rotation && this.drag.origEdit.rotation !== 0)
        ) {
          const boxLeft = this.drag.startBoxLeft + moveDx;
          const boxRight = this.drag.startBoxRight + moveDx;
          if (this.drag.origEdit.leader) {
            const cx = (boxLeft + boxRight) / 2;
            nextAnchor = cx >= this.drag.meta.baseX ? "left" : "right";
            nextX = num1(nextAnchor === "left" ? boxLeft : boxRight);
          } else {
            const auto = autoPhysicalAnchor(boxLeft, boxRight, this.drag.meta.baseX);
            nextAnchor = auto.anchor;
            nextX = auto.anchorX;
          }
        }

        const { dx, dy } = svgXYToDxDy(this.drag.meta, nextX, nextY, this.drag.multiLine);
        this.drag.currentEdit = {
          ...this.drag.origEdit,
          dx,
          dy,
          anchor: nextAnchor,
        };
        this.applyLiveTextTransform(
          this.drag.textEl,
          nextX,
          nextY,
          nextAnchor,
          this.drag.origEdit.rotation,
          this.drag.rtl,
        );
        this.rebuildOverlay();
        return;
      }

      if (this.drag.kind === "label-rotate") {
        this.drag.moved = true;
        const raw = (Math.atan2(sy - this.drag.pivotY, sx - this.drag.pivotX) * 180) / Math.PI + 90;
        let clamped = clampRotation(raw);
        if (e.shiftKey) clamped = Math.round(clamped / 5) * 5;
        this.drag.currentRot = clamped;
        const x = Number(this.drag.textEl.getAttribute("x") ?? "0");
        const y = Number(this.drag.textEl.getAttribute("y") ?? "0");
        if (clamped !== 0) {
          this.drag.textEl.setAttribute("transform", `rotate(${clamped} ${num1(x)} ${num1(y)})`);
        } else {
          this.drag.textEl.removeAttribute("transform");
        }
        this.rebuildOverlay(clamped);
        return;
      }

      if (this.drag.kind === "draw-ellipse") {
        this.drag.currX = sx;
        this.drag.currY = sy;
        this.drag.shiftKey = e.shiftKey;
        const { cx, cy, rx, ry } = computeEllipseFromDrag(
          this.drag.startX,
          this.drag.startY,
          sx,
          sy,
          e.shiftKey,
        );
        this.drag.previewEl.setAttribute("cx", String(cx));
        this.drag.previewEl.setAttribute("cy", String(cy));
        this.drag.previewEl.setAttribute("rx", String(rx));
        this.drag.previewEl.setAttribute("ry", String(ry));
        return;
      }

      if (this.drag.kind === "draw-freehand") {
        const last = this.drag.points[this.drag.points.length - 1]!;
        if (Math.hypot(sx - last[0], sy - last[1]) >= 2) {
          this.drag.points.push([num1(sx), num1(sy)]);
          const d = `M${this.drag.points.map(([x, y]) => `${x},${y}`).join("L")}`;
          this.drag.previewEl.setAttribute("d", d);
        }
        return;
      }

      if (this.drag.kind === "move-ann") {
        this.drag.dx = sx - this.drag.startX;
        this.drag.dy = sy - this.drag.startY;
        if (Math.hypot(this.drag.dx, this.drag.dy) >= 0.8) this.drag.moved = true;
        const annEl = this.getSvg()?.querySelector<SVGGElement>(
          `g[data-ann-id="${CSS.escape(this.drag.annId)}"]`,
        );
        if (annEl) {
          annEl.setAttribute("transform", `translate(${num1(this.drag.dx)} ${num1(this.drag.dy)})`);
        }
        return;
      }

      if (this.drag.kind === "resize-ellipse") {
        this.drag.moved = true;
        const o = this.drag.orig;
        let x0 = o.cx - o.rx;
        let x1 = o.cx + o.rx;
        let y0 = o.cy - o.ry;
        let y1 = o.cy + o.ry;
        const h = this.drag.handle;
        if (h.includes("w")) x0 = Math.min(sx, x1 - 8);
        if (h.includes("e")) x1 = Math.max(sx, x0 + 8);
        if (h.includes("n")) y0 = Math.min(sy, y1 - 8);
        if (h.includes("s")) y1 = Math.max(sy, y0 + 8);
        const cx = num1((x0 + x1) / 2);
        const cy = num1((y0 + y1) / 2);
        let rx = num1(Math.max(6, (x1 - x0) / 2));
        let ry = num1(Math.max(6, (y1 - y0) / 2));
        if (e.shiftKey) {
          const r = Math.max(rx, ry);
          rx = r;
          ry = r;
        }
        this.drag.next = { ...o, cx, cy, rx, ry };
        // Live visual feedback by updating the annotation's ellipses in place
        const annG = this.getSvg()?.querySelector(`g[data-ann-id="${CSS.escape(this.drag.annId)}"]`);
        if (annG) {
          for (const ell of Array.from(annG.querySelectorAll("ellipse"))) {
            ell.setAttribute("cx", String(cx));
            ell.setAttribute("cy", String(cy));
            ell.setAttribute("rx", String(rx));
            ell.setAttribute("ry", String(ry));
          }
        }
      }
    });

    const finishDrag = (e: PointerEvent) => {
      if (!this.drag) return;
      const action = this.drag;
      this.drag = null;
      if (this.stage.hasPointerCapture(e.pointerId)) {
        this.stage.releasePointerCapture(e.pointerId);
      }
      this.updateCursor();

      if (action.kind === "pan") return;

      if (action.kind === "label-move") {
        if (action.moved) {
          this.cb.onCommitLabelEdit(action.labelId, action.currentEdit);
        }
        return;
      }

      if (action.kind === "label-rotate") {
        if (action.moved) {
          this.cb.onCommitLabelEdit(action.labelId, {
            ...action.origEdit,
            rotation: action.currentRot === 0 ? undefined : action.currentRot,
          });
        } else {
          this.rebuildOverlay();
        }
        return;
      }

      if (action.kind === "draw-ellipse") {
        action.previewEl.remove();
        const dist = Math.hypot(action.currX - action.startX, action.currY - action.startY);
        const view = this.cb.getViewContext();
        if (dist < 5) {
          this.cb.onCreateAnnotation({
            kind: "ellipse",
            cx: num1(action.startX),
            cy: num1(action.startY),
            rx: 28,
            ry: 28,
            tag: "issue",
            note: "",
            view,
          });
        } else {
          const { cx, cy, rx, ry } = computeEllipseFromDrag(
            action.startX,
            action.startY,
            action.currX,
            action.currY,
            action.shiftKey,
          );
          this.cb.onCreateAnnotation({
            kind: "ellipse",
            cx,
            cy,
            rx: Math.max(8, rx),
            ry: Math.max(8, ry),
            tag: "issue",
            note: "",
            view,
          });
        }
        return;
      }

      if (action.kind === "draw-freehand") {
        action.previewEl.remove();
        const view = this.cb.getViewContext();
        if (action.points.length >= 2) {
          const simplified = simplifyPoints(action.points, 1.8);
          this.cb.onCreateAnnotation({
            kind: "freehand",
            points: simplified,
            tag: "issue",
            note: "",
            view,
          });
        }
        return;
      }

      if (action.kind === "move-ann") {
        if (action.moved) {
          const { dx, dy, orig } = action;
          this.cb.onUpdateAnnotation(action.annId, () => {
            if (orig.kind === "ellipse") {
              return { ...orig, cx: num1(orig.cx + dx), cy: num1(orig.cy + dy) };
            }
            return {
              ...orig,
              points: orig.points.map(([x, y]) => [num1(x + dx), num1(y + dy)] as [number, number]),
            };
          });
        } else {
          this.rebuildOverlay();
        }
        return;
      }

      if (action.kind === "resize-ellipse") {
        if (action.moved) {
          const next = action.next;
          this.cb.onUpdateAnnotation(action.annId, () => next);
        } else {
          this.rebuildOverlay();
        }
      }
    };

    this.stage.addEventListener("pointerup", finishDrag);
    this.stage.addEventListener("pointercancel", finishDrag);
  }

  private startPan(e: PointerEvent): void {
    this.drag = {
      kind: "pan",
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: this.panX,
      startPanY: this.panY,
    };
    this.stage.setPointerCapture(e.pointerId);
    this.updateCursor();
  }
}

function computeEllipseFromDrag(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  square: boolean,
): { cx: number; cy: number; rx: number; ry: number } {
  let rx = Math.abs(x1 - x0) / 2;
  let ry = Math.abs(y1 - y0) / 2;
  if (square) {
    const r = Math.max(rx, ry);
    rx = r;
    ry = r;
    const cx = x0 + Math.sign(x1 - x0 || 1) * r;
    const cy = y0 + Math.sign(y1 - y0 || 1) * r;
    return { cx: num1(cx), cy: num1(cy), rx: num1(rx), ry: num1(ry) };
  }
  return {
    cx: num1((x0 + x1) / 2),
    cy: num1((y0 + y1) / 2),
    rx: num1(rx),
    ry: num1(ry),
  };
}

function isTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}
