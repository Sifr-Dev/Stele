import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { doc, makeProject, runCli } from "./helpers.ts";

async function outputMissing(root: string): Promise<void> {
  await expect(readFile(join(root, "dist", "index.html"), "utf8")).rejects.toThrow();
}

describe("the build refuses invalid documentation", () => {
  test("a missing link target fails the build", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "See [gone](guide/gone.md).") },
    });
    const result = await runCli(["build", "--out", "dist"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("error[broken-link]");
    await outputMissing(root);
  });

  test("a missing anchor fails the build", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "See [the section](guide/start.md#missing)."),
        "guide/start.md": doc("Start", "## Present\n\nText."),
      },
    });
    const result = await runCli(["build", "--out", "dist"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("error[missing-anchor]");
    await outputMissing(root);
  });

  test("a heading-level jump fails the build", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "## Section\n\n#### Jump") },
    });
    const result = await runCli(["build", "--out", "dist"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("error[heading-level-jump]");
    await outputMissing(root);
  });

  test("an unknown frontmatter field fails the build", async () => {
    const root = await makeProject({
      docs: { "index.md": doc("Home", "Text.", "status: active\n") },
    });
    const result = await runCli(["build", "--out", "dist"], root);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("error[frontmatter-invalid]");
    expect(result.stdout).toContain("status: unknown field");
    await outputMissing(root);
  });
});
