import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runChecks, type CheckOptions, type CheckReport } from "../src/checks.ts";
import { loadContract } from "../src/contract.ts";
import type { Contract } from "../src/contract.ts";
import type { Diagnostic } from "../src/diag.ts";
import { loadProject, type Project } from "../src/project.ts";

export const CLI_PATH = join(import.meta.dir, "..", "src", "cli.ts");

export interface ProjectSpec {
  docs: Record<string, string>;
  contract?: unknown;
  openapi?: unknown;
  extras?: Record<string, string>;
}

export async function makeProject(spec: ProjectSpec): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "stele-test-"));
  for (const [relPath, content] of Object.entries(spec.docs)) {
    const absolute = join(root, "docs", relPath);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content, "utf8");
  }
  if (spec.contract !== undefined) {
    await writeFile(join(root, "stele.contract.json"), JSON.stringify(spec.contract, null, 2), "utf8");
  }
  if (spec.openapi !== undefined) {
    await writeFile(join(root, "openapi.json"), JSON.stringify(spec.openapi, null, 2), "utf8");
  }
  for (const [relPath, content] of Object.entries(spec.extras ?? {})) {
    const absolute = join(root, relPath);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, content, "utf8");
  }
  return root;
}

/** Frontmatter + h1 + body, with a stable description and order. */
export function doc(title: string, body: string, extraFrontmatter = ""): string {
  return `---
title: ${title}
description: ${title} documentation page.
order: 1
${extraFrontmatter}---

# ${title}

${body}
`;
}

export interface Loaded {
  root: string;
  project: Project;
  contract: Contract | null;
  report: CheckReport;
}

export async function checkProject(root: string, options: CheckOptions = {}): Promise<Loaded> {
  const project = await loadProject({ srcDir: join(root, "docs"), displayRoot: "docs" });
  const loadedContract = await loadContract(join(root, "stele.contract.json"), "stele.contract.json");
  const report = await runChecks(project, loadedContract.contract, {
    displayFor: (relPath) => `docs/${relPath}`,
    contractDisplayPath: "stele.contract.json",
    ...options,
  });
  return { root, project, contract: loadedContract.contract, report };
}

export function codes(diagnostics: readonly Diagnostic[]): string[] {
  return diagnostics.map((diagnostic) => diagnostic.code);
}

export function diagnosticWith(diagnostics: readonly Diagnostic[], code: string): Diagnostic | undefined {
  return diagnostics.find((diagnostic) => diagnostic.code === code);
}

export interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

export async function runCli(args: string[], cwd: string): Promise<CliResult> {
  const process_ = Bun.spawn([process.execPath, CLI_PATH, ...args], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, NO_COLOR: "1" },
  });
  const [stdout, stderr] = await Promise.all([new Response(process_.stdout).text(), new Response(process_.stderr).text()]);
  const code = await process_.exited;
  return { code, stdout, stderr };
}

export async function readFirstLine(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (!buffer.includes("\n")) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return buffer.split("\n")[0] ?? "";
}

export const FIXTURE_DOCS = join(import.meta.dir, "..", "fixtures", "docs");
export const FIXTURE_CONTRACT = join(FIXTURE_DOCS, "stele.contract.json");

export function okFetch(): typeof fetch {
  return (async () => new Response("ok", { status: 200 })) as unknown as typeof fetch;
}
