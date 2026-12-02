import { stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { normalizeRelPath } from "./paths.ts";

export interface ServeOptions {
  outDir: string;
  port?: number;
  host?: string;
}

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
};

export function startServer(options: ServeOptions): ReturnType<typeof Bun.serve> {
  const root = resolve(options.outDir);

  return Bun.serve({
    port: options.port ?? 4173,
    hostname: options.host ?? "127.0.0.1",
    async fetch(request) {
      const url = new URL(request.url);
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405, headers: { allow: "GET, HEAD" } });
      }

      let pathname: string;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        return new Response("Bad Request", { status: 400 });
      }

      const candidate = pathname.endsWith("/") ? `${pathname}index.html` : pathname;
      const normalized = normalizeRelPath(candidate);
      if (normalized === null) return notFound();

      let filePath = join(root, normalized);
      if (!filePath.startsWith(root + sep)) return notFound();

      let resolved = await existingFile(filePath);
      if (!resolved && extname(normalized) === "") {
        resolved = await existingFile(`${filePath}.html`);
      }
      if (!resolved && extname(normalized) === "") {
        resolved = await existingFile(join(filePath, "index.html"));
      }
      if (!resolved) return notFound();

      const contentType = CONTENT_TYPES[extname(resolved).toLowerCase()] ?? "application/octet-stream";
      return new Response(request.method === "HEAD" ? null : Bun.file(resolved), {
        headers: {
          "content-type": contentType,
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        },
      });
    },
  });
}

async function existingFile(path: string): Promise<string | null> {
  try {
    const info = await stat(path);
    return info.isFile() ? path : null;
  } catch {
    return null;
  }
}

function notFound(): Response {
  return new Response(
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>404 - not found</title></head>
<body style="font-family: system-ui, sans-serif; margin: 4rem auto; max-width: 32rem; line-height: 1.6">
<h1>404</h1><p>This page is not part of the preview build.</p><p><a href="/">Back to the docs</a></p>
</body></html>`,
    { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}
