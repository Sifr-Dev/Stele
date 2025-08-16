import { describe, expect, test } from "bun:test";
import { IdAllocator, slugify, splitExplicitId } from "../src/slug.ts";

describe("slugify", () => {
  test("lowercases and hyphenates words", () => {
    expect(slugify("Hello, World!")).toBe("hello-world");
  });

  test("keeps Unicode letters and digits", () => {
    expect(slugify("Café Über 2")).toBe("café-über-2");
  });

  test("strips inline markup", () => {
    expect(slugify("Use `stele build` now")).toBe("use-stele-build-now");
    expect(slugify("See [the guide](guide.md)")).toBe("see-the-guide");
  });

  test("collapses repeated whitespace and hyphens", () => {
    expect(slugify("  A   B -- C  ")).toBe("a-b-c");
  });

  test("returns an empty string for punctuation-only headings", () => {
    expect(slugify("***")).toBe("");
  });
});

describe("explicit heading ids", () => {
  test("extracts a trailing {#id} marker", () => {
    expect(splitExplicitId("Verify the install {#verify}")).toEqual({ text: "Verify the install", id: "verify" });
  });

  test("leaves plain text alone", () => {
    expect(splitExplicitId("Verify the install")).toEqual({ text: "Verify the install" });
  });

  test("ignores invalid markers", () => {
    expect(splitExplicitId("Not an id {#has space}").id).toBeUndefined();
  });
});

describe("IdAllocator", () => {
  test("allocates deterministic suffixes", () => {
    const allocator = new IdAllocator();
    expect(allocator.allocate("install")).toBe("install");
    expect(allocator.allocate("install")).toBe("install-1");
    expect(allocator.allocate("install")).toBe("install-2");
  });

  test("respects reserved ids", () => {
    const allocator = new IdAllocator(["install"]);
    expect(allocator.allocate("install")).toBe("install-1");
    expect(allocator.reserve("install")).toBe(false);
    expect(allocator.reserve("other")).toBe(true);
  });
});
