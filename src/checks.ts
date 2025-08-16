import { join, resolve } from "node:path";
import type { Contract } from "./contract.ts";
import { DiagnosticBag, type Diagnostic } from "./diag.ts";
import { resolveHref, type LinkTarget } from "./graph.ts";
import { normalizeLanguage, KNOWN_LANGUAGES } from "./highlight.ts";
import { loadOpenApi, parseDocumentedRoute } from "./openapi.ts";
import type { Page, Project } from "./project.ts";
import { compareStrings } from "./paths.ts";
import { safeDecode } from "./graph.ts";

export interface CheckOptions {
  displayFor?: (relPath: string) => string;
  /** Display path of the contract file, used for contract diagnostics. */
  contractDisplayPath?: string;
  external?: boolean;
  externalConcurrency?: number;
  externalTimeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Statuses that mean "a human must look", not "the link is dead". */
  externalWarnStatuses?: readonly number[];
}

export interface CheckReport {
  diagnostics: Diagnostic[];
  pages: number;
  links: number;
  contractChecks: number;
  externalLinks: number;
  openapiRoutes: number;
  orphans: number;
}

const COMMAND_LANGUAGES = new Set(["shell", "console"]);

export async function runChecks(project: Project, contract: Contract | null, options: CheckOptions = {}): Promise<CheckReport> {
  const displayFor = options.displayFor ?? ((relPath: string) => join(project.root, relPath));
  const bag = new DiagnosticBag();
  bag.addAll(project.diagnostics);

  const pagesByPath = new Map(project.pages.map((page) => [page.relPath, page]));
  const context = { pages: project.pagePaths, assets: project.assetPaths };

  for (const page of project.pages) {
    checkFilenamePolicy(page, displayFor(page.relPath), bag);
    checkCodeLanguages(page, displayFor(page.relPath), bag);
  }

  const linkTargets = collectResolvedLinks(project, context, displayFor, bag);
  const orphans = checkOrphans(project, linkTargets, displayFor, bag);

  let contractChecks = 0;
  if (contract) {
    contractChecks += checkContract(project, pagesByPath, contract, options.contractDisplayPath ?? contract.path, displayFor, bag);
    contractChecks += await checkOpenApi(project, contract, displayFor, bag);
  }

  let externalLinks = 0;
  if (options.external === true) {
    const external = collectExternalLinks(linkTargets, displayFor);
    externalLinks = external.size;
    await checkExternalLinks(external, options, bag);
  }

  const diagnostics = bag.sorted();
  return {
    diagnostics,
    pages: project.pages.length,
    links: project.pages.reduce((sum, page) => sum + page.links.length, 0),
    contractChecks,
    externalLinks,
    openapiRoutes: 0,
    orphans,
  };
}

interface ResolvedLink {
  page: Page;
  target: LinkTarget;
  line: number;
}

function collectResolvedLinks(
  project: Project,
  context: { pages: ReadonlySet<string>; assets: ReadonlySet<string> },
  displayFor: (relPath: string) => string,
  bag: DiagnosticBag,
): ResolvedLink[] {
  const resolved: ResolvedLink[] = [];
  const pagesByPath = new Map(project.pages.map((page) => [page.relPath, page]));

  for (const page of project.pages) {
    const display = displayFor(page.relPath);
    for (const link of page.links) {
      const target = resolveHref(link.href, page.relPath, context);
      resolved.push({ page, target, line: link.line });

      if (target.kind === "unresolved") {
        bag.error(
          "broken-link",
          display,
          link.line,
          `cannot resolve "${link.href}": ${target.reason}`,
          "relative links resolve against the page directory; root-relative links start with / and are measured from the docs root",
        );
        continue;
      }

      if (target.kind === "page" && target.anchor !== undefined) {
        const targetPage = pagesByPath.get(target.relPath);
        if (!targetPage) continue;
        const anchor = safeDecode(target.anchor);
        if (!targetPage.anchorIds.has(anchor)) {
          const available = targetPage.headings.slice(0, 6).map((heading) => heading.id);
          bag.error(
            "missing-anchor",
            display,
            link.line,
            `page ${target.relPath} has no anchor "#${anchor}"`,
            available.length > 0 ? `known ids: ${available.join(", ")}` : "the target page has no headings",
          );
        }
      }

      if (target.kind === "anchor") {
        const anchor = safeDecode(target.anchor);
        if (!page.anchorIds.has(anchor)) {
          bag.error(
            "missing-anchor",
            display,
            link.line,
            `this page has no anchor "#${anchor}"`,
            page.headings.length > 0 ? `known ids: ${page.headings.slice(0, 6).map((heading) => heading.id).join(", ")}` : undefined,
          );
        }
      }
    }
  }

  return resolved;
}

