import { describe, expect, test } from "bun:test";
import { collectLinks, parseInline, parseMarkdown, type Block } from "../src/markdown.ts";

function headings(blocks: Block[]) {
  return blocks.filter((block) => block.type === "heading");
}

describe("block parsing", () => {
  test("parses ATX headings with depths and line numbers", () => {
    const { blocks } = parseMarkdown("# One\n\ntext\n\n### Three\n");
    const parsed = headings(blocks);
    expect(parsed.map((heading) => heading.type === "heading" ? heading.depth : 0)).toEqual([1, 3]);
    expect(parsed[1]?.line).toBe(5);
  });

  test("parses setext headings but not a thematic break after a paragraph", () => {
    const { blocks } = parseMarkdown("Title\n=====\n\nSub\n---\n\nAfter\n\n---\n");
    const parsed = headings(blocks);
    expect(parsed.map((heading) => heading.type === "heading" ? heading.depth : 0)).toEqual([1, 2]);
    expect(blocks.some((block) => block.type === "hr")).toBe(true);
  });

  test("supports explicit ids and trims closing hashes", () => {
    const { blocks } = parseMarkdown("## Verify {#check} ##\n");
    const heading = headings(blocks)[0];
    expect(heading?.type === "heading" ? heading.slug : "").toBe("check");
    expect(heading?.type === "heading" ? heading.text : "").toBe("Verify");
  });

  test("parses fenced code with language, title and flags", () => {
    const { blocks } = parseMarkdown('```bash title="Install the CLI" runnable\nbun install\n```\n');
    const code = blocks[0];
    expect(code?.type).toBe("code");
    if (code?.type !== "code") throw new Error("expected code");
    expect(code.lang).toBe("bash");
    expect(code.meta["title"]).toBe("Install the CLI");
    expect(code.meta["runnable"]).toBe(true);
    expect(code.code).toBe("bun install");
  });

  test("reports an unclosed fence", () => {
    const { issues } = parseMarkdown("```bash\nbun install\n");
    expect(issues[0]?.code).toBe("code-fence-unclosed");
  });

  test("reports duplicate and malformed fence metadata", () => {
    const { issues } = parseMarkdown('```bash title="a" title="b"\nrun\n```\n\n```bash title="open\nrun\n```\n');
    const messages = issues.map((issue) => issue.message).join(" | ");
    expect(messages).toContain("duplicate");
    expect(messages).toContain("unterminated");
  });

  test("parses indented code as text", () => {
    const { blocks } = parseMarkdown("    echo hi\n    echo bye\n");
    const code = blocks[0];
    expect(code?.type === "code" ? code.lang : "").toBe("text");
    expect(code?.type === "code" ? code.code : "").toBe("echo hi\necho bye");
  });

  test("parses nested lists and ordered start numbers", () => {
    const { blocks } = parseMarkdown("3. first\n   - nested\n4. second\n");
    const list = blocks[0];
    expect(list?.type).toBe("list");
    if (list?.type !== "list") throw new Error("expected list");
    expect(list.ordered).toBe(true);
    expect(list.start).toBe(3);
    expect(list.items).toHaveLength(2);
    expect(list.items[0]?.some((block) => block.type === "list")).toBe(true);
  });

  test("parses tables with alignment and inline content", () => {
    const { blocks } = parseMarkdown("| Name | Link |\n| :--- | ---: |\n| [Docs](guide.md) | `x` |\n");
    const table = blocks[0];
    expect(table?.type).toBe("table");
    if (table?.type !== "table") throw new Error("expected table");
    expect(table.align).toEqual(["left", "right"]);
    expect(table.rows[0]?.[0]?.[0]?.type).toBe("link");
    expect(collectLinks(blocks)[0]?.href).toBe("guide.md");
  });

  test("parses blockquotes recursively", () => {
    const { blocks } = parseMarkdown("> quoted **strong**\n>\n> second paragraph\n");
    const quote = blocks[0];
    expect(quote?.type).toBe("blockquote");
    if (quote?.type !== "blockquote") throw new Error("expected quote");
    expect(quote.blocks).toHaveLength(2);
  });
});

describe("inline parsing", () => {
  test("parses links, images, code and emphasis", () => {
    const nodes = parseInline(
      'A [link](target.md "Title") and ![alt](pic.png) with `code` and **bold** and *em* and ~~gone~~.',
    );
    expect(nodes.map((node) => node.type)).toContain("link");
    const link = nodes.find((node) => node.type === "link");
    expect(link?.type === "link" ? link.href : "").toBe("target.md");
    expect(link?.type === "link" ? link.title : "").toBe("Title");
    const image = nodes.find((node) => node.type === "image");
    expect(image?.type === "image" ? image.src : "").toBe("pic.png");
    expect(nodes.some((node) => node.type === "code")).toBe(true);
    expect(nodes.some((node) => node.type === "strong")).toBe(true);
    expect(nodes.some((node) => node.type === "em")).toBe(true);
    expect(nodes.some((node) => node.type === "del")).toBe(true);
  });

  test("keeps underscores inside words literal", () => {
    const nodes = parseInline("snake_case_name");
    expect(nodes).toEqual([{ type: "text", value: "snake_case_name" }]);
  });

  test("parses autolinks and escapes", () => {
    const nodes = parseInline("<https://example.com> and \\*literal\\*");
    const link = nodes.find((node) => node.type === "link");
    expect(link?.type === "link" ? link.href : "").toBe("https://example.com");
    expect(nodes.some((node) => node.type === "text" && node.value.includes("*literal*"))).toBe(true);
  });

  test("turns two trailing spaces into a line break", () => {
    const nodes = parseInline("one  \ntwo");
    expect(nodes.some((node) => node.type === "br")).toBe(true);
  });

  test("leaves malformed link syntax as text", () => {
    const nodes = parseInline("[not a link] and [broken](");
    expect(nodes.every((node) => node.type === "text")).toBe(true);
  });
});

describe("link collection", () => {
  test("walks headings, tables, lists and quotes", () => {
    const { blocks } = parseMarkdown(
      "## See [a](a.md)\n\n- [b](b.md)\n\n> [c](c.md)\n\n| [d](d.md) |\n| --- |\n| [e](e.md) |\n",
    );
    const links = collectLinks(blocks);
    expect(links.map((link) => link.href)).toEqual(["a.md", "b.md", "c.md", "d.md", "e.md"]);
  });

  test("records the source line of a link", () => {
    const { blocks } = parseMarkdown("# Title\n\nText\n\n[late](late.md)\n");
    expect(collectLinks(blocks)[0]?.line).toBe(5);
  });
});
