import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { SEARCH_JS, STYLE_CSS } from "./assets.ts";
import { createSiteContext, renderPage } from "./render.ts";
import type { Page, Project } from "./project.ts";
import { SteleError } from "./project.ts";
import { compareStrings } from "./paths.ts";

export interface BuildOptions {
  outDir: string;
  siteTitle?: string;
  /** Emit the search index (default true). */
  searchIndex?: boolean;
}

export interface BuildResult {
  outDir: string;
  files: string[];
  bytes: number;
  pages: number;
}

const MANIFEST = ".stele-manifest.json";

export async function buildSite(project: Project, options: BuildOptions): Promise<BuildResult> {
  if (project.pages.length === 0) throw new SteleError("no Markdown pages found; nothing to build");

  const siteTitle = options.siteTitle ?? project.pages.find((page) => page.relPath === "index.md")?.title ?? "Documentation";
  const context = createSiteContext(project, siteTitle);
  const outputs = new Map<string, string | Uint8Array>();

  const add = (path: string, content: string | Uint8Array): void => {
    if (outputs.has(path)) throw new SteleError(`two outputs collide at "${path}"`);
    outputs.set(path, content);
  };

  for (const page of project.pages) {
    add(page.outputPath, renderPage(context, page));
  }

  add("_stele/style.css", STYLE_CSS);
  add("_stele/search.js", SEARCH_JS);
  if (options.searchIndex !== false) {
    add("_stele/search-index.json", buildSearchIndex(project));
  }

  for (const asset of project.assets) {
    const bytes = await readFile(join(project.root, asset));
    add(asset, new Uint8Array(bytes));
  }

  const outDir = resolve(options.outDir);
  await mkdir(outDir, { recursive: true });

  const previous = await readManifest(outDir);
  const files = [...outputs.keys()].sort(compareStrings);

  let bytes = 0;
  for (const file of files) {
    const content = outputs.get(file);
    if (content === undefined) continue;
    const absolute = join(outDir, file);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content);
    bytes += typeof content === "string" ? Buffer.byteLength(content, "utf8") : content.byteLength;
  }

  for (const stale of previous) {
    if (files.includes(stale)) continue;
    if (!isSafeRelative(stale)) continue;
    try {
      await unlink(join(outDir, stale));
    } catch {
      // Already gone: the manifest is best-effort bookkeeping, not a lock.
    }
  }

  const manifest = {
    version: 1,
    files,
  };
  await writeFile(join(outDir, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  return { outDir, files, bytes, pages: project.pages.length };
}

function buildSearchIndex(project: Project): string {
  const pages = project.pages
    .map((page) => ({
      path: page.outputPath,
      title: page.title,
      description: page.description,
      headings: page.headings.filter((heading) => heading.depth > 1).map((heading) => heading.text),
      text: truncate(page.plainText, 1500),
    }))
    .sort((a, b) => compareStrings(a.path, b.path));

  return `${JSON.stringify({ version: 1, pages }, null, 2)}\n`;
}

function truncate(value: string, length: number): string {
  if (value.length <= length) return value;
  const cut = value.slice(0, length);
  const lastSpace = cut.lastIndexOf(" ");
  return `${lastSpace > length * 0.6 ? cut.slice(0, lastSpace) : cut}…`;
}

async function readManifest(outDir: string): Promise<string[]> {
  try {
    const raw = await readFile(join(outDir, MANIFEST), "utf8");
    const parsed = JSON.parse(raw) as { files?: unknown };
    if (!Array.isArray(parsed.files)) return [];
    return parsed.files.filter((file): file is string => typeof file === "string");
  } catch {
    return [];
  }
}

function isSafeRelative(path: string): boolean {
  if (path.startsWith("/") || path.includes("\\")) return false;
  const parts = path.split("/");
  return parts.every((part) => part !== "" && part !== "." && part !== "..");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kib = bytes / 1024;
  if (kib < 1024) return `${kib.toFixed(1)} KiB`;
  return `${(kib / 1024).toFixed(2)} MiB`;
}

export type { Page, Project };
