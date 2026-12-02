import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  CLI_PATH,
  doc,
  FIXTURE_CONTRACT,
  FIXTURE_DOCS,
  makeProject,
  readFirstLine,
  runCli,
} from "./helpers.ts";

const REPO_ROOT = join(import.meta.dir, "..");

describe("stele check", () => {
  test("passes on the fixture docs with a contract", async () => {
    const result = await runCli(
      ["check", "--src", FIXTURE_DOCS, "--contract", FIXTURE_CONTRACT],
      REPO_ROOT,
    );
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("stele check: ok");
    expect(result.stdout).toContain("8 pages");
    expect(result.stdout).toContain("33 contract checks");
    expect(result.stderr).toBe("");
  });

  test("fails with exit 1 and prints the diagnostic", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [gone](guide/gone.md)."),
      },
    });
    const result = await runCli(["check"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("error[broken-link]");
    expect(result.stdout).toContain("stele check: failed");
  });

  test("emits machine-readable JSON", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "See [gone](gone.md).") },
    });
    const result = await runCli(["check", "--json"], root);
    expect(result.code).toBe(1);
    const parsed = JSON.parse(result.stdout) as {
      ok: boolean;
      summary: { pages: number; errors: number };
      diagnostics: { code: string }[];
    };
    expect(parsed.ok).toBe(false);
    expect(parsed.summary.pages).toBe(1);
    expect(parsed.summary.errors).toBe(1);
    expect(parsed.diagnostics[0]?.code).toBe("broken-link");
  });

  test("treats warnings as failures under --strict", async () => {
    const root = await makeProject({
      docs: {
        "index.md": "---\ntitle: Home\ndescription: Home page.\norder: 1\n---\n\n## Section\n\nText.\n",
      },
    });
    expect((await runCli(["check"], root)).code).toBe(0);
    const strict = await runCli(["check", "--strict"], root);
    expect(strict.code).toBe(1);
    expect(strict.stdout).toContain("heading-start-depth");
  });

  test("--quiet suppresses warnings and success summaries", async () => {
    const root = await makeProject({
      docs: {
        "index.md": "---\ntitle: Home\ndescription: Home page.\norder: 1\n---\n\n## Section\n\nText.\n",
      },
    });
    const checked = await runCli(["check", "--quiet"], root);
    expect(checked.code).toBe(0);
    expect(checked.stdout).toBe("");

    const built = await runCli(["build", "--quiet"], root);
    expect(built.code).toBe(0);
    expect(built.stdout).toBe("");
  });

  test("skips contract checks with --no-contract", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "Text.") },
      contract: { version: 1, requiredPages: ["missing.md"] },
    });
    expect((await runCli(["check"], root)).code).toBe(1);
    const skipped = await runCli(["check", "--no-contract"], root);
    expect(skipped.code).toBe(0);
    expect(skipped.stdout).not.toContain("contract");
  });

  test("respects an explicitly missing contract file", async () => {
    const root = await makeProject({ docs: { "index.md": doc("Home", "Text.") } });
    const result = await runCli(["check", "--contract", "nope.json"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("contract file not found");
  });

  test("treats an unreadable contract as a configuration failure", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "Text.") },
      extras: { "stele.contract.json": "{ not json" },
    });
    const result = await runCli(["check"], root);
    expect(result.code).toBe(2);
    expect(result.stdout).toContain("contract-invalid");
    expect(result.stdout).toContain("contract could not be loaded");
  });
});

