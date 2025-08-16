import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { buildSite } from "../src/build.ts";
import { runChecks } from "../src/checks.ts";
import { loadContract } from "../src/contract.ts";
import { inspectOpenApi } from "../src/openapi.ts";
import { loadProject } from "../src/project.ts";
import { FIXTURE_CONTRACT, FIXTURE_DOCS } from "./helpers.ts";

const FIXTURE_ROOT = join(FIXTURE_DOCS, "..");

describe("fixture docs", () => {
  test("pass the full check suite with the committed contract", async () => {
    const project = await loadProject({ srcDir: FIXTURE_DOCS, displayRoot: "fixtures/docs" });
    const loaded = await loadContract(FIXTURE_CONTRACT, "fixtures/docs/stele.contract.json");
    expect(loaded.contract).not.toBeNull();

    const report = await runChecks(project, loaded.contract, {
      displayFor: (relPath) => `fixtures/docs/${relPath}`,
      contractDisplayPath: "fixtures/docs/stele.contract.json",
    });

    expect(report.diagnostics).toEqual([]);
    expect(report.pages).toBe(8);
    expect(report.links).toBe(33);
    expect(report.contractChecks).toBe(33);
    expect(report.orphans).toBe(0);
  });

  test("the broken fixture reports the expected structural failures", async () => {
    const project = await loadProject({ srcDir: join(FIXTURE_ROOT, "broken"), displayRoot: "fixtures/broken" });
    const report = await runChecks(project, null, { displayFor: (relPath) => `fixtures/broken/${relPath}` });
    expect(report.diagnostics).toHaveLength(6);
    expect(report.diagnostics.map((diagnostic) => diagnostic.code).sort()).toEqual([
      "broken-link",
      "code-language-missing",
      "duplicate-heading",
      "frontmatter-invalid",
      "missing-anchor",
      "orphan-page",
    ]);
  });

  test("build every page and copy the JSONL sample", async () => {
    const project = await loadProject({ srcDir: FIXTURE_DOCS, displayRoot: "fixtures/docs" });
    const out = join(FIXTURE_ROOT, "..", ".stele", "fixture-test-dist");
    const result = await buildSite(project, { outDir: out });
    expect(result.pages).toBe(8);
    expect(result.files).toContain("api/authentication.html");
    expect(result.files).toContain("assets/sample-events.jsonl");
    const index = JSON.parse(await readFile(join(out, "_stele", "search-index.json"), "utf8")) as {
      pages: unknown[];
    };
    expect(index.pages).toHaveLength(8);
  });

  test("the fixture OpenAPI document declares the three documented routes", async () => {
    const raw = JSON.parse(await readFile(join(FIXTURE_ROOT, "openapi.json"), "utf8")) as unknown;
    const inspection = inspectOpenApi(raw, "fixtures/openapi.json");
    expect(inspection.diagnostics).toEqual([]);
    expect(inspection.routes).toEqual([
      { method: "post", path: "/v1/usage" },
      { method: "get", path: "/v1/quotas/{project}" },
      { method: "get", path: "/v1/events/{event_id}" },
    ]);
  });
});
