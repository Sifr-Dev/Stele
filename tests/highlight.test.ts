import { describe, expect, test } from "bun:test";
import { highlight, normalizeLanguage, tokenClass } from "../src/highlight.ts";

function textOf(code: string, language: string, kind: string): string[] {
  return highlight(code, language)
    .filter((token) => token.kind === kind)
    .map((token) => token.text);
}

describe("language normalization", () => {
  test("maps aliases to canonical families", () => {
    expect(normalizeLanguage("bash")).toBe("shell");
    expect(normalizeLanguage("zsh")).toBe("shell");
    expect(normalizeLanguage("ts")).toBe("ts");
    expect(normalizeLanguage("markdown")).toBe("text");
  });

  test("returns null for unknown languages", () => {
    expect(normalizeLanguage("brainfuck")).toBeNull();
    expect(normalizeLanguage("")).toBeNull();
  });
});

describe("highlighting", () => {
  test("separates JSON keys, strings, numbers and keywords", () => {
    const tokens = highlight('{"name": "value", "count": 3, "ok": true}', "json");
    expect(tokens.filter((token) => token.kind === "key").map((token) => token.text)).toEqual(['"name"', '"count"', '"ok"']);
    expect(textOf('{"name": "value"}', "json", "str")).toEqual(['"value"']);
    expect(textOf('{"count": 3}', "json", "num")).toEqual(["3"]);
    expect(textOf('{"ok": true}', "json", "kw")).toEqual(["true"]);
  });

  test("marks console prompts and keeps commands visible", () => {
    const tokens = highlight("$ stele build\nwrote 8 files", "console");
    expect(tokens[0]).toEqual({ kind: "met", text: "$ " });
    expect(tokens.map((token) => token.text).join("")).toBe("$ stele build\nwrote 8 files");
  });

  test("highlights TypeScript keywords and calls", () => {
    const tokens = highlight("const x = build(input);", "ts");
    expect(tokens.some((token) => token.kind === "kw" && token.text === "const")).toBe(true);
    expect(tokens.some((token) => token.kind === "fn" && token.text === "build")).toBe(true);
  });

  test("highlights HTTP methods and headers", () => {
    const tokens = highlight("GET /v1/things\nAuthorization: Bearer x", "http");
    expect(tokens.some((token) => token.kind === "kw" && token.text === "GET")).toBe(true);
    expect(tokens.some((token) => token.kind === "key" && token.text === "Authorization")).toBe(true);
  });

  test("highlights TOML tables and keys", () => {
    const tokens = highlight('[project]\nname = "demo"', "toml");
    expect(tokens.some((token) => token.kind === "met" && token.text === "[project]")).toBe(true);
    expect(tokens.some((token) => token.kind === "key" && token.text === "name")).toBe(true);
  });

  test("returns plain text for unlabelled content and merges tokens", () => {
    expect(highlight("hello", "text")).toEqual([{ kind: "text", text: "hello" }]);
    const tokens = highlight("--flag value", "bash");
    expect(tokens.every((token) => token.text.length > 0)).toBe(true);
    expect(tokenClass("text")).toBeNull();
    expect(tokenClass("kw")).toBe("tok-kw");
  });
});
