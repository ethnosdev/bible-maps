import type { Annotation, AuditSession, LabelEdit, LabelScope, MapAuditData, NewAnnotation, ViewContext } from "./types.js";

const STORAGE_KEY = "bible-maps-audit-session-v1";
const MAX_HISTORY = 100;

export function defaultReportFolder(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
}

export function createEmptySession(): AuditSession {
  const now = new Date().toISOString();
  return {
    version: 1,
    createdAt: now,
    updatedAt: now,
    sessionNote: "",
    reportFolder: defaultReportFolder(),
    maps: {},
  };
}

function emptyMapData(mapId: string): MapAuditData {
  return {
    mapId,
    generalNote: "",
    globalEdits: {},
    langEdits: {},
    annotations: [],
  };
}

function cloneSession(s: AuditSession): AuditSession {
  return JSON.parse(JSON.stringify(s)) as AuditSession;
}

export function countMapFindings(m: MapAuditData | undefined): {
  globalLabels: number;
  langLabels: number;
  annotations: number;
  hasGeneralNote: boolean;
  total: number;
} {
  if (!m) return { globalLabels: 0, langLabels: 0, annotations: 0, hasGeneralNote: false, total: 0 };
  const globalLabels = Object.keys(m.globalEdits).length;
  const langLabels = Object.values(m.langEdits).reduce((sum, rec) => sum + Object.keys(rec).length, 0);
  const annotations = m.annotations.length;
  const hasGeneralNote = m.generalNote.trim().length > 0;
  return {
    globalLabels,
    langLabels,
    annotations,
    hasGeneralNote,
    total: globalLabels + langLabels + annotations + (hasGeneralNote ? 1 : 0),
  };
}

export type StoreChangeKind = "full" | "text";

export class AuditStore {
  private session: AuditSession;
  private undoStack: AuditSession[] = [];
  private redoStack: AuditSession[] = [];
  private listeners = new Set<(kind: StoreChangeKind) => void>();

  constructor() {
    this.session = this.loadFromStorage() ?? createEmptySession();
  }

