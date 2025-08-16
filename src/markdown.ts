/**
 * Self-contained Markdown parser.
 *
 * Scope is intentional: ATX/setext headings (with `{#id}`), paragraphs,
 * fenced and indented code, ordered/unordered lists, blockquotes, pipe tables,
 * horizontal rules, and inline links/images/code/emphasis. Raw HTML is escaped
 * rather than rendered. Every node carries a source line so checks can point at
 * the offending line instead of at the file.
 */

import { splitExplicitId, slugify } from "./slug.ts";

export type InlineNode =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; href: string; title?: string; children: InlineNode[]; line: number }
  | { type: "image"; src: string; alt: string; title?: string; line: number }
  | { type: "strong"; children: InlineNode[] }
  | { type: "em"; children: InlineNode[] }
  | { type: "del"; children: InlineNode[] }
  | { type: "br" };

export interface HeadingBlock {
  type: "heading";
  depth: number;
  raw: string;
  inline: InlineNode[];
  text: string;
  explicitId?: string;
  slug: string;
  line: number;
}

export interface ParagraphBlock {
  type: "paragraph";
  inline: InlineNode[];
  line: number;
}

export interface CodeBlockNode {
  type: "code";
  lang: string;
  meta: Record<string, string | true>;
  metaRaw: string;
  code: string;
  line: number;
}

export interface ListBlock {
  type: "list";
  ordered: boolean;
  start: number;
  items: Block[][];
  line: number;
}

export interface BlockquoteBlock {
  type: "blockquote";
  blocks: Block[];
  line: number;
}

export interface TableBlock {
  type: "table";
  head: InlineNode[][];
  align: ("left" | "center" | "right" | null)[];
  rows: InlineNode[][][];
  line: number;
}

export interface RuleBlock {
  type: "hr";
  line: number;
}

export type Block = HeadingBlock | ParagraphBlock | CodeBlockNode | ListBlock | BlockquoteBlock | TableBlock | RuleBlock;

export interface MarkdownIssue {
  code: string;
  line: number;
  message: string;
}

export interface ParseResult {
  blocks: Block[];
  issues: MarkdownIssue[];
}

interface SourceLine {
  text: string;
  number: number;
}