describe("stele build", () => {
  test("writes the site and reports the file count", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [guide](guide/start.md)."),
        "guide/start.md": doc("Start", "## Step one\n\nText."),
      },
    });
    const result = await runCli(["build", "--out", "dist"], root);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("stele build: wrote");
    const html = await readFile(join(root, "dist", "guide", "start.html"), "utf8");
    expect(html).toContain("<h2 id=\"step-one\">");
  });

  test("does not write output when checks fail", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "See [gone](gone.md).") },
    });
    const result = await runCli(["build", "--out", "dist"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("stele build: failed");
    await expect(readFile(join(root, "dist", "index.html"), "utf8")).rejects.toThrow();
  });

  test("builds draft pages by default", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [draft](draft.md)."),
        "draft.md": doc("Draft", "Work in progress.", "draft: true\n"),
      },
    });
    expect((await runCli(["build", "--out", "dist"], root)).code).toBe(0);
    expect((await readFile(join(root, "dist", "draft.html"), "utf8")).length).toBeGreaterThan(0);
  });

  test("omits draft pages with --exclude-drafts", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "Public page."),
        "draft.md": doc("Draft", "Work in progress.", "draft: true\n"),
      },
    });
    const excluded = await runCli(["build", "--out", "dist", "--exclude-drafts"], root);
    expect(excluded.code).toBe(0);
    expect(excluded.stdout).toContain("1 page,");
    await expect(readFile(join(root, "dist", "draft.html"), "utf8")).rejects.toThrow();
  });

  test("rejects links to pages excluded as drafts", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [draft](draft.md)."),
        "draft.md": doc("Draft", "Work in progress.", "draft: true\n"),
      },
    });
    const result = await runCli(["build", "--out", "dist", "--exclude-drafts"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("error[broken-link]");
    await expect(readFile(join(root, "dist", "index.html"), "utf8")).rejects.toThrow();
  });

  test("reports JSON build totals", async () => {
    const root = await makeProject({ docs: { "index.md": doc("Home", "Text.") } });
    const result = await runCli(["build", "--out", "dist", "--json"], root);
    expect(result.code).toBe(0);
    const parsed = JSON.parse(result.stdout) as { ok: boolean; pages: number; files: number; bytes: number };
    expect(parsed.ok).toBe(true);
    expect(parsed.pages).toBe(1);
    expect(parsed.files).toBeGreaterThan(3);
    expect(parsed.bytes).toBeGreaterThan(1000);
  });
});

describe("stele serve", () => {
  test("serves pages, extensionless paths and a 404", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [guide](guide/start.md)."),
        "guide/start.md": doc("Start", "## Step one\n\nText."),
      },
    });
    const out = join(root, "preview");
    const proc = Bun.spawn(
      [process.execPath, CLI_PATH, "serve", "--src", "docs", "--out", out, "--port", "0", "--no-check"],
      { cwd: root, stdout: "pipe", stderr: "pipe" },
    );

    try {
      const line = await readFirstLine(proc.stdout);
      const match = /http:\/\/[^\s]+:\d+\//.exec(line);
      expect(match).not.toBeNull();
      const base = match?.[0] ?? "";

      const home = await fetch(base);
      expect(home.status).toBe(200);
      expect(await home.text()).toContain("<h1>Home</h1>");

      const extensionless = await fetch(`${base}guide/start`);
      expect(extensionless.status).toBe(200);
      expect(await extensionless.text()).toContain("<h2 id=\"step-one\">");

      const missing = await fetch(`${base}nope`);
      expect(missing.status).toBe(404);
      expect(await missing.text()).toContain("Back to the docs");

      const traversal = await fetch(`${base}..%2f..%2fetc%2fpasswd`);
      expect(traversal.status).toBe(404);
    } finally {
      proc.kill("SIGTERM");
      await proc.exited;
    }
  }, 20000);
});

describe("CLI surface", () => {
  test("prints help", async () => {
    const result = await runCli(["help"], REPO_ROOT);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Usage:");
    expect(result.stdout).toContain("stele check");
  });

  test("prints the version", async () => {
    const result = await runCli(["--version"], REPO_ROOT);
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  test("rejects unknown flags and commands with exit 2", async () => {
    const flag = await runCli(["check", "--nope"], REPO_ROOT);
    expect(flag.code).toBe(2);
    expect(flag.stderr).toContain("unknown flag --nope");

    const command = await runCli(["frobnicate"], REPO_ROOT);
    expect(command.code).toBe(2);
    expect(command.stderr).toContain("unknown command");
  });

  test("rejects flags that do not apply to the command", async () => {
    const checkPort = await runCli(["check", "--port", "4173"], REPO_ROOT);
    expect(checkPort.code).toBe(2);
    expect(checkPort.stderr).toContain("--port is not valid with check");

    const serveJson = await runCli(["serve", "--json"], REPO_ROOT);
    expect(serveJson.code).toBe(2);
    expect(serveJson.stderr).toContain("--json is not valid with serve");

    const buildHost = await runCli(["build", "--host", "0.0.0.0"], REPO_ROOT);
    expect(buildHost.code).toBe(2);
    expect(buildHost.stderr).toContain("--host is not valid with build");
  });

  test("reports a missing docs directory", async () => {
    const root = await makeProject({ docs: {} });
    const result = await runCli(["check", "--src", "does-not-exist"], root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("docs directory does not exist");
  });
});