  private loadFromStorage(): AuditSession | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuditSession;
      if (parsed && parsed.version === 1 && typeof parsed.maps === "object") {
        return parsed;
      }
    } catch {
      // ignore corrupted storage
    }
    return null;
  }

  private persist(): void {
    this.session.updatedAt = new Date().toISOString();
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.session));
    } catch {
      // ignore quota errors
    }
  }

  private emit(kind: StoreChangeKind = "full"): void {
    for (const fn of this.listeners) fn(kind);
  }

  private pushUndo(): void {
    this.undoStack.push(cloneSession(this.session));
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
    this.redoStack = [];
  }

  subscribe(fn: (kind: StoreChangeKind) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getSession(): AuditSession {
    return this.session;
  }

  getMapData(mapId: string): MapAuditData | undefined {
    return this.session.maps[mapId];
  }

  private ensureMap(mapId: string): MapAuditData {
    let m = this.session.maps[mapId];
    if (!m) {
      m = emptyMapData(mapId);
      this.session.maps[mapId] = m;
    }
    return m;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(cloneSession(this.session));
    this.session = prev;
    this.persist();
    this.emit();
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(cloneSession(this.session));
    this.session = next;
    this.persist();
    this.emit();
    return true;
  }

  setSessionNote(text: string): void {
    if (this.session.sessionNote === text) return;
    this.session.sessionNote = text;
    this.persist();
    this.emit("text");
  }

  setReportFolder(folder: string): void {
    this.session.reportFolder = folder;
    this.persist();
    this.emit("text");
  }

  setMapGeneralNote(mapId: string, text: string): void {
    const m = this.ensureMap(mapId);
    if (m.generalNote === text) return;
    m.generalNote = text;
    this.persist();
    this.emit("text");
  }

  setLastView(mapId: string, view: ViewContext): void {
    const m = this.session.maps[mapId];
    if (!m) return;
    m.lastView = view;
    this.persist();
  }

  setLabelEdit(mapId: string, labelId: string, scope: LabelScope, edit: LabelEdit, view?: ViewContext): void {
    this.pushUndo();
    const m = this.ensureMap(mapId);
    if (view) m.lastView = view;
    const stored: LabelEdit = {
      ...edit,
      viewTheme: view?.theme ?? edit.viewTheme,
      viewLang: view?.lang ?? edit.viewLang,
    };
    if (scope === "global") {
      m.globalEdits[labelId] = stored;
    } else {
      m.langEdits[scope] ??= {};
      m.langEdits[scope]![labelId] = stored;
    }
    this.persist();
    this.emit();
  }

  /** Move an existing label edit between global and a specific language scope. */
  moveLabelEditScope(mapId: string, labelId: string, from: LabelScope, to: LabelScope, edit: LabelEdit): void {
    if (from === to) return;
    this.pushUndo();
    const m = this.ensureMap(mapId);
    if (from === "global") {
      delete m.globalEdits[labelId];
    } else if (m.langEdits[from]) {
      delete m.langEdits[from]![labelId];
      if (Object.keys(m.langEdits[from]!).length === 0) delete m.langEdits[from];
    }
    if (to === "global") {
      m.globalEdits[labelId] = { ...edit };
    } else {
      m.langEdits[to] ??= {};
      m.langEdits[to]![labelId] = { ...edit };
    }
    this.persist();
    this.emit();
  }

  revertLabelEdit(mapId: string, labelId: string, scope: LabelScope | "all"): void {
    const m = this.session.maps[mapId];
    if (!m) return;
    this.pushUndo();
    if (scope === "all" || scope === "global") {
      delete m.globalEdits[labelId];
    }
    if (scope === "all") {
      for (const lang of Object.keys(m.langEdits)) {
        delete m.langEdits[lang]![labelId];
        if (Object.keys(m.langEdits[lang]!).length === 0) delete m.langEdits[lang];
      }
    } else if (scope !== "global" && m.langEdits[scope]) {
      delete m.langEdits[scope]![labelId];
      if (Object.keys(m.langEdits[scope]!).length === 0) delete m.langEdits[scope];
    }
    this.persist();
    this.emit();
  }

  addAnnotation(mapId: string, ann: NewAnnotation): Annotation {
    this.pushUndo();
    const m = this.ensureMap(mapId);
    m.lastView = ann.view;
    const nextNum = m.annotations.reduce((mx, a) => Math.max(mx, a.number), 0) + 1;
    const created = {
      ...ann,
      id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      number: nextNum,
      createdAt: new Date().toISOString(),
    } as Annotation;
    m.annotations.push(created);
    this.persist();
    this.emit();
    return created;
  }

  updateAnnotation(mapId: string, annId: string, updater: (prev: Annotation) => Annotation, recordUndo = true): void {
    const m = this.session.maps[mapId];
    if (!m) return;
    const idx = m.annotations.findIndex((a) => a.id === annId);
    if (idx < 0) return;
    if (recordUndo) this.pushUndo();
    m.annotations[idx] = updater(m.annotations[idx]!);
    this.persist();
    this.emit(recordUndo ? "full" : "text");
  }

  deleteAnnotation(mapId: string, annId: string): void {
    const m = this.session.maps[mapId];
    if (!m) return;
    const idx = m.annotations.findIndex((a) => a.id === annId);
    if (idx < 0) return;
    this.pushUndo();
    m.annotations.splice(idx, 1);
    // Keep sequential numbering clean (1, 2, 3...)
    m.annotations.forEach((a, i) => {
      a.number = i + 1;
    });
    this.persist();
    this.emit();
  }

  loadSession(session: AuditSession): void {
    this.pushUndo();
    this.session = cloneSession(session);
    this.persist();
    this.emit();
  }

  resetSession(): void {
    this.pushUndo();
    this.session = createEmptySession();
    this.persist();
    this.emit();
  }

  totalFindings(): number {
    let total = this.session.sessionNote.trim().length > 0 ? 1 : 0;
    for (const m of Object.values(this.session.maps)) {
      total += countMapFindings(m).total;
    }
    return total;
  }
}
