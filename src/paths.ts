import { posix } from "node:path";

/** Normalizes a docs-relative path. Returns null when ".." escapes the root. */
export function normalizeRelPath(input: string): string | null {
  const parts = input.replace(/\\/g, "/").split("/");
  const output: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (output.length === 0) return null;
      output.pop();
      continue;
    }
    output.push(part);
  }
  return output.join("/");
}

export function dirnameOf(relPath: string): string {
  const directory = posix.dirname(relPath);
  return directory === "." ? "" : directory;
}

/** `guide/install.md` -> `guide/install.html`, `index.md` -> `index.html`. */
export function outputPathFor(relPath: string): string {
  if (!relPath.endsWith(".md")) return relPath;
  const withoutExtension = relPath.slice(0, -3);
  if (withoutExtension === "index") return "index.html";
  if (withoutExtension.endsWith("/index")) return `${withoutExtension.slice(0, -6)}/index.html`;
  return `${withoutExtension}.html`;
}

export function urlFor(relPath: string): string {
  return `/${outputPathFor(relPath)}`;
}

/** Relative prefix from an output file back to the site root. */
export function rootPrefix(outputPath: string): string {
  const depth = outputPath.split("/").length - 1;
  return depth === 0 ? "" : "../".repeat(depth);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
