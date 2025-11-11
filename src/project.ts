import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { DiagnosticBag, type Diagnostic } from "./diag.ts";
import {
  DEFAULT_DIR,
  DEFAULT_LANG,
  parseFrontmatter,
  validateFrontmatter,
  type TextDirection,
} from "./frontmatter.ts";
import {
  collectLinks,
  blocksToPlainText,
  parseMarkdown,
  type Block,
  type CodeBlockNode,
  type FlatLink,
  type HeadingBlock,
  type MarkdownIssue,
} from "./markdown.ts";
import { compareStrings, outputPathFor, urlFor } from "./paths.ts";
import { slugify } from "./slug.ts";

export class SteleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SteleError";
  }
}

export interface Heading {
  depth: number;
  text: string;
  id: string;
  explicit: boolean;
  line: number;
}

export interface CodeBlockInfo {
  lang: string;
  meta: Record<string, string | true>;
  metaRaw: string;
  code: string;
  line: number;
}

export interface Page {
  relPath: string;
  outputPath: string;
  url: string;
  frontmatter: Record<string, unknown>;
  title: string;
  description: string;
  order: number;
  tags: string[];
  draft: boolean;
  updated?: string;
  /** Language tag for `<html lang>`; defaults to "en". */
  lang: string;
  /** Text direction for `<html dir>`; defaults to "ltr". */
  dir: TextDirection;
  blocks: Block[];
  headings: Heading[];
  codeBlocks: CodeBlockInfo[];
  links: FlatLink[];
  plainText: string;
  parseIssues: MarkdownIssue[];
  anchorIds: ReadonlySet<string>;
  bodyStartLine: number;
}

export interface Project {
  root: string;
  pages: Page[];
  pagePaths: ReadonlySet<string>;
  assets: string[];
  assetPaths: ReadonlySet<string>;
  diagnostics: Diagnostic[];
}

export interface LoadOptions {
  srcDir: string;
  /** Path shown in diagnostics instead of the absolute path. */
  displayRoot?: string;
  /** Draft pages are built and checked unless this is explicitly true. */
  excludeDrafts?: boolean;
}

export async function loadProject(options: LoadOptions): Promise<Project> {
  const root = options.srcDir;
  const displayRoot = options.displayRoot ?? root;
  let rootStat;
  try {
    rootStat = await stat(root);
  } catch {
    throw new SteleError(`docs directory does not exist: ${root}`);
  }
  if (!rootStat.isDirectory()) throw new SteleError(`docs path is not a directory: ${root}`);

  const markdownFiles: string[] = [];
  const assetFiles: string[] = [];
  await walk(root, "", markdownFiles, assetFiles);
  markdownFiles.sort(compareStrings);
  assetFiles.sort(compareStrings);

  const bag = new DiagnosticBag();
  const pages: Page[] = [];
  const pagePaths = new Set<string>();

  for (const relPath of markdownFiles) {
    pagePaths.add(relPath);
    const display = join(displayRoot, relPath);
    const source = await readFile(join(root, relPath), "utf8");
    const page = buildPage(relPath, source, display, bag);
    if (page.draft && options.excludeDrafts === true) continue;
    pages.push(page);
  }

  pages.sort((a, b) => (a.order !== b.order ? a.order - b.order : compareStrings(a.relPath, b.relPath)));

  return {
    root,
    pages,
    pagePaths,
    assets: assetFiles,
    assetPaths: new Set(assetFiles),
    diagnostics: bag.sorted(),
  };
}

async function walk(root: string, prefix: string, markdown: string[], assets: string[]): Promise<void> {
  const directory = prefix === "" ? root : join(root, prefix);
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((a, b) => compareStrings(a.name, b.name));
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const relPath = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name === "node_modules") continue;
      await walk(root, relPath, markdown, assets);
      continue;
    }
    if (!entry.isFile()) continue;
    if (entry.name === "stele.contract.json" || entry.name === ".stele-manifest.json") continue;
    if (entry.name.endsWith(".md")) markdown.push(relPath);
    else assets.push(relPath);
  }
}

