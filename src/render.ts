import { posix } from "node:path";
import { resolveHref, type ResolveContext } from "./graph.ts";
import type { Block, InlineNode } from "./markdown.ts";
import { escapeHtml, rootPrefix } from "./paths.ts";
import type { Page, Project } from "./project.ts";
import { highlight, tokenClass } from "./highlight.ts";

export interface NavSection {
  title: string;
  pages: Page[];
}

export interface SiteContext {
  project: Project;
  siteTitle: string;
  sections: NavSection[];
  pagesByPath: Map<string, Page>;
  linkContext: ResolveContext;
}

export function createSiteContext(project: Project, siteTitle: string): SiteContext {
  return {
    project,
    siteTitle,
    sections: buildNavSections(project.pages),
    pagesByPath: new Map(project.pages.map((page) => [page.relPath, page])),
    linkContext: { pages: project.pagePaths, assets: project.assetPaths },
  };
}

export function buildNavSections(pages: readonly Page[]): NavSection[] {
  const groups = new Map<string, Page[]>();
  for (const page of pages) {
    if (page.relPath === "index.md") continue;
    const slash = page.relPath.indexOf("/");
    const group = slash === -1 ? "" : page.relPath.slice(0, slash);
    const list = groups.get(group) ?? [];
    list.push(page);
    groups.set(group, list);
  }

  const sections: NavSection[] = [];
  for (const [group, groupPages] of groups) {
    const title = group === "" ? "Overview" : humanizeSection(group);
    sections.push({ title, pages: groupPages });
  }
  sections.sort((a, b) => {
    const minA = Math.min(...a.pages.map((page) => page.order));
    const minB = Math.min(...b.pages.map((page) => page.order));
    if (minA !== minB) return minA - minB;
    return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
  });
  return sections;
}

