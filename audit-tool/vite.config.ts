import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const AUDIT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(AUDIT_DIR, "..");
const BUNDLES_DIR = path.join(ROOT, "dist", "bundles");
const MAPS_DIR = path.join(ROOT, "maps");
const THEMES_DIR = path.join(ROOT, "themes");
const I18N_DIR = path.join(ROOT, "i18n");
const REPORTS_DIR = path.join(ROOT, "docs", "visual-audit", "reports");

const SAFE_ID = /^[a-zA-Z0-9._-]+$/;

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

function sendError(res: ServerResponse, status: number, message: string): void {
  sendJson(res, status, { error: message });
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function assertSafeId(value: string, label: string): string {
  if (!value || value === "." || value === ".." || !SAFE_ID.test(value)) {
    throw new Error(`Invalid ${label}: ${value}`);
  }
  return value;
}

async function serveJsonFile(res: ServerResponse, filePath: string): Promise<void> {
  if (!existsSync(filePath)) {
    sendError(res, 404, `Not found: ${path.basename(filePath)}`);
    return;
  }
  const text = await readFile(filePath, "utf8");
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(text);
}

function auditApiPlugin(): Plugin {
  return {
    name: "bible-maps-audit-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? "";
        if (!rawUrl.startsWith("/api/")) {
          next();
          return;
        }
        const urlPath = rawUrl.split("?")[0] ?? "";
        try {
          if (req.method === "GET" && urlPath === "/api/manifest") {
            const bundles = existsSync(BUNDLES_DIR)
              ? (await readdir(BUNDLES_DIR))
                  .filter((f) => f.endsWith(".bundle.json"))
                  .map((f) => f.replace(/\.bundle\.json$/, ""))
                  .sort()
              : [];
            const themes = existsSync(THEMES_DIR)
              ? (await readdir(THEMES_DIR))
                  .filter((f) => f.endsWith(".json"))
                  .map((f) => f.replace(/\.json$/, ""))
                  .sort()
              : [];
            const langFiles = existsSync(I18N_DIR)
              ? (await readdir(I18N_DIR))
                  .filter((f) => f.endsWith(".json"))
                  .map((f) => f.replace(/\.json$/, ""))
                  .sort()
              : [];
            const languages = await Promise.all(
              langFiles.map(async (code) => {
                const raw = JSON.parse(await readFile(path.join(I18N_DIR, `${code}.json`), "utf8")) as {
                  _meta: { name: string; dir: "ltr" | "rtl" };
                };
                return { code, name: raw._meta.name, dir: raw._meta.dir };
              }),
            );
            sendJson(res, 200, { maps: bundles, themes, languages });
            return;
          }

          const bundleMatch = urlPath.match(/^\/api\/bundle\/([^/]+)$/);
          if (req.method === "GET" && bundleMatch) {
            const id = assertSafeId(decodeURIComponent(bundleMatch[1]!), "bundle id");
            await serveJsonFile(res, path.join(BUNDLES_DIR, `${id}.bundle.json`));
            return;
          }

          const cfgMatch = urlPath.match(/^\/api\/map-config\/([^/]+)$/);
          if (req.method === "GET" && cfgMatch) {
            const id = assertSafeId(decodeURIComponent(cfgMatch[1]!), "map id");
            await serveJsonFile(res, path.join(MAPS_DIR, `${id}.map.json`));
            return;
          }

          const themeMatch = urlPath.match(/^\/api\/theme\/([^/]+)$/);
          if (req.method === "GET" && themeMatch) {
            const id = assertSafeId(decodeURIComponent(themeMatch[1]!), "theme id");
            await serveJsonFile(res, path.join(THEMES_DIR, `${id}.json`));
            return;
          }

          const i18nMatch = urlPath.match(/^\/api\/i18n\/([^/]+)$/);
          if (req.method === "GET" && i18nMatch) {
            const code = assertSafeId(decodeURIComponent(i18nMatch[1]!), "lang code");
            await serveJsonFile(res, path.join(I18N_DIR, `${code}.json`));
            return;
          }

          if (req.method === "GET" && urlPath === "/api/reports") {
            if (!existsSync(REPORTS_DIR)) {
              sendJson(res, 200, { reports: [] });
              return;
            }
            const entries = await readdir(REPORTS_DIR, { withFileTypes: true });
            const reports: { folder: string; updatedAt: string; hasSession: boolean; hasReport: boolean }[] = [];
            for (const e of entries) {
              if (!e.isDirectory() || !SAFE_ID.test(e.name)) continue;
              const dir = path.join(REPORTS_DIR, e.name);
              const sessionPath = path.join(dir, "session.json");
              const reportPath = path.join(dir, "report.md");
              const hasSession = existsSync(sessionPath);
              const hasReport = existsSync(reportPath);
              if (!hasSession && !hasReport) continue;
              const st = await stat(hasSession ? sessionPath : reportPath);
              reports.push({
                folder: e.name,
                updatedAt: st.mtime.toISOString(),
                hasSession,
                hasReport,
              });
            }
            reports.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
            sendJson(res, 200, { reports });
            return;
          }

          const loadSessionMatch = urlPath.match(/^\/api\/reports\/([^/]+)\/session$/);
          if (req.method === "GET" && loadSessionMatch) {
            const folder = assertSafeId(decodeURIComponent(loadSessionMatch[1]!), "report folder");
            await serveJsonFile(res, path.join(REPORTS_DIR, folder, "session.json"));
            return;
          }

          if (req.method === "POST" && urlPath === "/api/reports/save") {
            const body = JSON.parse(await readBody(req)) as {
              folderName?: string;
              reportMd?: string;
              sessionJson?: unknown;
              images?: { filename: string; dataUrl: string }[];
            };
            const folderName = assertSafeId((body.folderName ?? "").trim(), "folder name");
            if (typeof body.reportMd !== "string") {
              sendError(res, 400, "Missing reportMd");
              return;
            }
            const targetDir = path.join(REPORTS_DIR, folderName);
            const resolved = path.resolve(targetDir);
            if (!resolved.startsWith(path.resolve(REPORTS_DIR) + path.sep)) {
              sendError(res, 400, "Invalid target folder");
              return;
            }
            await mkdir(resolved, { recursive: true });
            const savedFiles: string[] = [];

            const mdPath = path.join(resolved, "report.md");
            await writeFile(mdPath, body.reportMd, "utf8");
            savedFiles.push(path.relative(ROOT, mdPath));

            if (body.sessionJson !== undefined) {
              const sessionPath = path.join(resolved, "session.json");
              await writeFile(sessionPath, JSON.stringify(body.sessionJson, null, 2) + "\n", "utf8");
              savedFiles.push(path.relative(ROOT, sessionPath));
            }

            for (const img of body.images ?? []) {
              const fname = assertSafeId(img.filename, "image filename");
              if (!fname.endsWith(".png")) {
                throw new Error(`Image filename must end with .png: ${fname}`);
              }
              const prefix = "data:image/png;base64,";
              if (!img.dataUrl.startsWith(prefix)) {
                throw new Error(`Invalid PNG data URL for ${fname}`);
              }
              const buf = Buffer.from(img.dataUrl.slice(prefix.length), "base64");
              const imgPath = path.join(resolved, fname);
              await writeFile(imgPath, buf);
              savedFiles.push(path.relative(ROOT, imgPath));
            }

            sendJson(res, 200, {
              folder: folderName,
              dir: path.relative(ROOT, resolved),
              files: savedFiles,
            });
            return;
          }

          sendError(res, 404, `Unknown API route: ${urlPath}`);
        } catch (err) {
          sendError(res, 400, err instanceof Error ? err.message : String(err));
        }
      });
    },
  };
}

export default defineConfig({
  root: AUDIT_DIR,
  base: "./",
  server: {
    port: 5174,
    fs: {
      allow: [ROOT],
    },
  },
  plugins: [auditApiPlugin()],
});
