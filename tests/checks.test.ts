import { describe, expect, test } from "bun:test";
import { loadContract } from "../src/contract.ts";
import { join } from "node:path";
import { checkProject, codes, diagnosticWith, doc, makeProject } from "./helpers.ts";

describe("link and anchor checks", () => {
  test("reports a broken internal link with file and line", async () => {
    const root = await makeProject({ docs: { "index.md": doc("Home", "See [missing](guide/nope.md).") } });
    const { report } = await checkProject(root);
    const diagnostic = diagnosticWith(report.diagnostics, "broken-link");
    expect(diagnostic?.file).toBe("docs/index.md");
    expect(diagnostic?.line).toBe(9);
    expect(diagnostic?.message).toContain("guide/nope.md");
  });

  test("accepts links that point at a real page and anchor", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "Read [install](guide/install.md#verify)."),
        "guide/install.md": doc("Install", "## Verify\n\nDone."),
      },
    });
    const { report } = await checkProject(root);
    expect(report.diagnostics).toEqual([]);
    expect(report.links).toBe(1);
  });

  test("reports a missing anchor on another page and on this page", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "Read [a](guide/install.md#nope) or [b](#also-nope)."),
        "guide/install.md": doc("Install", "## Verify\n\nDone."),
      },
    });
    const { report } = await checkProject(root);
    const anchors = report.diagnostics.filter((diagnostic) => diagnostic.code === "missing-anchor");
    expect(anchors).toHaveLength(2);
    expect(anchors[0]?.hint).toContain("verify");
  });

  test("resolves links to copied assets and rejects missing files", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [logo](assets/logo.svg) and [pdf](assets/manual.pdf)."),
        "assets/logo.svg": "<svg xmlns='http://www.w3.org/2000/svg'></svg>",
      },
    });
    const { report } = await checkProject(root);
    const broken = report.diagnostics.filter((diagnostic) => diagnostic.code === "broken-link");
    expect(broken).toHaveLength(1);
    expect(broken[0]?.message).toContain("manual.pdf");
  });

  test("reports a missing index once instead of marking every page orphaned", async () => {
    const root = await makeProject({ docs: { "guide/install.md": doc("Install", "Text.") } });
    const { report } = await checkProject(root);
    expect(codes(report.diagnostics)).toEqual(["missing-index"]);
  });

  test("reports pages that cannot be reached from index.md", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "Nothing links onward."),
        "guide/hidden.md": doc("Hidden", "An island."),
      },
    });
    const { report } = await checkProject(root);
    const diagnostic = diagnosticWith(report.diagnostics, "orphan-page");
    expect(diagnostic?.file).toBe("docs/guide/hidden.md");
    expect(report.orphans).toBe(1);
  });

  test("a link from a reachable page clears the orphan", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [hidden](guide/hidden.md)."),
        "guide/hidden.md": doc("Hidden", "Reachable."),
      },
    });
    const { report } = await checkProject(root);
    expect(report.orphans).toBe(0);
    expect(report.diagnostics).toEqual([]);
  });
});

describe("structure checks", () => {
  test("reports duplicate heading ids", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "## Repeat\n\nOne.\n\n## Repeat\n\nTwo.") },
    });
    const { report } = await checkProject(root);
    const diagnostic = diagnosticWith(report.diagnostics, "duplicate-heading");
    expect(diagnostic?.message).toContain('duplicate id "repeat"');
    expect(diagnostic?.hint).toContain("{#custom-id}");
  });

  test("accepts duplicate headings when the second has an explicit id", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "## Repeat\n\nOne.\n\n## Repeat {#repeat-again}\n\nTwo.") },
    });
    const { report } = await checkProject(root);
    expect(report.diagnostics).toEqual([]);
  });

  test("warns on a heading level jump but does not fail", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "## Section\n\nText.\n\n#### Jump\n\nBack to [top](#home).") },
    });
    const { report } = await checkProject(root);
    const warning = report.diagnostics.find((diagnostic) => diagnostic.code === "heading-level-jump");
    expect(warning?.severity).toBe("warning");
  });

  test("reports file names outside the kebab-case policy", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [bad](Bad_Name.md)."),
        "Bad_Name.md": doc("Bad", "Filename test."),
      },
    });
    const { report } = await checkProject(root);
    expect(codes(report.diagnostics)).toContain("filename-policy");
  });
});