export function buildPage(relPath: string, source: string, displayPath: string, bag: DiagnosticBag): Page {
  const frontmatter = parseFrontmatter(source);
  const bodyStartLine = frontmatter.bodyStartLine;
  const body = source.split("\n").slice(bodyStartLine - 1).join("\n");

  if (!frontmatter.present) {
    bag.error("frontmatter-missing", displayPath, 1, "page has no frontmatter block", "add a --- block with title, description and order");
  } else {
    for (const issue of frontmatter.issues) {
      bag.error("frontmatter-parse", displayPath, issue.line, issue.message);
    }
    const schemaIssues = validateFrontmatter(frontmatter.data);
    for (const issue of schemaIssues) {
      const line = frontmatter.keyLines[issue.field] ?? 1;
      bag.error("frontmatter-invalid", displayPath, line, `${issue.field}: ${issue.message}`);
    }
  }

  const parsed = parseMarkdown(body);
  const delta = bodyStartLine - 1;
  const blocks = shiftBlocks(parsed.blocks, delta);
  for (const issue of parsed.issues) {
    const severity = issue.code === "code-fence-unclosed" ? "error" : "error";
    if (severity === "error") bag.error(issue.code, displayPath, issue.line + delta, issue.message);
    else bag.warn(issue.code, displayPath, issue.line + delta, issue.message);
  }

  const headings: Heading[] = [];
  const codeBlocks: CodeBlockInfo[] = [];
  const anchorIds = new Set<string>();
  const firstLineById = new Map<string, number>();

  for (const block of blocks) {
    walkBlocks(block, (node) => {
      if (node.type === "code") codeBlocks.push(codeBlockInfo(node));
      if (node.type === "heading") {
        const base = node.slug === "" ? "section" : node.slug;
        const alreadyUsed = anchorIds.has(base);
        let id = base;
        if (alreadyUsed) {
          const previous = firstLineById.get(base);
          bag.error(
            "duplicate-heading",
            displayPath,
            node.line,
            `heading "${node.text}" produces duplicate id "${base}"${previous ? ` (first used on line ${previous})` : ""}`,
            "rename the heading or give it an explicit id with {#custom-id}",
          );
          id = allocateSuffix(base, anchorIds);
        }
        anchorIds.add(id);
        node.slug = id;
        if (!firstLineById.has(id)) firstLineById.set(id, node.line);
        headings.push({ depth: node.depth, text: node.text, id, explicit: node.explicitId !== undefined, line: node.line });
      }
    });
  }

  reportBlockingCodeLanguages(codeBlocks, displayPath, bag);

  // Heading level jumps are a structure smell, not a broken build.
  let previousDepth = 0;
  let seenHeading = false;
  for (const heading of headings) {
    if (!seenHeading) {
      if (heading.depth > 1) {
        bag.warn("heading-start-depth", displayPath, heading.line, `first heading is h${heading.depth}; start at h1`);
      }
      seenHeading = true;
    } else if (heading.depth > previousDepth + 1) {
      bag.warn("heading-level-jump", displayPath, heading.line, `heading jumps from h${previousDepth} to h${heading.depth}`);
    }
    previousDepth = heading.depth;
  }

  const title = asString(frontmatter.data["title"]) ?? headings.find((heading) => heading.depth === 1)?.text ?? titleFromPath(relPath);
  const description = asString(frontmatter.data["description"]) ?? "";
  const orderValue = frontmatter.data["order"];
  const order = typeof orderValue === "number" && Number.isFinite(orderValue) ? orderValue : 9999;
  const tagsValue = frontmatter.data["tags"];
  const tags = Array.isArray(tagsValue) ? tagsValue.filter((tag): tag is string => typeof tag === "string") : [];
  const updated = asString(frontmatter.data["updated"]);
  const lang = asString(frontmatter.data["lang"]) ?? DEFAULT_LANG;
  const dir: TextDirection = frontmatter.data["dir"] === "rtl" ? "rtl" : DEFAULT_DIR;

  return {
    relPath,
    outputPath: outputPathFor(relPath),
    url: urlFor(relPath),
    frontmatter: frontmatter.data,
    title,
    description,
    order,
    tags,
    draft: frontmatter.data["draft"] === true,
    ...(updated ? { updated } : {}),
    lang,
    dir,
    blocks,
    headings,
    codeBlocks,
    links: collectLinks(blocks),
    plainText: blocksToPlainText(blocks),
    parseIssues: parsed.issues,
    anchorIds,
    bodyStartLine,
  };
}

function codeBlockInfo(node: CodeBlockNode): CodeBlockInfo {
  return { lang: node.lang, meta: node.meta, metaRaw: node.metaRaw, code: node.code, line: node.line };
}

function reportBlockingCodeLanguages(blocks: readonly CodeBlockInfo[], displayPath: string, bag: DiagnosticBag): void {
  for (const block of blocks) {
    if (block.lang === "") {
      bag.error(
        "code-language-missing",
        displayPath,
        block.line,
        "fenced code block has no language",
        "annotate the fence, e.g. ```bash",
      );
    }
  }
}

function allocateSuffix(base: string, used: ReadonlySet<string>): string {
  let suffix = 1;
  while (used.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

function walkBlocks(block: Block, visit: (block: Block) => void): void {
  visit(block);
  if (block.type === "blockquote") {
    for (const child of block.blocks) walkBlocks(child, visit);
  } else if (block.type === "list") {
    for (const item of block.items) for (const child of item) walkBlocks(child, visit);
  }
}

function shiftBlocks(blocks: Block[], delta: number): Block[] {
  if (delta === 0) return blocks;
  return blocks.map((block) => shiftBlock(block, delta));
}

function shiftBlock(block: Block, delta: number): Block {
  const shifted = { ...block, line: block.line + delta } as Block;
  if (shifted.type === "blockquote") {
    return { ...shifted, blocks: shiftBlocks(shifted.blocks, delta) };
  }
  if (shifted.type === "list") {
    return { ...shifted, items: shifted.items.map((item) => shiftBlocks(item, delta)) };
  }
  if (shifted.type === "heading" || shifted.type === "paragraph") {
    return { ...shifted, inline: shiftInline(shifted.inline, delta) };
  }
  if (shifted.type === "table") {
    return {
      ...shifted,
      head: shifted.head.map((cell) => shiftInline(cell, delta)),
      rows: shifted.rows.map((row) => row.map((cell) => shiftInline(cell, delta))),
    };
  }
  return shifted;
}

function shiftInline(nodes: import("./markdown.ts").InlineNode[], delta: number): import("./markdown.ts").InlineNode[] {
  return nodes.map((node) => {
    if (node.type === "link") return { ...node, line: node.line + delta, children: shiftInline(node.children, delta) };
    if (node.type === "image") return { ...node, line: node.line + delta };
    if (node.type === "strong" || node.type === "em" || node.type === "del")
      return { ...node, children: shiftInline(node.children, delta) };
    return node;
  });
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function titleFromPath(relPath: string): string {
  const base = relPath.split("/").pop() ?? relPath;
  const stem = base.replace(/\.md$/, "").replace(/^index$/, "Home");
  return stem
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function headingSlugFor(text: string): string {
  return slugify(text);
}