function humanizeSection(value: string): string {
  const known: Record<string, string> = { api: "API", cli: "CLI", sdk: "SDK", faq: "FAQ" };
  if (known[value]) return known[value];
  return value
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function renderPage(context: SiteContext, page: Page): string {
  const prefix = rootPrefix(page.outputPath);
  const nav = renderNav(context, page);
  const toc = renderToc(page);
  const content = renderBlocks(skipRedundantTitle(page), { context, page });
  const description = page.description === "" ? page.title : page.description;
  const searchInputId = "stele-search";
  const documentTitle = page.title === context.siteTitle ? page.title : `${page.title} · ${context.siteTitle}`;

  return `<!doctype html>
<html lang="${escapeHtml(page.lang)}" dir="${page.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(documentTitle)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="stylesheet" href="${prefix}_stele/style.css">
<script src="${prefix}_stele/search.js" defer></script>
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <a class="brand" href="${prefix}index.html">${escapeHtml(context.siteTitle)}</a>
  <div class="search" role="search">
    <label class="visually-hidden" for="${searchInputId}">Search docs</label>
    <input id="${searchInputId}" type="search" placeholder="Search docs" autocomplete="off" spellcheck="false">
    <div class="search-results" data-search-results hidden></div>
  </div>
</header>
<div class="layout">
  <aside class="sidebar" aria-label="Documentation navigation">
${nav}
  </aside>
  <main id="main" class="content">
    <article>
      <header class="page-header">
        <h1>${escapeHtml(page.title)}</h1>
${page.description === "" ? "" : `        <p class="lead">${escapeHtml(page.description)}</p>\n`}      </header>
${content}
    </article>
    <footer class="page-footer">
      <p>Built with Stele${page.updated ? ` · updated ${escapeHtml(page.updated)}` : ""}</p>
      <p><a href="${prefix}_stele/search-index.json">Search index</a></p>
    </footer>
  </main>
${toc === "" ? "" : `  <nav class="toc" aria-label="On this page">\n    <p class="toc-title">On this page</p>\n${toc}\n  </nav>\n`}  </div>
</body>
</html>
`;
}

function renderNav(context: SiteContext, current: Page): string {
  const prefix = rootPrefix(current.outputPath);
  const parts: string[] = [];
  parts.push('    <nav class="nav">');
  const homeClass = current.relPath === "index.md" ? ' class="nav-link active"' : ' class="nav-link"';
  parts.push(`      <a${homeClass} href="${prefix}index.html">Home</a>`);
  for (const section of context.sections) {
    parts.push('      <div class="nav-section">');
    parts.push(`        <p class="nav-section-title">${escapeHtml(section.title)}</p>`);
    parts.push('        <ul>');
    for (const page of section.pages) {
      const active = page.relPath === current.relPath;
      const href = relativeOutputLink(current.outputPath, page.outputPath);
      parts.push(
        `          <li><a class="nav-link${active ? " active" : ""}" href="${escapeHtml(href)}"${active ? ' aria-current="page"' : ""}>${escapeHtml(page.title)}</a></li>`,
      );
    }
    parts.push('        </ul>');
    parts.push('      </div>');
  }
  parts.push('    </nav>');
  return parts.join("\n");
}

function skipRedundantTitle(page: Page): Block[] {
  const first = page.blocks[0];
  if (
    first &&
    first.type === "heading" &&
    first.depth === 1 &&
    first.text.trim().toLowerCase() === page.title.trim().toLowerCase()
  ) {
    return page.blocks.slice(1);
  }
  return page.blocks;
}

export function renderToc(page: Page): string {
  const headings = page.headings.filter((heading) => heading.depth >= 2 && heading.depth <= 3);
  if (headings.length < 2) return "";
  const minDepth = Math.min(...headings.map((heading) => heading.depth));
  const lines: string[] = ['    <ul class="toc-list">'];
  let open = false;
  for (const heading of headings) {
    if (heading.depth > minDepth) {
      if (!open) {
        lines.push('      <ul>');
        open = true;
      }
      lines.push(`        <li><a href="#${escapeHtml(heading.id)}">${escapeHtml(heading.text)}</a></li>`);
    } else {
      if (open) {
        lines.push('      </ul>');
        open = false;
      }
      lines.push(`      <li><a href="#${escapeHtml(heading.id)}">${escapeHtml(heading.text)}</a></li>`);
    }
  }
  if (open) lines.push('      </ul>');
  lines.push('    </ul>');
  return lines.join("\n");
}

interface RenderState {
  context: SiteContext;
  page: Page;
}

export function renderBlocks(blocks: readonly Block[], state: RenderState): string {
  return blocks.map((block) => renderBlock(block, state)).join("\n");
}

function renderBlock(block: Block, state: RenderState): string {
  switch (block.type) {
    case "heading": {
      const content = renderInline(block.inline, state);
      const anchor = `<a class="anchor" href="#${escapeHtml(block.slug)}" aria-hidden="true" tabindex="-1">#</a>`;
      return `<h${block.depth} id="${escapeHtml(block.slug)}">${content}${anchor}</h${block.depth}>`;
    }
    case "paragraph":
      return `<p>${renderInline(block.inline, state)}</p>`;
    case "hr":
      return "<hr>";
    case "code":
      return renderCodeBlock(block, state);
    case "blockquote": {
      const inner = renderBlocks(block.blocks, state);
      return `<blockquote>\n${inner}\n</blockquote>`;
    }
    case "list": {
      const tag = block.ordered ? "ol" : "ul";
      const start = block.ordered && block.start !== 1 ? ` start="${block.start}"` : "";
      const items = block.items
        .map((item) => {
          if (item.length === 1 && item[0]?.type === "paragraph") {
            return `<li>${renderInline(item[0].inline, state)}</li>`;
          }
          return `<li>\n${renderBlocks(item, state)}\n</li>`;
        })
        .join("\n");
      return `<${tag}${start}>\n${items}\n</${tag}>`;
    }
    case "table": {
      const head = block.head.map((cell) => `<th>${renderInline(cell, state)}</th>`).join("");
      const rows = block.rows
        .map((row) => {
          const cells = row.map((cell, index) => {
            const align = block.align[index];
            const attribute = align ? ` class="align-${align}"` : "";
            return `<td${attribute}>${renderInline(cell, state)}</td>`;
          });
          return `<tr>${cells.join("")}</tr>`;
        })
        .join("\n");
      return `<div class="table-wrap">\n<table>\n<thead><tr>${head}</tr></thead>\n<tbody>\n${rows}\n</tbody>\n</table>\n</div>`;
    }
  }
}

function renderCodeBlock(block: Extract<Block, { type: "code" }>, state: RenderState): string {
  const tokens = highlight(block.code, block.lang);
  const body = tokens
    .map((token) => {
      const cls = tokenClass(token.kind);
      const text = escapeHtml(token.text);
      return cls ? `<span class="${cls}">${text}</span>` : text;
    })
    .join("");
  const language = block.lang === "" ? "text" : block.lang;
  const title = typeof block.meta["title"] === "string" ? block.meta["title"] : undefined;
  const code = `<pre class="code"><code class="language-${escapeHtml(language)}">${body}</code></pre>`;
  const wrapped = title
    ? `<figure class="code-block"><figcaption>${escapeHtml(title)}</figcaption>${code}</figure>`
    : code;
  void state;
  return wrapped;
}

export function renderInline(nodes: readonly InlineNode[], state: RenderState): string {
  return nodes.map((node) => renderInlineNode(node, state)).join("");
}

function renderInlineNode(node: InlineNode, state: RenderState): string {
  switch (node.type) {
    case "text":
      return escapeHtml(node.value);
    case "code":
      return `<code>${escapeHtml(node.value)}</code>`;
    case "br":
      return "<br>";
    case "strong":
      return `<strong>${renderInline(node.children, state)}</strong>`;
    case "em":
      return `<em>${renderInline(node.children, state)}</em>`;
    case "del":
      return `<del>${renderInline(node.children, state)}</del>`;
    case "image": {
      const title = node.title ? ` title="${escapeHtml(node.title)}"` : "";
      return `<img src="${escapeHtml(node.src)}" alt="${escapeHtml(node.alt)}"${title} loading="lazy">`;
    }
    case "link": {
      const href = renderHref(node.href, state);
      const title = node.title ? ` title="${escapeHtml(node.title)}"` : "";
      return `<a href="${escapeHtml(href)}"${title}>${renderInline(node.children, state)}</a>`;
    }
  }
}

export function renderHref(href: string, state: RenderState): string {
  const target = resolveHref(href, state.page.relPath, state.context.linkContext);
  if (target.kind === "page") {
    const page = state.context.pagesByPath.get(target.relPath);
    if (!page) return href;
    return relativeOutputLink(state.page.outputPath, page.outputPath, target.anchor);
  }
  return href;
}

export function relativeOutputLink(fromOutput: string, toOutput: string, anchor?: string): string {
  const fromDirectory = `/${posix.dirname(fromOutput)}`;
  let relative = posix.relative(fromDirectory, `/${toOutput}`);
  if (relative === "") relative = posix.basename(toOutput);
  return `${relative}${anchor ? `#${anchor}` : ""}`;
}