function checkFilenamePolicy(page: Page, display: string, bag: DiagnosticBag): void {
  const base = page.relPath.split("/").pop() ?? page.relPath;
  if (!/^[a-z0-9][a-z0-9._-]*\.md$/.test(base)) {
    bag.error(
      "filename-policy",
      display,
      undefined,
      `"${base}" is not a lowercase kebab-case .md filename`,
      "use lowercase letters, digits, dots, underscores and hyphens",
    );
  }
}

function checkCodeLanguages(page: Page, display: string, bag: DiagnosticBag): void {
  for (const block of page.codeBlocks) {
    if (block.lang === "") continue; // reported while loading
    if (normalizeLanguage(block.lang) === null) {
      bag.error(
        "code-language-unknown",
        display,
        block.line,
        `unknown code language "${block.lang}"`,
        `known languages: ${[...KNOWN_LANGUAGES].sort(compareStrings).join(", ")}`,
      );
    }
  }
}

function checkOrphans(
  project: Project,
  links: readonly ResolvedLink[],
  displayFor: (relPath: string) => string,
  bag: DiagnosticBag,
): number {
  if (!project.pagePaths.has("index.md")) {
    bag.error(
      "missing-index",
      displayFor("index.md"),
      1,
      "docs root has no index.md, so no page can be reached from the root",
      "add index.md as the site landing page",
    );
    return 0;
  }

  const adjacency = new Map<string, Set<string>>();
  for (const link of links) {
    if (link.target.kind !== "page") continue;
    let targets = adjacency.get(link.page.relPath);
    if (!targets) {
      targets = new Set();
      adjacency.set(link.page.relPath, targets);
    }
    targets.add(link.target.relPath);
  }

  const reached = new Set<string>(["index.md"]);
  const queue = ["index.md"];
  while (queue.length > 0) {
    const current = queue.shift() ?? "";
    for (const next of adjacency.get(current) ?? []) {
      if (reached.has(next)) continue;
      reached.add(next);
      queue.push(next);
    }
  }

  let orphans = 0;
  for (const page of project.pages) {
    if (reached.has(page.relPath)) continue;
    orphans += 1;
    bag.error(
      "orphan-page",
      displayFor(page.relPath),
      1,
      `page is not reachable from index.md`,
      "link it from the landing page or another reachable page",
    );
  }
  return orphans;
}