describe("frontmatter and code block checks", () => {
  test("reports schema errors, including unknown fields", async () => {
    const root = await makeProject({
      docs: {
        "index.md": "---\ntitle: Home\ndescription: Home page.\norder: 1\nunknown_field: yes\n---\n\n# Home\n",
      },
    });
    const { report } = await checkProject(root);
    expect(codes(report.diagnostics)).toContain("frontmatter-invalid");
    expect(report.diagnostics.some((diagnostic) => diagnostic.message.includes("unknown_field"))).toBe(true);
  });

  test("reports missing frontmatter", async () => {
    const root = await makeProject({ docs: { "index.md": "# No frontmatter\n" } });
    const { report } = await checkProject(root);
    expect(codes(report.diagnostics)).toContain("frontmatter-missing");
  });

  test("reports missing and unknown code languages", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "```\nno language\n```\n\n```brainfuck\n+++\n```") },
    });
    const { report } = await checkProject(root);
    const found = codes(report.diagnostics);
    expect(found).toContain("code-language-missing");
    expect(found).toContain("code-language-unknown");
  });

  test("reports malformed fence metadata", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", '```bash title="a" title="b"\necho hi\n```') },
    });
    const { report } = await checkProject(root);
    expect(codes(report.diagnostics)).toContain("code-meta-invalid");
  });
});

describe("contract checks", () => {
  const contract = {
    version: 1,
    requiredPages: ["index.md", "guide/install.md"],
    requiredHeadings: [{ page: "guide/install.md", heading: "Verify", depth: 2 }],
    requiredCommands: [{ command: "bun install", page: "guide/install.md" }],
    codeBlocks: [{ page: "guide/install.md", language: "bash", contains: ["bun install"], minCount: 1 }],
  };

  const docs = {
    "index.md": doc("Home", "See [install](guide/install.md)."),
    "guide/install.md": doc("Install", "## Verify\n\n```bash\nbun install\n```"),
  };

  test("accepts satisfied requirements", async () => {
    const root = await makeProject({ docs, contract });
    const { report } = await checkProject(root);
    expect(report.diagnostics).toEqual([]);
    expect(report.contractChecks).toBe(6);
  });

  test("reports a missing required page", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "No install page.") },
      contract,
    });
    const { report } = await checkProject(root);
    const diagnostic = diagnosticWith(report.diagnostics, "contract-page-missing");
    expect(diagnostic?.message).toContain("guide/install.md");
  });

  test("reports a missing heading with a hint listing actual headings", async () => {
    const root = await makeProject({
      docs: { ...docs, "guide/install.md": doc("Install", "## Setup\n\n```bash\nbun install\n```") },
      contract,
    });
    const { report } = await checkProject(root);
    const diagnostic = diagnosticWith(report.diagnostics, "contract-heading-missing");
    expect(diagnostic?.hint).toContain("h2 Setup");
  });

  test("reports a missing command and a missing snippet", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [install](guide/install.md)."),
        "guide/install.md": doc("Install", "## Verify\n\n```bash\nbun add left-pad\n```"),
      },
      contract,
    });
    const { report } = await checkProject(root);
    const found = codes(report.diagnostics);
    expect(found).toContain("contract-command-missing");
    expect(found).toContain("contract-code-block-content");
  });

  test("reports a missing code block count", async () => {
    const root = await makeProject({
      docs: { ...docs, "guide/install.md": doc("Install", "## Verify\n\n```bash\nbun install\n```") },
      contract: { ...contract, codeBlocks: [{ page: "guide/install.md", language: "bash", minCount: 2 }] },
    });
    const { report } = await checkProject(root);
    const diagnostic = diagnosticWith(report.diagnostics, "contract-code-block-missing");
    expect(diagnostic?.message).toContain("found 1");
  });

  test("reports an invalid contract file", async () => {
    const root = await makeProject({
      docs,
      extras: { "stele.contract.json": "{ not json" },
    });
    const loaded = await loadContract(join(root, "stele.contract.json"), "stele.contract.json");
    expect(loaded.contract).toBeNull();
    expect(loaded.diagnostics[0]?.code).toBe("contract-invalid");
  });

  test("reports a contract with the wrong version", async () => {
    const root = await makeProject({ docs, contract: { version: 2 } });
    const loaded = await loadContract(join(root, "stele.contract.json"), "stele.contract.json");
    expect(loaded.contract).toBeNull();
    expect(loaded.diagnostics[0]?.message).toContain('"version": 1');
  });
});

