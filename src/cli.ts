#!/usr/bin/env bun
import { stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildSite, formatBytes } from "./build.ts";
import { runChecks, type CheckReport } from "./checks.ts";
import { loadContract } from "./contract.ts";
import { formatDiagnostic, formatSummary, type Diagnostic } from "./diag.ts";
import { loadProject, SteleError } from "./project.ts";
import { startServer } from "./serve.ts";

const VERSION = "0.1.0";

type FlagKind = "string" | "boolean";

const FLAGS: Record<string, FlagKind> = {
  src: "string",
  out: "string",
  contract: "string",
  title: "string",
  port: "string",
  host: "string",
  external: "boolean",
  strict: "boolean",
  json: "boolean",
  quiet: "boolean",
  "no-check": "boolean",
  "no-contract": "boolean",
  "exclude-drafts": "boolean",
  help: "boolean",
  version: "boolean",
};

/** Flags that are meaningful for each working command. */
const FLAG_COMMANDS: Record<string, readonly string[]> = {
  src: ["check", "build", "serve"],
  out: ["build", "serve"],
  contract: ["check", "build", "serve"],
  title: ["build", "serve"],
  port: ["serve"],
  host: ["serve"],
  external: ["check", "build", "serve"],
  strict: ["check", "build", "serve"],
  json: ["check", "build"],
  quiet: ["check", "build"],
  "no-check": ["build", "serve"],
  "no-contract": ["check", "build", "serve"],
  "exclude-drafts": ["check", "build", "serve"],
};

interface ParsedArgs {
  command: string;
  flags: Map<string, string | true>;
  positionals: string[];
}

class UsageError extends Error {}

function parseArgs(argv: string[]): ParsedArgs {
  const flags = new Map<string, string | true>();
  const positionals: string[] = [];
  const args = [...argv];

  while (args.length > 0) {
    const arg = args.shift() ?? "";
    if (arg === "--") {
      positionals.push(...args);
      break;
    }
    if (arg === "-h") {
      flags.set("help", true);
      continue;
    }
    if (arg === "-v") {
      flags.set("version", true);
      continue;
    }
    if (arg.startsWith("--")) {
      const body = arg.slice(2);
      const equals = body.indexOf("=");
      const name = equals === -1 ? body : body.slice(0, equals);
      const inlineValue = equals === -1 ? undefined : body.slice(equals + 1);
      const kind = FLAGS[name];
      if (kind === undefined) throw new UsageError(`unknown flag --${name}`);
      if (kind === "boolean") {
        if (inlineValue !== undefined) throw new UsageError(`flag --${name} does not take a value`);
        flags.set(name, true);
        continue;
      }
      if (inlineValue !== undefined) {
        if (inlineValue === "") throw new UsageError(`flag --${name} requires a value`);
        flags.set(name, inlineValue);
        continue;
      }
      const next = args[0];
      if (next === undefined || next.startsWith("--")) throw new UsageError(`flag --${name} requires a value`);
      flags.set(name, args.shift() ?? "");
      continue;
    }
    positionals.push(arg);
  }

  const command = positionals.shift() ?? "help";
  return { command, flags, positionals };
}

const USAGE = `Stele ${VERSION}: docs-as-code build with link and contract checks

Usage:
  stele build [options]     Parse docs, run checks, write a static site
  stele check [options]     Run all checks without writing output
  stele serve [options]     Build and preview the site locally
  stele help                Show this help
  stele version             Print the version

Options:
  --src <dir>            Docs directory (default: docs)
  --out <dir>            Output directory (build: dist, serve: .stele/preview)
  --contract <file>      Contract file (default: stele.contract.json if present)
  --title <text>         Site title (default: title of index.md)
  --no-contract          Skip contract and OpenAPI checks
  --no-check             Build without running link or contract checks
  --exclude-drafts       Leave pages with draft: true out of the build
  --external             Check external http(s) links over the network
  --strict               Treat warnings as failures
  --json                 Machine-readable diagnostics on stdout
  --quiet                Print only failures
  --port <number>        Preview port, 0 picks a free port (default: 4173)
  --host <address>       Preview bind address (default: 127.0.0.1)
  --help, -h             Show this help
  --version, -v          Print the version

Exit codes:
  0  all checks passed
  1  one or more errors (or warnings with --strict)
  2  usage or configuration error

Checks:
  broken links, missing anchors, duplicate heading ids, orphan pages,
  frontmatter schema, code language/metadata, contract requirements,
  OpenAPI route coverage, optional external links.`;

