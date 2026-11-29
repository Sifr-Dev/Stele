import { dirnameOf, normalizeRelPath } from "./paths.ts";

export interface PageTarget {
  kind: "page";
  relPath: string;
  anchor?: string;
}

export interface AnchorTarget {
  kind: "anchor";
  anchor: string;
}

export interface AssetTarget {
  kind: "asset";
  relPath: string;
}

export interface ExternalTarget {
  kind: "external";
  url: string;
}

export interface IgnoredTarget {
  kind: "ignored";
  reason: "mailto" | "tel" | "other-scheme";
}

export interface UnresolvedTarget {
  kind: "unresolved";
  reason: string;
}

export type LinkTarget = PageTarget | AnchorTarget | AssetTarget | ExternalTarget | IgnoredTarget | UnresolvedTarget;

export interface ResolveContext {
  pages: ReadonlySet<string>;
  assets: ReadonlySet<string>;
}

const SCHEME_PATTERN = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;

/** Classifies and resolves a deterministic subset of hrefs. No filesystem access. */
export function resolveHref(href: string, fromPage: string, context: ResolveContext): LinkTarget {
  const raw = href.trim();
  if (raw === "") return { kind: "unresolved", reason: "empty link target" };

  if (raw.startsWith("//")) return { kind: "external", url: `https:${raw}` };

  const scheme = SCHEME_PATTERN.exec(raw);
  if (scheme) {
    const name = (scheme[1] ?? "").toLowerCase();
    if (name === "http" || name === "https") return { kind: "external", url: raw };
    if (name === "mailto") return { kind: "ignored", reason: "mailto" };
    if (name === "tel") return { kind: "ignored", reason: "tel" };
    if (name === "javascript") return { kind: "unresolved", reason: "javascript: URLs are not allowed in documentation" };
    return { kind: "ignored", reason: "other-scheme" };
  }

  const hashIndex = raw.indexOf("#");
  const beforeHash = hashIndex === -1 ? raw : raw.slice(0, hashIndex);
  const rawAnchor = hashIndex === -1 ? "" : raw.slice(hashIndex + 1);
  const anchor = rawAnchor === "" ? undefined : safeDecode(rawAnchor);
  const queryIndex = beforeHash.indexOf("?");
  const pathPart = queryIndex === -1 ? beforeHash : beforeHash.slice(0, queryIndex);

  if (pathPart === "") {
    if (anchor === undefined) return { kind: "unresolved", reason: "empty link target" };
    return { kind: "anchor", anchor };
  }

  const decoded = safeDecode(pathPart);
  const isRootRelative = decoded.startsWith("/");
  const withoutLeadingSlash = isRootRelative ? decoded.replace(/^\/+/, "") : decoded;
  const trailingSlash = withoutLeadingSlash.endsWith("/");
  const base = isRootRelative ? "" : dirnameOf(fromPage);
  const normalized = normalizeRelPath(base === "" ? withoutLeadingSlash : `${base}/${withoutLeadingSlash}`);
  if (normalized === null) return { kind: "unresolved", reason: `link escapes the docs root: ${href}` };

  const page = findPage(normalized, trailingSlash, context.pages);
  if (page) return { kind: "page", relPath: page, ...(anchor ? { anchor } : {}) };

  if (context.assets.has(normalized)) return { kind: "asset", relPath: normalized };

  if (normalized === "") return { kind: "unresolved", reason: "link points at the docs root directory" };
  if (/[^/]+\.[A-Za-z0-9]+$/.test(normalized)) {
    return { kind: "unresolved", reason: `file not found: ${normalized}` };
  }
  return { kind: "unresolved", reason: `no page or asset matches "${normalized}"` };
}

function findPage(candidate: string, trailingSlash: boolean, pages: ReadonlySet<string>): string | null {
  if (candidate === "") return pages.has("index.md") ? "index.md" : null;

  if (candidate.endsWith(".md") && pages.has(candidate)) return candidate;
  if (candidate.endsWith(".html")) {
    const markdown = `${candidate.slice(0, -5)}.md`;
    if (pages.has(markdown)) return markdown;
    const index = `${candidate.slice(0, -5)}/index.md`;
    if (pages.has(index)) return index;
  }

  const direct = `${candidate}.md`;
  if (pages.has(direct)) return direct;
  const index = `${candidate}/index.md`;
  if (pages.has(index)) return index;
  if (trailingSlash && pages.has(`${candidate}/index.md`)) return `${candidate}/index.md`;
  return null;
}

export function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