function checkContract(
  project: Project,
  pagesByPath: Map<string, Page>,
  contract: Contract,
  contractDisplay: string,
  displayFor: (relPath: string) => string,
  bag: DiagnosticBag,
): number {
  let checks = 0;
  const reportedMissingPages = new Set<string>();

  const reportMissingPage = (path: string, reason: string): void => {
    if (reportedMissingPages.has(path)) return;
    reportedMissingPages.add(path);
    bag.error(
      "contract-page-missing",
      contractDisplay,
      undefined,
      `required page "${path}" is missing (${reason})`,
      "add the page or remove the requirement from stele.contract.json",
    );
  };

  for (const requirement of contract.requiredPages) {
    checks += 1;
    if (!project.pagePaths.has(requirement.path)) reportMissingPage(requirement.path, "requiredPages");
  }

  for (const requirement of contract.requiredHeadings) {
    checks += 1;
    const page = pagesByPath.get(requirement.page);
    if (!page) {
      reportMissingPage(requirement.page, "requiredHeadings");
      continue;
    }
    const wanted = normalizeText(requirement.heading);
    const match = page.headings.find(
      (heading) => normalizeText(heading.text) === wanted && (requirement.depth === undefined || heading.depth === requirement.depth),
    );
    if (!match) {
      bag.error(
        "contract-heading-missing",
        contractDisplay,
        undefined,
        `page "${requirement.page}" must contain heading "${requirement.heading}"`,
        `headings on the page: ${page.headings.map((heading) => `h${heading.depth} ${heading.text}`).join(" | ") || "none"}`,
      );
    }
  }

  for (const requirement of contract.requiredCommands) {
    checks += 1;
    const pages = requirement.page
      ? [pagesByPath.get(requirement.page)].filter((page): page is Page => page !== undefined)
      : project.pages;
    if (requirement.page && pages.length === 0) {
      reportMissingPage(requirement.page, "requiredCommands");
      continue;
    }
    const commands = pages.flatMap((page) =>
      page.codeBlocks
        .filter((block) => COMMAND_LANGUAGES.has(normalizeLanguage(block.lang) ?? ""))
        .map((block) => normalizeCommandBlock(block.code)),
    );
    if (!commands.some((text) => text.includes(requirement.command))) {
      bag.error(
        "contract-command-missing",
        contractDisplay,
        undefined,
        `required command "${requirement.command}" does not appear in any shell code block${requirement.page ? ` on ${requirement.page}` : ""}`,
        "add the command to a bash or console block; leading $ prompts are ignored when matching",
      );
    }
  }

  for (const requirement of contract.codeBlocks) {
    checks += 1;
    const page = pagesByPath.get(requirement.page);
    if (!page) {
      reportMissingPage(requirement.page, "codeBlocks");
      continue;
    }
    const wantedLanguage = normalizeLanguage(requirement.language);
    const matching = page.codeBlocks.filter((block) => {
      if (normalizeLanguage(block.lang) !== wantedLanguage) return false;
      if (requirement.title !== undefined && block.meta["title"] !== requirement.title) return false;
      return true;
    });
    if (matching.length < requirement.minCount) {
      bag.error(
        "contract-code-block-missing",
        displayFor(page.relPath),
        undefined,
        `expected at least ${requirement.minCount} ${requirement.language} code block(s)${requirement.title ? ` titled "${requirement.title}"` : ""} on ${requirement.page}, found ${matching.length}`,
      );
      continue;
    }
    for (const snippet of requirement.contains) {
      checks += 1;
      const found = matching.some((block) => block.code.includes(snippet));
      if (!found) {
        bag.error(
          "contract-code-block-content",
          displayFor(page.relPath),
          undefined,
          `${requirement.language} block on ${requirement.page} must contain: ${truncate(snippet, 80)}`,
        );
      }
    }
  }

  return checks;
}

async function checkOpenApi(
  project: Project,
  contract: Contract,
  displayFor: (relPath: string) => string,
  bag: DiagnosticBag,
): Promise<number> {
  const openapi = contract.openapi;
  if (!openapi) return 0;

  const specPath = resolve(contract.dir, openapi.file);
  const specDisplay = relativeDisplay(specPath);
  const loaded = await loadOpenApi(specPath, specDisplay);
  if (!loaded.spec) return 0;
  bag.addAll(loaded.spec.diagnostics);

  let checks = 0;
  const documented: { method: string; path: string; file: string; line: number }[] = [];
  for (const page of project.pages) {
    for (const block of page.codeBlocks) {
      if (block.lang !== "http") continue;
      const route = parseDocumentedRoute(block.code);
      if (!route) {
        bag.error(
          "http-block-invalid",
          displayFor(page.relPath),
          block.line,
          'http code block must start with "METHOD /path", e.g. "GET /v1/things"',
        );
        continue;
      }
      documented.push({ ...route, file: displayFor(page.relPath), line: block.line });
    }
  }

  const specRoutes = new Map(loaded.spec.routes.map((route) => [`${route.method} ${route.path}`, route]));
  const documentedRoutesMap = new Map<string, { method: string; path: string; file: string; line: number }>();
  for (const route of documented) {
    const key = `${route.method} ${route.path}`;
    if (!documentedRoutesMap.has(key)) documentedRoutesMap.set(key, route);
  }

  if (openapi.requireDocumentedRoutes) {
    for (const [key, route] of [...specRoutes].sort(([a], [b]) => compareStrings(a, b))) {
      checks += 1;
      if (!documentedRoutesMap.has(key)) {
        bag.error(
          "openapi-route-undocumented",
          specDisplay,
          undefined,
          `${route.method.toUpperCase()} ${route.path} is declared in the OpenAPI document but not documented in any http code block`,
          "add a fenced ```http block whose first line is METHOD /path",
        );
      }
    }
  }

  if (openapi.requireRoutesInSpec) {
    for (const [key, route] of [...documentedRoutesMap].sort(([a], [b]) => compareStrings(a, b))) {
      checks += 1;
      if (!specRoutes.has(key)) {
        bag.error(
          "openapi-route-unknown",
          route.file,
          route.line,
          `${route.method.toUpperCase()} ${route.path} is documented but absent from the OpenAPI document`,
        );
      }
    }
  }

  return checks;
}

