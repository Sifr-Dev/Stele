import { describe, expect, test } from "bun:test";
import { parseFlowArray, parseFrontmatter, validateFrontmatter } from "../src/frontmatter.ts";

describe("parseFrontmatter", () => {
  test("parses scalars, flow arrays and quoted strings", () => {
    const result = parseFrontmatter(`---
title: "Install: the CLI"
description: Install the CLI.
order: 10
tags: [install, cli]
draft: false
---

# Body
`);
    expect(result.present).toBe(true);
    expect(result.data["title"]).toBe("Install: the CLI");
    expect(result.data["order"]).toBe(10);
    expect(result.data["tags"]).toEqual(["install", "cli"]);
    expect(result.data["draft"]).toBe(false);
    expect(result.bodyStartLine).toBe(8);
    expect(result.issues).toEqual([]);
  });

  test("parses block arrays and comments", () => {
    const result = parseFrontmatter(`---
title: T
# a comment
tags:
  - guide
  - build
order: 0
---
body`);
    expect(result.data["tags"]).toEqual(["guide", "build"]);
    expect(result.bodyStartLine).toBe(9);
  });

  test("handles CRLF input", () => {
    const result = parseFrontmatter("---\r\ntitle: T\r\norder: 1\r\n---\r\nbody");
    expect(result.data["title"]).toBe("T");
    expect(result.data["order"]).toBe(1);
  });

  test("detects a missing closing fence", () => {
    const result = parseFrontmatter("---\ntitle: T\nbody");
    expect(result.present).toBe(true);
    expect(result.issues[0]?.message).toContain("not terminated");
  });

  test("detects duplicate keys", () => {
    const result = parseFrontmatter("---\ntitle: A\ntitle: B\n---\n");
    expect(result.issues.map((issue) => issue.message).join(" ")).toContain("duplicate");
  });

  test("rejects nested maps", () => {
    const result = parseFrontmatter("---\ntitle: A\nmeta:\n  nested: true\n---\n");
    expect(result.issues.some((issue) => issue.message.includes("indentation"))).toBe(true);
  });

  test("rejects an unterminated flow array", () => {
    const result = parseFrontmatter("---\ntags: [a, b\n---\n");
    expect(result.issues[0]?.message).toContain("not closed");
  });

  test("reports a non-frontmatter file", () => {
    const result = parseFrontmatter("# Just Markdown\n");
    expect(result.present).toBe(false);
    expect(result.bodyStartLine).toBe(1);
  });
});

describe("flow arrays", () => {
  test("parses quoted entries containing commas", () => {
    expect(parseFlowArray('["a,b", "c"]')).toEqual({ value: ["a,b", "c"] });
  });

  test("rejects an unterminated quoted string", () => {
    const parsed = parseFlowArray('["a]');
    expect(parsed.error).toContain("unterminated");
  });
});

describe("validateFrontmatter", () => {
  const valid = {
    title: "Install",
    description: "Install the CLI.",
    order: 10,
    tags: ["install"],
    draft: false,
    updated: "2025-01-06",
  };

  test("accepts a complete document", () => {
    expect(validateFrontmatter(valid)).toEqual([]);
  });

  test("reports every missing required field", () => {
    const issues = validateFrontmatter({});
    expect(issues.map((issue) => issue.field).sort()).toEqual(["description", "order", "title"]);
  });

  test("rejects unknown fields", () => {
    const issues = validateFrontmatter({ ...valid, descriptions: "typo" });
    expect(issues.some((issue) => issue.field === "descriptions")).toBe(true);
  });

  test("rejects impossible dates and long descriptions", () => {
    const outOfRange = validateFrontmatter({ ...valid, updated: "2026-13-40", description: "x".repeat(201) });
    expect(outOfRange.map((issue) => issue.field)).toContain("updated");
    expect(outOfRange.map((issue) => issue.field)).toContain("description");

    const shortMonth = validateFrontmatter({ ...valid, updated: "2026-02-30" });
    expect(shortMonth.map((issue) => issue.field)).toContain("updated");
  });

  test("rejects non-integer order and non-array tags", () => {
    const issues = validateFrontmatter({ ...valid, order: 1.5, tags: "install" });
    expect(issues.map((issue) => issue.field)).toContain("order");
    expect(issues.map((issue) => issue.field)).toContain("tags");
  });

  test("accepts lang and dir", () => {
    expect(validateFrontmatter({ ...valid, lang: "ar", dir: "rtl" })).toEqual([]);
    expect(validateFrontmatter({ ...valid, lang: "en-US", dir: "ltr" })).toEqual([]);
  });

  test("rejects a malformed lang and an unknown dir", () => {
    const issues = validateFrontmatter({ ...valid, lang: "arabic docs", dir: "right" });
    expect(issues.map((issue) => issue.field)).toContain("lang");
    expect(issues.map((issue) => issue.field)).toContain("dir");
  });
});