describe("OpenAPI checks", () => {
  const openapi = {
    openapi: "3.1.0",
    info: { title: "Things", version: "1.0.0" },
    paths: {
      "/v1/things": {
        get: {
          operationId: "listThings",
          responses: { "200": { description: "ok" } },
        },
      },
    },
  };

  const docs = {
    "index.md": doc("Home", "```http\nGET /v1/things\nAuthorization: Bearer key\n```"),
  };

  test("accepts a documented route that exists in the spec", async () => {
    const root = await makeProject({ docs, contract: { version: 1, openapi: { file: "openapi.json" } }, openapi });
    const { report } = await checkProject(root);
    expect(report.diagnostics).toEqual([]);
  });

  test("reports spec routes that are not documented", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "No routes here.") },
      contract: { version: 1, openapi: { file: "openapi.json" } },
      openapi,
    });
    const { report } = await checkProject(root);
    const diagnostic = diagnosticWith(report.diagnostics, "openapi-route-undocumented");
    expect(diagnostic?.message).toContain("GET /v1/things");
  });

  test("reports documented routes that are absent from the spec", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "```http\nGET /v1/unknown\n```") },
      contract: { version: 1, openapi: { file: "openapi.json" } },
      openapi,
    });
    const { report } = await checkProject(root);
    const diagnostic = diagnosticWith(report.diagnostics, "openapi-route-unknown");
    expect(diagnostic?.file).toBe("docs/index.md");
    expect(diagnostic?.message).toContain("GET /v1/unknown");
  });

  test("rejects a structurally invalid spec", async () => {
    const invalid = {
      openapi: "3.1.0",
      info: { title: "Things", version: "1.0.0" },
      paths: {
        "/v1/things/{id}": {
          get: {
            responses: {},
          },
        },
      },
    };
    const root = await makeProject({
      docs: { "index.md": doc("Home", "```http\nGET /v1/things/{id}\n```") },
      contract: { version: 1, openapi: { file: "openapi.json" } },
      openapi: invalid,
    });
    const { report } = await checkProject(root);
    const messages = report.diagnostics.filter((diagnostic) => diagnostic.code === "openapi-invalid").map((diagnostic) => diagnostic.message);
    expect(messages.some((message) => message.includes("at least one response"))).toBe(true);
    expect(messages.some((message) => message.includes("not declared"))).toBe(true);
  });

  test("reports an http block without a route line", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "```http\njust text\n```") },
      contract: { version: 1, openapi: { file: "openapi.json" } },
      openapi,
    });
    const { report } = await checkProject(root);
    expect(codes(report.diagnostics)).toContain("http-block-invalid");
  });
});

describe("external link checks", () => {
  const docs = {
    "index.md": doc("Home", "See [example](https://example.com/docs)."),
  };

  test("does not touch the network by default", async () => {
    const root = await makeProject({ docs });
    const thrower = (async () => {
      throw new Error("network must not be used");
    }) as unknown as typeof fetch;
    const { report } = await checkProject(root, { fetchImpl: thrower });
    expect(report.diagnostics).toEqual([]);
    expect(report.externalLinks).toBe(0);
  });

  test("passes a 200 response", async () => {
    const root = await makeProject({ docs });
    const ok = (async () => new Response("ok", { status: 200 })) as unknown as typeof fetch;
    const { report } = await checkProject(root, { external: true, fetchImpl: ok });
    expect(report.diagnostics).toEqual([]);
    expect(report.externalLinks).toBe(1);
  });

  test("fails a 404 and warns on 403", async () => {
    const root = await makeProject({ docs });
    const notFound = (async () => new Response("missing", { status: 404 })) as unknown as typeof fetch;
    const failed = await checkProject(root, { external: true, fetchImpl: notFound });
    expect(failed.report.diagnostics[0]?.code).toBe("external-link-failed");
    expect(failed.report.diagnostics[0]?.severity).toBe("error");

    const forbidden = (async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
    const warned = await checkProject(root, { external: true, fetchImpl: forbidden });
    expect(warned.report.diagnostics[0]?.code).toBe("external-link-unverified");
    expect(warned.report.diagnostics[0]?.severity).toBe("warning");
  });

  test("reports a network failure as an error", async () => {
    const root = await makeProject({ docs });
    const offline = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const { report } = await checkProject(root, { external: true, fetchImpl: offline });
    expect(report.diagnostics[0]?.code).toBe("external-link-failed");
    expect(report.diagnostics[0]?.message).toContain("fetch failed");
  });
});
