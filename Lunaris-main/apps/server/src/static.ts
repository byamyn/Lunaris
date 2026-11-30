import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json"
};

/** Maps a URL path to a file under an explicit allow-list (no arbitrary file access). */
function resolveFile(urlPath: string): string | null {
  if (urlPath === "/" || urlPath === "/index.html") return path.join(root, "index.html");
  if (urlPath === "/styles.css" || urlPath === "/app.js") return path.join(root, urlPath.slice(1));
  if (urlPath === "/play") return path.join(root, "apps/web/play.html");
  const sub = (prefix: string, base: string): string | null => {
    if (!urlPath.startsWith(prefix)) return null;
    const full = path.resolve(base, urlPath.slice(prefix.length));
    return full.startsWith(base + path.sep) ? full : null;
  };
  return sub("/play/", path.join(root, "apps/web")) ?? sub("/assets/", path.join(root, "assets"));
}

export async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  let pathname: string;
  try { pathname = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname); } catch { return false; }
  const file = resolveFile(pathname);
  const type = file ? TYPES[path.extname(file)] : undefined;
  if (!file || !type) return false;
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      "content-type": type, "x-content-type-options": "nosniff",
      "referrer-policy": "same-origin", "cache-control": "no-cache"
    });
    res.end(req.method === "HEAD" ? undefined : body);
    return true;
  } catch { return false; }
}