const FENCE_PATTERN = /^(\s{0,3})(`{3,}|~{3,})\s*([^\s`]*)\s*(.*)$/;
const ATX_PATTERN = /^\s{0,3}(#{1,6})\s+(.*)$/;
const HR_PATTERN = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const LIST_PATTERN = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(.*)$/;
const SETEXT_PATTERN = /^\s{0,3}(=+|-+)\s*$/;
const TABLE_DELIMITER_PATTERN = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

export function parseMarkdown(source: string): ParseResult {
  const rawLines = source.split("\n");
  const lines: SourceLine[] = rawLines.map((text, index) => ({ text: text.replace(/\r$/, ""), number: index + 1 }));
  const parser = new BlockParser(lines);
  const blocks = parser.parseBlocks();
  return { blocks, issues: parser.issues };
}

class BlockParser {
  readonly issues: MarkdownIssue[] = [];
  private readonly lines: SourceLine[];
  private pos = 0;

  constructor(lines: SourceLine[]) {
    this.lines = lines;
  }

  parseBlocks(): Block[] {
    const blocks: Block[] = [];
    while (this.pos < this.lines.length) {
      const line = this.lines[this.pos];
      if (!line) break;
      if (line.text.trim() === "") {
        this.pos += 1;
        continue;
      }

      const fence = FENCE_PATTERN.exec(line.text);
      if (fence) {
        const block = this.parseFence(fence);
        if (block) blocks.push(block);
        continue;
      }

      const heading = ATX_PATTERN.exec(line.text);
      if (heading) {
        blocks.push(this.parseAtxHeading(heading[1] ?? "", heading[2] ?? "", line.number));
        this.pos += 1;
        continue;
      }

      if (HR_PATTERN.test(line.text)) {
        blocks.push({ type: "hr", line: line.number });
        this.pos += 1;
        continue;
      }

      if (this.isListStart(line.text)) {
        const list = this.parseList();
        if (list) blocks.push(list);
        continue;
      }

      if (/^\s{0,3}>/.test(line.text)) {
        blocks.push(this.parseBlockquote());
        continue;
      }

      if (this.isTableStart()) {
        const table = this.parseTable();
        if (table) blocks.push(table);
        continue;
      }

      if (/^ {4,}\S/.test(line.text)) {
        blocks.push(this.parseIndentedCode());
        continue;
      }

      const paragraph = this.parseParagraph();
      if (Array.isArray(paragraph)) blocks.push(...paragraph);
      else blocks.push(paragraph);
    }
    return blocks;
  }

  private parseAtxHeading(marks: string, rawText: string, lineNumber: number): HeadingBlock {
    let raw = rawText.trim();
    raw = raw.replace(/\s+#+\s*$/, "").trim();
    return this.makeHeading(raw, marks.length, lineNumber);
  }

  private makeHeading(raw: string, depth: number, lineNumber: number): HeadingBlock {
    const { text, id } = splitExplicitId(raw);
    const inline = parseInline(text, lineNumber);
    return {
      type: "heading",
      depth,
      raw,
      inline,
      text: inlineText(inline),
      ...(id ? { explicitId: id } : {}),
      slug: id ?? slugify(inlineText(inline)),
      line: lineNumber,
    };
  }

  private parseFence(match: RegExpExecArray): CodeBlockNode {
    const marker = match[2] ?? "```";
    const lang = (match[3] ?? "").toLowerCase();
    const metaRaw = (match[4] ?? "").trim();
    const startLine = this.lines[this.pos]?.number ?? 1;
    const { meta, issues } = parseFenceMeta(metaRaw);
    for (const issue of issues) {
      this.issues.push({ code: "code-meta-invalid", line: startLine, message: issue });
    }

    this.pos += 1;
    const content: string[] = [];
    let closed = false;
    while (this.pos < this.lines.length) {
      const line = this.lines[this.pos];
      if (!line) break;
      const closing = new RegExp(`^\\s{0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}\\s*$`);
      if (closing.test(line.text)) {
        closed = true;
        this.pos += 1;
        break;
      }
      content.push(line.text);
      this.pos += 1;
    }
    if (!closed) {
      this.issues.push({ code: "code-fence-unclosed", line: startLine, message: "fenced code block is never closed" });
    }

    return {
      type: "code",
      lang,
      meta,
      metaRaw,
      code: content.join("\n"),
      line: startLine,
    };
  }

  private parseIndentedCode(): CodeBlockNode {
    const startLine = this.lines[this.pos]?.number ?? 1;
    const content: string[] = [];
    while (this.pos < this.lines.length) {
      const line = this.lines[this.pos];
      if (!line) break;
      if (line.text.trim() === "") {
        content.push("");
        this.pos += 1;
        continue;
      }
      if (!/^ {4,}/.test(line.text)) break;
      content.push(line.text.slice(4));
      this.pos += 1;
    }
    while (content.length > 0 && content[content.length - 1] === "") content.pop();
    return { type: "code", lang: "text", meta: {}, metaRaw: "", code: content.join("\n"), line: startLine };
  }

  private isListStart(text: string): boolean {
    const match = LIST_PATTERN.exec(text);
    if (!match) return false;
    return (match[1] ?? "").length <= 3;
  }

  private parseList(): ListBlock | null {
    const first = this.lines[this.pos];
    if (!first) return null;
    const firstMatch = LIST_PATTERN.exec(first.text);
    if (!firstMatch) return null;

    const ordered = /\d/.test(firstMatch[2] ?? "");
    const start = ordered ? Number.parseInt(firstMatch[2] ?? "1", 10) : 1;
    const baseIndent = (firstMatch[1] ?? "").length;
    const items: Block[][] = [];
    const listLine = first.number;

    while (this.pos < this.lines.length) {
      const line = this.lines[this.pos];
      if (!line) break;
      const match = LIST_PATTERN.exec(line.text);
      if (!match) break;
      const indent = (match[1] ?? "").length;
      if (indent !== baseIndent) break;
      const isOrdered = /\d/.test(match[2] ?? "");
      if (isOrdered !== ordered) break;

      const markerWidth = (match[2] ?? "").length;
      const spaceWidth = (match[3] ?? "").length;
      const contentIndent = indent + markerWidth + spaceWidth;
      const itemLines: SourceLine[] = [{ text: match[4] ?? "", number: line.number }];
      this.pos += 1;

      while (this.pos < this.lines.length) {
        const next = this.lines[this.pos];
        if (!next) break;
        if (next.text.trim() === "") {
          // A blank line only continues the item when the next non-blank line
          // is still indented into it.
          let lookahead = this.pos + 1;
          while (lookahead < this.lines.length && (this.lines[lookahead]?.text.trim() ?? "") === "") lookahead += 1;
          const candidate = this.lines[lookahead];
          if (!candidate) break;
          const candidateIndent = leadingSpaces(candidate.text);
          if (candidateIndent >= contentIndent) {
            for (let index = this.pos; index < lookahead; index += 1) {
              itemLines.push({ text: "", number: this.lines[index]?.number ?? next.number });
            }
            this.pos = lookahead;
            continue;
          }
          break;
        }
        const candidateMatch = LIST_PATTERN.exec(next.text);
        if (candidateMatch && (candidateMatch[1] ?? "").length === baseIndent) break;
        const indentWidth = leadingSpaces(next.text);
        if (indentWidth <= baseIndent && !candidateMatch) {
          // Lazy paragraph continuation.
          itemLines.push({ text: next.text, number: next.number });
          this.pos += 1;
          continue;
        }
        const strip = Math.min(contentIndent, indentWidth);
        itemLines.push({ text: next.text.slice(strip), number: next.number });
        this.pos += 1;
      }

      const nestedParser = new BlockParser(itemLines);
      const itemBlocks = nestedParser.parseBlocks();
      this.issues.push(...nestedParser.issues);
      items.push(itemBlocks);
    }

    return { type: "list", ordered, start, items, line: listLine };
  }

  private parseBlockquote(): BlockquoteBlock {
    const startLine = this.lines[this.pos]?.number ?? 1;
    const inner: SourceLine[] = [];
    while (this.pos < this.lines.length) {
      const line = this.lines[this.pos];
      if (!line) break;
      const match = /^\s{0,3}>\s?(.*)$/.exec(line.text);
      if (match) {
        inner.push({ text: match[1] ?? "", number: line.number });
        this.pos += 1;
        continue;
      }
      if (line.text.trim() === "") break;
      // Lazy continuation of a blockquote paragraph.
      if (inner.length > 0 && (inner[inner.length - 1]?.text ?? "").trim() !== "") {
        inner.push({ text: line.text, number: line.number });
        this.pos += 1;
        continue;
      }
      break;
    }
    const nested = new BlockParser(inner);
    const blocks = nested.parseBlocks();
    this.issues.push(...nested.issues);
    return { type: "blockquote", blocks, line: startLine };
  }

  private isTableStart(): boolean {
    const head = this.lines[this.pos];
    const delimiter = this.lines[this.pos + 1];
    if (!head || !delimiter) return false;
    if (!head.text.includes("|")) return false;
    return TABLE_DELIMITER_PATTERN.test(delimiter.text);
  }

  private parseTable(): TableBlock {
    const headLine = this.lines[this.pos];
    const delimiterLine = this.lines[this.pos + 1];
    const lineNumber = headLine?.number ?? 1;
    const headCells = splitTableRow(headLine?.text ?? "");
    const align = splitTableRow(delimiterLine?.text ?? "").map((cell) => {
      const left = cell.trim().startsWith(":");
      const right = cell.trim().endsWith(":");
      if (left && right) return "center" as const;
      if (right) return "right" as const;
      if (left) return "left" as const;
      return null;
    });
    this.pos += 2;

    const rows: InlineNode[][][] = [];
    while (this.pos < this.lines.length) {
      const line = this.lines[this.pos];
      if (!line) break;
      if (line.text.trim() === "" || !line.text.includes("|")) break;
      const cells = splitTableRow(line.text);
      const inlineCells = cells.slice(0, headCells.length).map((cell) => parseInline(cell.trim(), line.number));
      while (inlineCells.length < headCells.length) inlineCells.push([]);
      rows.push(inlineCells);
      this.pos += 1;
    }

    return {
      type: "table",
      head: headCells.map((cell) => parseInline(cell.trim(), lineNumber)),
      align,
      rows,
      line: lineNumber,
    };
  }

  private parseParagraph(): ParagraphBlock | HeadingBlock[] {
    const start = this.lines[this.pos];
    const lineNumber = start?.number ?? 1;
    const content: string[] = [];
    while (this.pos < this.lines.length) {
      const line = this.lines[this.pos];
      if (!line) break;
      if (line.text.trim() === "") break;
      if (content.length > 0) {
        const setext = SETEXT_PATTERN.exec(line.text);
        if (setext && content.length === 1) break;
        if (
          ATX_PATTERN.test(line.text) ||
          FENCE_PATTERN.test(line.text) ||
          HR_PATTERN.test(line.text) ||
          this.isListStart(line.text) ||
          /^\s{0,3}>/.test(line.text)
        ) {
          break;
        }
      }
      content.push(line.text);
      this.pos += 1;
    }

    const underline = this.lines[this.pos];
    if (content.length === 1 && underline && SETEXT_PATTERN.test(underline.text)) {
      const depth = underline.text.trim().startsWith("=") ? 1 : 2;
      this.pos += 1;
      return [this.makeHeading((content[0] ?? "").trim(), depth, lineNumber)];
    }

    return { type: "paragraph", inline: parseInline(content.join("\n"), lineNumber), line: lineNumber };
  }
}

function leadingSpaces(text: string): number {
  let count = 0;
  while (count < text.length && text[count] === " ") count += 1;
  return count;
}

function splitTableRow(text: string): string[] {
  let row = text.trim();
  if (row.startsWith("|")) row = row.slice(1);
  if (row.endsWith("|")) row = row.slice(0, -1);
  const cells: string[] = [];
  let current = "";
  for (let index = 0; index < row.length; index += 1) {
    const char = row[index];
    if (char === "\\" && row[index + 1] === "|") {
      current += "|";
      index += 1;
      continue;
    }
    if (char === "|") {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells;
}

/** Fence metadata is `key=value` or a bare flag, with optional double quotes. */
export function parseFenceMeta(raw: string): { meta: Record<string, string | true>; issues: string[] } {
  const meta: Record<string, string | true> = {};
  const issues: string[] = [];
  let index = 0;

  while (index < raw.length) {
    while (raw[index] === " ") index += 1;
    if (index >= raw.length) break;

    const keyStart = index;
    while (index < raw.length && /[A-Za-z0-9_-]/.test(raw[index] ?? "")) index += 1;
    const key = raw.slice(keyStart, index);
    if (key === "") {
      issues.push(`unexpected character in fence metadata: ${raw.slice(index, index + 12)}`);
      break;
    }
    if (raw[index] !== "=") {
      if (key in meta) issues.push(`duplicate fence metadata key "${key}"`);
      meta[key] = true;
      continue;
    }
    index += 1;
    if (raw[index] === '"') {
      index += 1;
      let value = "";
      let closed = false;
      while (index < raw.length) {
        if (raw[index] === "\\" && raw[index + 1] === '"') {
          value += '"';
          index += 2;
          continue;
        }
        if (raw[index] === '"') {
          closed = true;
          index += 1;
          break;
        }
        value += raw[index];
        index += 1;
      }
      if (!closed) {
        issues.push(`unterminated quoted value for fence metadata "${key}"`);
        break;
      }
      if (key in meta) issues.push(`duplicate fence metadata key "${key}"`);
      meta[key] = value;
      continue;
    }
    const valueStart = index;
    while (index < raw.length && raw[index] !== " ") index += 1;
    const value = raw.slice(valueStart, index);
    if (value === "") {
      issues.push(`fence metadata "${key}" has an empty value`);
      continue;
    }
    if (key in meta) issues.push(`duplicate fence metadata key "${key}"`);
    meta[key] = value;
  }

  return { meta, issues };
}

/** Inline parser. Escapes HTML by leaving `<` as text; the renderer escapes it. */
export function parseInline(source: string, baseLine = 1): InlineNode[] {
  const nodes: InlineNode[] = [];
  let text = "";
  let index = 0;

  const flush = (): void => {
    if (text !== "") {
      nodes.push({ type: "text", value: text });
      text = "";
    }
  };

  const lineAt = (position: number): number => baseLine + countNewlines(source.slice(0, position));

  while (index < source.length) {
    const char = source[index] ?? "";

    if (char === "\\" && index + 1 < source.length && /[\\`*_{}[\]()#+\-.!|~>]/.test(source[index + 1] ?? "")) {
      text += source[index + 1];
      index += 2;
      continue;
    }

    if (char === "`") {
      const run = countRun(source, index, "`");
      const close = findCodeSpanEnd(source, index + run, run);
      if (close !== -1) {
        flush();
        let value = source.slice(index + run, close);
        if (value.length >= 2 && value.startsWith(" ") && value.endsWith(" ") && value.trim() !== "") {
          value = value.slice(1, -1);
        }
        nodes.push({ type: "code", value });
        index = close + run;
        continue;
      }
    }

    if (char === "!" && source[index + 1] === "[") {
      const image = parseLinkLike(source, index + 1, true, lineAt(index));
      if (image) {
        flush();
        nodes.push(image.node);
        index = image.end;
        continue;
      }
    }

    if (char === "[") {
      const link = parseLinkLike(source, index, false, lineAt(index));
      if (link) {
        flush();
        nodes.push(link.node);
        index = link.end;
        continue;
      }
    }

    if (char === "<") {
      const autolink = /^<((?:https?:\/\/|mailto:)[^>\s]+)>/.exec(source.slice(index));
      if (autolink) {
        flush();
        const href = autolink[1] ?? "";
        nodes.push({ type: "link", href, children: [{ type: "text", value: href }], line: lineAt(index) });
        index += autolink[0].length;
        continue;
      }
    }

    if (char === "*" || char === "_" || char === "~") {
      const double = source[index + 1] === char;
      const run = double ? 2 : 1;
      if (double && char !== "~") {
        const close = findDelimiterEnd(source, index + run, char, run);
        if (close !== -1) {
          flush();
          nodes.push({ type: "strong", children: parseInline(source.slice(index + run, close), lineAt(index)) });
          index = close + run;
          continue;
        }
      }
      if (char === "~" && double) {
        const close = findDelimiterEnd(source, index + run, char, run);
        if (close !== -1) {
          flush();
          nodes.push({ type: "del", children: parseInline(source.slice(index + run, close), lineAt(index)) });
          index = close + run;
          continue;
        }
      }
      if (!double) {
        if (char === "_" && isWordChar(source[index - 1]) && isWordChar(source[index + 1])) {
          text += char;
          index += 1;
          continue;
        }
        const close = findDelimiterEnd(source, index + 1, char, 1);
        if (close !== -1 && close > index + 1) {
          flush();
          nodes.push({ type: "em", children: parseInline(source.slice(index + 1, close), lineAt(index)) });
          index = close + 1;
          continue;
        }
      }
    }

    if (char === "\n") {
      const hard = / {2,}$/.test(text);
      if (hard) {
        text = text.replace(/ +$/, "");
        flush();
        nodes.push({ type: "br" });
      } else {
        text += " ";
      }
      index += 1;
      while (source[index] === " ") index += 1;
      continue;
    }

    text += char;
    index += 1;
  }

  flush();
  return nodes;
}

function countRun(source: string, start: number, char: string): number {
  let length = 0;
  while (source[start + length] === char) length += 1;
  return length;
}

function countNewlines(text: string): number {
  let count = 0;
  for (const char of text) if (char === "\n") count += 1;
  return count;
}

function isWordChar(char: string | undefined): boolean {
  return char !== undefined && /[\p{L}\p{N}_]/u.test(char);
}

function findCodeSpanEnd(source: string, start: number, runLength: number): number {
  let index = start;
  while (index < source.length) {
    if (source[index] === "`") {
      const run = countRun(source, index, "`");
      if (run === runLength) return index;
      index += run;
      continue;
    }
    index += 1;
  }
  return -1;
}

function findDelimiterEnd(source: string, start: number, char: string, runLength: number): number {
  let index = start;
  while (index < source.length) {
    if (source[index] === "\\") {
      index += 2;
      continue;
    }
    if (source[index] === char) {
      if (char === "_" && isWordChar(source[index - 1]) && isWordChar(source[index + 1])) {
        index += 1;
        continue;
      }
      const run = countRun(source, index, char);
      if (run >= runLength) return index;
      index += run;
      continue;
    }
    index += 1;
  }
  return -1;
}

interface ParsedLinkLike {
  node: InlineNode;
  end: number;
}

function parseLinkLike(source: string, bracketIndex: number, image: boolean, line: number): ParsedLinkLike | null {
  // bracketIndex points at "["
  let depth = 0;
  let closeBracket = -1;
  for (let index = bracketIndex; index < source.length; index += 1) {
    const char = source[index];
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "[") depth += 1;
    else if (char === "]") {
      depth -= 1;
      if (depth === 0) {
        closeBracket = index;
        break;
      }
    }
  }
  if (closeBracket === -1) return null;

  const label = source.slice(bracketIndex + 1, closeBracket);
  if (source[closeBracket + 1] !== "(") return null;

  let index = closeBracket + 2;
  while (source[index] === " ") index += 1;

  let destination = "";
  if (source[index] === "<") {
    const end = source.indexOf(">", index + 1);
    if (end === -1) return null;
    destination = source.slice(index + 1, end);
    index = end + 1;
  } else {
    const start = index;
    let parentheses = 0;
    while (index < source.length) {
      const char = source[index];
      if (char === "\\" && index + 1 < source.length) {
        index += 2;
        continue;
      }
      if (char === "(") parentheses += 1;
      else if (char === ")") {
        if (parentheses === 0) break;
        parentheses -= 1;
      } else if (/\s/.test(char ?? "")) break;
      index += 1;
    }
    destination = source.slice(start, index);
  }

  while (source[index] === " ") index += 1;
  let title: string | undefined;
  const quote = source[index];
  if (quote === '"' || quote === "'") {
    const end = source.indexOf(quote, index + 1);
    if (end === -1) return null;
    title = source.slice(index + 1, end);
    index = end + 1;
    while (source[index] === " ") index += 1;
  }
  if (source[index] !== ")") return null;
  index += 1;

  if (destination === "") return null;
  if (image) {
    return {
      node: { type: "image", src: destination, alt: inlineText(parseInline(label, line)), ...(title ? { title } : {}), line },
      end: index,
    };
  }
  return {
    node: {
      type: "link",
      href: destination,
      ...(title ? { title } : {}),
      children: parseInline(label, line),
      line,
    },
    end: index,
  };
}

export function inlineText(nodes: readonly InlineNode[]): string {
  let text = "";
  for (const node of nodes) {
    switch (node.type) {
      case "text":
      case "code":
        text += node.value;
        break;
      case "link":
      case "strong":
      case "em":
      case "del":
        text += inlineText(node.children);
        break;
      case "image":
        text += node.alt;
        break;
      case "br":
        text += " ";
        break;
    }
  }
  return text.replace(/\s+/g, " ").trim();
}

export interface FlatLink {
  href: string;
  line: number;
  isImage: boolean;
}

/** Walks every block recursively and returns all links/images in document order. */
export function collectLinks(blocks: readonly Block[]): FlatLink[] {
  const links: FlatLink[] = [];
  const walkInline = (nodes: readonly InlineNode[]): void => {
    for (const node of nodes) {
      if (node.type === "link") {
        links.push({ href: node.href, line: node.line, isImage: false });
        walkInline(node.children);
      } else if (node.type === "image") {
        links.push({ href: node.src, line: node.line, isImage: true });
      } else if (node.type === "strong" || node.type === "em" || node.type === "del") {
        walkInline(node.children);
      }
    }
  };

  const walkBlocks = (list: readonly Block[]): void => {
    for (const block of list) {
      switch (block.type) {
        case "heading":
        case "paragraph":
          walkInline(block.inline);
          break;
        case "table":
          for (const cell of block.head) walkInline(cell);
          for (const row of block.rows) for (const cell of row) walkInline(cell);
          break;
        case "blockquote":
          walkBlocks(block.blocks);
          break;
        case "list":
          for (const item of block.items) walkBlocks(item);
          break;
        case "code":
        case "hr":
          break;
      }
    }
  };

  walkBlocks(blocks);
  return links;
}

/** Plain-text rendering used by search indexing and summary output. */
export function blocksToPlainText(blocks: readonly Block[]): string {
  const parts: string[] = [];
  const walk = (list: readonly Block[]): void => {
    for (const block of list) {
      if (block.type === "heading") parts.push(inlineText(block.inline));
      else if (block.type === "paragraph") parts.push(inlineText(block.inline));
      else if (block.type === "blockquote") walk(block.blocks);
      else if (block.type === "list") for (const item of block.items) walk(item);
      else if (block.type === "table") {
        for (const cell of block.head) parts.push(inlineText(cell));
        for (const row of block.rows) for (const cell of row) parts.push(inlineText(cell));
      }
    }
  };
  walk(blocks);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