async function main(argv: string[]): Promise<number> {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`stele: ${error.message}\n\n${USAGE}\n`);
      return 2;
    }
    throw error;
  }

  const { command, flags, positionals } = parsed;

  if (flags.has("version") || command === "version") {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }
  if (flags.has("help") || command === "help") {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  if (positionals.length > 0) {
    throw new UsageError(`unexpected argument "${positionals[0]}" for command "${command}"`);
  }
  if (!["build", "check", "serve"].includes(command)) {
    throw new UsageError(`unknown command "${command}"`);
  }
  for (const name of flags.keys()) {
    const allowed = FLAG_COMMANDS[name];
    if (allowed && !allowed.includes(command)) {
      throw new UsageError(`--${name} is not valid with ${command}`);
    }
  }
  if (command === "check" && flags.has("no-check")) {
    throw new UsageError("--no-check is not valid with check");
  }

  const src = stringFlag(flags, "src") ?? "docs";
  const srcDir = resolve(src);
  const displayFor = (relPath: string): string => join(src, relPath);
  const quiet = flags.has("quiet");
  const strict = flags.has("strict");
  const json = flags.has("json");
  const checksEnabled = !flags.has("no-check");

  const project = await loadProject({ srcDir, displayRoot: src, excludeDrafts: flags.has("exclude-drafts") });

  let report: CheckReport = {
    diagnostics: [],
    pages: project.pages.length,
    links: project.pages.reduce((sum, page) => sum + page.links.length, 0),
    contractChecks: 0,
    externalLinks: 0,
    openapiRoutes: 0,
    orphans: 0,
  };
  let hasContract = false;

  if (checksEnabled) {
    let contract = null;
    let contractDisplay: string | undefined;
    if (!flags.has("no-contract")) {
      const explicit = stringFlag(flags, "contract");
      const contractPath = resolve(explicit ?? "stele.contract.json");
      const exists = await fileExists(contractPath);
      if (!exists && explicit !== undefined) {
        throw new SteleError(`contract file not found: ${explicit}`);
      }
      if (exists) {
        const loaded = await loadContract(contractPath, explicit ?? "stele.contract.json");
        contractDisplay = explicit ?? "stele.contract.json";
        if (loaded.contract === null) {
          if (json) {
            process.stdout.write(`${JSON.stringify({ ok: false, diagnostics: loaded.diagnostics }, null, 2)}\n`);
          } else {
            printDiagnostics(loaded.diagnostics, false, false);
            process.stdout.write("stele check: failed: contract could not be loaded\n");
          }
          return 2;
        }
        contract = loaded.contract;
        hasContract = true;
        project.diagnostics.push(...loaded.diagnostics);
      }
    }

    report = await runChecks(project, contract, {
      displayFor,
      ...(contractDisplay ? { contractDisplayPath: contractDisplay } : {}),
      external: flags.has("external"),
    });
  }

  const warningsAsErrors = strict && report.diagnostics.some((item) => item.severity === "warning");
  const failed = report.diagnostics.some((item) => item.severity === "error") || warningsAsErrors;
  const summary = formatSummary({
    pages: report.pages,
    links: report.links,
    ...(hasContract ? { contracts: report.contractChecks } : {}),
    diagnostics: report.diagnostics,
  });

  const wantsJson = json;

  if (command === "check") {
    if (wantsJson) {
      process.stdout.write(
        `${JSON.stringify(
          {
            ok: !failed,
            summary: {
              pages: report.pages,
              links: report.links,
              contractChecks: report.contractChecks,
              orphans: report.orphans,
              externalLinks: report.externalLinks,
              errors: countSeverity(report.diagnostics, "error"),
              warnings: countSeverity(report.diagnostics, "warning"),
            },
            diagnostics: report.diagnostics,
          },
          null,
          2,
        )}\n`,
      );
    } else {
      printDiagnostics(report.diagnostics, quiet, false);
      if (!quiet) process.stdout.write(`stele check: ${failed ? "failed" : "ok"} - ${summary}\n`);
    }
    return failed ? 1 : 0;
  }

  if (!wantsJson && checksEnabled) printDiagnostics(report.diagnostics, quiet, false);
  if (failed) {
    if (wantsJson) {
      process.stdout.write(`${JSON.stringify({ ok: false, diagnostics: report.diagnostics }, null, 2)}\n`);
    } else if (!quiet) {
      process.stdout.write(`stele ${command}: failed - ${summary}\n`);
    }
    return 1;
  }

  const outDefault = command === "serve" ? ".stele/preview" : "dist";
  const out = stringFlag(flags, "out") ?? outDefault;
  const title = stringFlag(flags, "title");

  const result = await buildSite(project, {
    outDir: out,
    ...(title ? { siteTitle: title } : {}),
  });

  if (command === "build") {
    if (wantsJson) {
      process.stdout.write(
        `${JSON.stringify(
          {
            ok: true,
            pages: result.pages,
            files: result.files.length,
            bytes: result.bytes,
            outDir: result.outDir,
          },
          null,
          2,
        )}\n`,
      );
    } else {
      if (!quiet) {
        process.stdout.write(`stele build: ${summary}\n`);
        process.stdout.write(`stele build: wrote ${result.files.length} files (${formatBytes(result.bytes)}) to ${out}\n`);
      }
    }
    return 0;
  }

  const port = numberFlag(flags, "port") ?? 4173;
  const host = stringFlag(flags, "host") ?? "127.0.0.1";
  const server = startServer({ outDir: out, port, host });
  const address = `http://${server.hostname}:${server.port}/`;
  process.stdout.write(`stele serve: ${address} (${result.pages} pages, ${result.files.length} files from ${out})\n`);
  process.stdout.write("stele serve: press Ctrl+C to stop\n");

  await new Promise<void>((resolvePromise) => {
    const stop = (): void => {
      server.stop(true);
      resolvePromise();
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  return 0;
}

function countSeverity(diagnostics: readonly Diagnostic[], severity: "error" | "warning"): number {
  return diagnostics.filter((item) => item.severity === severity).length;
}

function printDiagnostics(diagnostics: readonly Diagnostic[], quiet: boolean, json: boolean): void {
  if (json) return;
  for (const diagnostic of diagnostics) {
    if (quiet && diagnostic.severity !== "error") continue;
    process.stdout.write(`${formatDiagnostic(diagnostic)}\n`);
  }
}

function stringFlag(flags: Map<string, string | true>, name: string): string | undefined {
  const value = flags.get(name);
  return typeof value === "string" ? value : undefined;
}

function numberFlag(flags: Map<string, string | true>, name: string): number | undefined {
  const value = stringFlag(flags, name);
  if (value === undefined) return undefined;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) throw new UsageError(`--${name} must be an integer 0-65535`);
  return parsed;
}

async function fileExists(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    if (error instanceof UsageError) {
      process.stderr.write(`stele: ${error.message}\n\n${USAGE}\n`);
      process.exitCode = 2;
      return;
    }
    if (error instanceof SteleError) {
      process.stderr.write(`stele: ${error.message}\n`);
      process.exitCode = 2;
      return;
    }
    process.stderr.write(
      `stele: unexpected failure: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
    );
    process.exitCode = 2;
  });
