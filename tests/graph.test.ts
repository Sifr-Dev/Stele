import { describe, expect, test } from "bun:test";
import { resolveHref, type ResolveContext } from "../src/graph.ts";

const context: ResolveContext = {
  pages: new Set(["index.md", "guide/install.md", "guide/index.md", "guide/configuration.md", "api/events.md"]),
  assets: new Set(["assets/logo.svg", "guide/diagram.png"]),
};

describe("internal link resolution", () => {
  test("resolves a relative Markdown link from the docs root", () => {
    expect(resolveHref("guide/install.md", "index.md", context)).toEqual({
      kind: "page",
      relPath: "guide/install.md",
    });
  });

  test("resolves a sibling link with ./", () => {
    expect(resolveHref("./configuration.md", "guide/install.md", context)).toEqual({
      kind: "page",
      relPath: "guide/configuration.md",
    });
  });

  test("resolves ../ from a nested page", () => {
    expect(resolveHref("../index.md", "guide/install.md", context)).toEqual({ kind: "page", relPath: "index.md" });
  });

  test("resolves a root-relative link", () => {
    expect(resolveHref("/api/events.md", "guide/install.md", context)).toEqual({
      kind: "page",
      relPath: "api/events.md",
    });
  });

  test("resolves extensionless links and directory indexes", () => {
    expect(resolveHref("install", "guide/install.md", context)).toEqual({
      kind: "page",
      relPath: "guide/install.md",
    });
    expect(resolveHref("guide/", "index.md", context)).toEqual({ kind: "page", relPath: "guide/index.md" });
    expect(resolveHref("/guide", "index.md", context)).toEqual({ kind: "page", relPath: "guide/index.md" });
  });

  test("maps .html links back to their Markdown page", () => {
    expect(resolveHref("guide/install.html", "index.md", context)).toEqual({
      kind: "page",
      relPath: "guide/install.md",
    });
  });

  test("carries anchors and strips query strings", () => {
    expect(resolveHref("install.md?x=1#verify", "guide/install.md", context)).toEqual({
      kind: "page",
      relPath: "guide/install.md",
      anchor: "verify",
    });
    expect(resolveHref("#local", "guide/install.md", context)).toEqual({ kind: "anchor", anchor: "local" });
  });

  test("decodes percent-encoded paths", () => {
    expect(resolveHref("/api/events.md%23x", "index.md", context).kind).toBe("unresolved");
    expect(resolveHref("/guide/install.md#verify%2Dme", "index.md", context)).toEqual({
      kind: "page",
      relPath: "guide/install.md",
      anchor: "verify-me",
    });
  });

  test("resolves existing assets", () => {
    expect(resolveHref("../assets/logo.svg", "guide/install.md", context)).toEqual({
      kind: "asset",
      relPath: "assets/logo.svg",
    });
  });

  test("classifies external and ignored URLs", () => {
    expect(resolveHref("https://example.com/docs", "index.md", context)).toEqual({
      kind: "external",
      url: "https://example.com/docs",
    });
    expect(resolveHref("//example.com/x", "index.md", context).kind).toBe("external");
    expect(resolveHref("mailto:docs@example.com", "index.md", context)).toEqual({ kind: "ignored", reason: "mailto" });
    expect(resolveHref("tel:+15550100", "index.md", context)).toEqual({ kind: "ignored", reason: "tel" });
  });

  test("rejects javascript URLs", () => {
    const target = resolveHref("javascript:alert(1)", "index.md", context);
    expect(target.kind).toBe("unresolved");
    if (target.kind === "unresolved") expect(target.reason).toContain("not allowed");
  });

  test("reports missing pages and assets", () => {
    const missing = resolveHref("guide/missing.md", "index.md", context);
    expect(missing.kind).toBe("unresolved");
    const missingAsset = resolveHref("assets/nope.png", "index.md", context);
    expect(missingAsset.kind).toBe("unresolved");
    if (missingAsset.kind === "unresolved") expect(missingAsset.reason).toContain("not found");
  });

  test("refuses to escape the docs root", () => {
    const target = resolveHref("../../etc/passwd", "guide/install.md", context);
    expect(target.kind).toBe("unresolved");
    if (target.kind === "unresolved") expect(target.reason).toContain("escapes the docs root");
  });

  test("reports empty and root-directory links", () => {
    expect(resolveHref("", "index.md", context).kind).toBe("unresolved");
    expect(resolveHref("/", "index.md", context)).toEqual({ kind: "page", relPath: "index.md" });
  });
});