interface ExternalLink {
  url: string;
  file: string;
  line: number;
}

function collectExternalLinks(
  links: readonly ResolvedLink[],
  displayFor: (relPath: string) => string,
): Map<string, ExternalLink> {
  const external = new Map<string, ExternalLink>();
  for (const link of links) {
    if (link.target.kind !== "external") continue;
    if (!external.has(link.target.url)) {
      external.set(link.target.url, {
        url: link.target.url,
        file: displayFor(link.page.relPath),
        line: link.line,
      });
    }
  }
  return external;
}

async function checkExternalLinks(
  links: Map<string, ExternalLink>,
  options: CheckOptions,
  bag: DiagnosticBag,
): Promise<void> {
  const entries = [...links.values()].sort((a, b) => compareStrings(a.url, b.url));
  const concurrency = Math.max(1, options.externalConcurrency ?? 6);
  const timeoutMs = options.externalTimeoutMs ?? 8000;
  const warnStatuses = new Set(options.externalWarnStatuses ?? [401, 403, 429]);
  const fetchImpl = options.fetchImpl ?? fetch;

  let cursor = 0;
  const results: { link: ExternalLink; status: number | null; error?: string }[] = [];

  const worker = async (): Promise<void> => {
    while (cursor < entries.length) {
      const index = cursor;
      cursor += 1;
      const link = entries[index];
      if (!link) continue;
      const result = await probe(link.url, fetchImpl, timeoutMs);
      results.push({ link, ...result });
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, () => worker()));

  results.sort((a, b) => compareStrings(a.link.url, b.link.url));
  for (const result of results) {
    if (result.error) {
      bag.error("external-link-failed", result.link.file, result.link.line, `${result.link.url}: ${result.error}`);
      continue;
    }
    if (result.status === null) continue;
    if (result.status >= 200 && result.status < 400) continue;
    if (warnStatuses.has(result.status)) {
      bag.warn(
        "external-link-unverified",
        result.link.file,
        result.link.line,
        `${result.link.url} returned ${result.status}; the link may require authentication or rate limiting`,
      );
      continue;
    }
    bag.error("external-link-failed", result.link.file, result.link.line, `${result.link.url} returned HTTP ${result.status}`);
  }
}

async function probe(url: string, fetchImpl: typeof fetch, timeoutMs: number): Promise<{ status: number | null; error?: string }> {
  const headers = { "user-agent": "Stele/0.1 (+https://github.com/Sifr-Dev/Stele)" };
  const attempt = async (method: "HEAD" | "GET"): Promise<{ status: number | null; error?: string }> => {
    try {
      const response = await fetchImpl(url, {
        method,
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
        headers,
      });
      return { status: response.status };
    } catch (error) {
      return { status: null, error: describeError(error) };
    }
  };

  const head = await attempt("HEAD");
  if (head.error === undefined && head.status !== null && ![405, 501].includes(head.status)) return head;
  return attempt("GET");
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (error.name === "TimeoutError" || error.name === "AbortError") return "request timed out";
  const cause = (error as Error & { cause?: unknown }).cause;
  if (cause instanceof Error && cause.message) return cause.message;
  return error.message || error.name;
}

function normalizeCommandBlock(code: string): string {
  return code
    .split("\n")
    .map((line) => line.replace(/^\s*[$#>]\s?/, ""))
    .join("\n");
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function truncate(value: string, length: number): string {
  return value.length <= length ? value : `${value.slice(0, length - 1)}…`;
}

function relativeDisplay(absolutePath: string): string {
  const cwd = process.cwd();
  return absolutePath.startsWith(`${cwd}/`) ? absolutePath.slice(cwd.length + 1) : absolutePath;
}

