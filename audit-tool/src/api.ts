import type { Bundle, I18n, MapConfig, Theme } from "../../scripts/lib/schemas.js";
import type { AuditSession, Manifest, SavedReportInfo } from "./types.js";

const bundleCache = new Map<string, Bundle>();
const configCache = new Map<string, MapConfig>();
const themeCache = new Map<string, Theme>();
const i18nCache = new Map<string, I18n>();

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) detail = err.error;
    } catch {
      // ignore parse errors
    }
    throw new Error(`${detail} (${url})`);
  }
  return (await res.json()) as T;
}

export async function fetchManifest(): Promise<Manifest> {
  return fetchJson<Manifest>("/api/manifest");
}

export async function fetchBundle(id: string): Promise<Bundle> {
  let b = bundleCache.get(id);
  if (!b) {
    b = await fetchJson<Bundle>(`/api/bundle/${encodeURIComponent(id)}`);
    bundleCache.set(id, b);
  }
  return b;
}

export async function fetchMapConfig(id: string): Promise<MapConfig> {
  let c = configCache.get(id);
  if (!c) {
    c = await fetchJson<MapConfig>(`/api/map-config/${encodeURIComponent(id)}`);
    configCache.set(id, c);
  }
  return c;
}

export async function fetchTheme(id: string): Promise<Theme> {
  let t = themeCache.get(id);
  if (!t) {
    t = await fetchJson<Theme>(`/api/theme/${encodeURIComponent(id)}`);
    themeCache.set(id, t);
  }
  return t;
}

export async function fetchI18n(code: string): Promise<I18n> {
  let tr = i18nCache.get(code);
  if (!tr) {
    tr = await fetchJson<I18n>(`/api/i18n/${encodeURIComponent(code)}`);
    i18nCache.set(code, tr);
  }
  return tr;
}

export function clearDataCache(): void {
  bundleCache.clear();
  configCache.clear();
  themeCache.clear();
  i18nCache.clear();
}

export async function listSavedReports(): Promise<SavedReportInfo[]> {
  const res = await fetchJson<{ reports: SavedReportInfo[] }>("/api/reports");
  return res.reports;
}

export async function loadReportSession(folder: string): Promise<AuditSession> {
  return fetchJson<AuditSession>(`/api/reports/${encodeURIComponent(folder)}/session`);
}

export interface SaveReportPayload {
  folderName: string;
  reportMd: string;
  sessionJson: AuditSession;
  images: { filename: string; dataUrl: string }[];
}

export interface SaveReportResult {
  folder: string;
  dir: string;
  files: string[];
}

export async function saveReport(payload: SaveReportPayload): Promise<SaveReportResult> {
  return fetchJson<SaveReportResult>("/api/reports/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
