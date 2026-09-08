/**
 * A deliberately small YAML subset: top-level scalar keys, flow arrays and
 * block arrays of scalars. Anything else is reported as an error instead of
 * being silently reinterpreted, because docs frontmatter is a schema, not a
 * general-purpose data store.
 */

export interface FrontmatterIssue {
  line: number;
  message: string;
}

export interface FrontmatterResult {
  present: boolean;
  /** 1-based line number of the first body line. */
  bodyStartLine: number;
  data: Record<string, unknown>;
  /** 1-based line numbers for keys that parsed, used by schema diagnostics. */
  keyLines: Record<string, number>;
  issues: FrontmatterIssue[];
}

const NUMBER_PATTERN = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

export function parseFrontmatter(source: string): FrontmatterResult {
  const text = source.startsWith("\uFEFF") ? source.slice(1) : source;
  const lines = text.split("\n");
  if ((lines[0] ?? "").trimEnd() !== "---") {
    return { present: false, bodyStartLine: 1, data: {}, keyLines: {}, issues: [] };
  }

  const issues: FrontmatterIssue[] = [];
  const data: Record<string, unknown> = {};
  const keyLines: Record<string, number> = {};
  const keys = new Set<string>();
  let end = -1;

  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (line.trimEnd() === "---" || line.trimEnd() === "...") {
      end = index;
      break;
    }
  }

  if (end === -1) {
    issues.push({ line: 1, message: "frontmatter is not terminated by a closing --- line" });
    return { present: true, bodyStartLine: 1, data, keyLines, issues };
  }

  for (let index = 1; index < end; index += 1) {
    const lineNumber = index + 1;
    const raw = lines[index] ?? "";
    if (raw.trim() === "" || raw.trimStart().startsWith("#")) continue;

    if (/^\s/.test(raw)) {
      issues.push({ line: lineNumber, message: "unexpected indentation; nested maps are not supported" });
      continue;
    }

    const colon = raw.indexOf(":");
    if (colon === -1) {
      issues.push({ line: lineNumber, message: `expected "key: value", got: ${raw.trim()}` });
      continue;
    }

    const key = raw.slice(0, colon).trim();
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(key)) {
      issues.push({ line: lineNumber, message: `invalid key "${key}": use letters, digits, "-" or "_"` });
      continue;
    }
    if (keys.has(key)) {
      issues.push({ line: lineNumber, message: `duplicate frontmatter key "${key}"` });
      continue;
    }
    keys.add(key);
    keyLines[key] = lineNumber;

    const rawValue = raw.slice(colon + 1).trim();
    if (rawValue === "") {
      // Block list, e.g.
      //   tags:
      //     - guide
      //     - build
      const items: unknown[] = [];
      let cursor = index + 1;
      while (cursor < end) {
        const candidate = lines[cursor] ?? "";
        const itemMatch = /^\s*-\s+(.*)$/.exec(candidate);
        if (!itemMatch) break;
        items.push(parseScalar(stripQuotes(itemMatch[1] ?? "")).value);
        cursor += 1;
      }
      if (items.length === 0) {
        data[key] = null;
      } else {
        data[key] = items;
        index = cursor - 1;
      }
      continue;
    }

    if (rawValue.startsWith("[")) {
      const parsed = parseFlowArray(rawValue);
      if (parsed.error) {
        issues.push({ line: lineNumber, message: parsed.error });
      } else {
        data[key] = parsed.value;
      }
      continue;
    }

    const parsed = parseScalar(rawValue);
    if (parsed.error) {
      issues.push({ line: lineNumber, message: parsed.error });
      continue;
    }
    data[key] = parsed.value;
  }

  return { present: true, bodyStartLine: end + 2, data, keyLines, issues };
}

interface ParsedScalar {
  value: unknown;
  error?: string;
}

export function parseScalar(raw: string): ParsedScalar {
  const value = raw.trim();
  if (value === "") return { value: null };
  if (value.startsWith('"')) {
    if (value.length < 2 || !value.endsWith('"')) {
      return { value: null, error: "unterminated double-quoted string" };
    }
    const inner = value.slice(1, -1);
    if (inner.includes('"')) {
      return { value: null, error: "unescaped double quote inside a quoted string" };
    }
    return { value: unescapeDoubleQuoted(inner) };
  }
  if (value.startsWith("'")) {
    if (value.length < 2 || !value.endsWith("'")) {
      return { value: null, error: "unterminated single-quoted string" };
    }
    return { value: value.slice(1, -1).replace(/''/g, "'") };
  }
  if (value === "true") return { value: true };
  if (value === "false") return { value: false };
  if (value === "null" || value === "~") return { value: null };
  if (NUMBER_PATTERN.test(value)) return { value: Number(value) };
  if (value.startsWith("{") || value.startsWith("&") || value.startsWith("*")) {
    return { value: null, error: `unsupported YAML construct at value: ${value}` };
  }
  return { value };
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function unescapeDoubleQuoted(value: string): string {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
}

interface ParsedArray {
  value: unknown[];
  error?: string;
}

export function parseFlowArray(raw: string): ParsedArray {
  if (!raw.endsWith("]")) {
    return { value: [], error: "flow array is not closed with ]" };
  }
  const inner = raw.slice(1, -1).trim();
  if (inner === "") return { value: [] };
  const parts = splitFlowItems(inner);
  if (typeof parts === "string") return { value: [], error: parts };
  return { value: parts };
}

function splitFlowItems(inner: string): unknown[] | string {
  const items: unknown[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index];
    if (quote) {
      current += char;
      if (char === quote && inner[index - 1] !== "\\") quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === ",") {
      const parsed = parseScalar(current.trim());
      if (parsed.error) return parsed.error;
      items.push(parsed.value);
      current = "";
      continue;
    }
    current += char;
  }
  if (quote) return "unterminated quoted string in flow array";
  const last = parseScalar(current.trim());
  if (last.error) return last.error;
  items.push(last.value);
  return items;
}

export const FRONTMATTER_KEYS = ["title", "description", "order", "tags", "draft", "updated", "lang", "dir"] as const;

/** Text direction for a page; the `<html dir>` attribute. */
export type TextDirection = "ltr" | "rtl";

export const DEFAULT_LANG = "en";
export const DEFAULT_DIR: TextDirection = "ltr";

/** Primary subtag plus optional hyphenated subtags, e.g. "ar", "en-US", "zh-Hant". */
const LANGUAGE_TAG_PATTERN = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

export interface FrontmatterSchemaIssue {
  field: string;
  message: string;
}

export function validateFrontmatter(data: Record<string, unknown>): FrontmatterSchemaIssue[] {
  const issues: FrontmatterSchemaIssue[] = [];

  const title = data["title"];
  if (title === undefined) issues.push({ field: "title", message: "required field is missing" });
  else if (typeof title !== "string" || title.trim() === "") issues.push({ field: "title", message: "must be a non-empty string" });
  else if (title.length > 120) issues.push({ field: "title", message: `must be at most 120 characters (got ${title.length})` });

  const description = data["description"];
  if (description === undefined) issues.push({ field: "description", message: "required field is missing" });
  else if (typeof description !== "string" || description.trim() === "")
    issues.push({ field: "description", message: "must be a non-empty string" });
  else if (description.length > 200)
    issues.push({ field: "description", message: `must be at most 200 characters (got ${description.length})` });

  const order = data["order"];
  if (order === undefined) issues.push({ field: "order", message: "required field is missing" });
  else if (typeof order !== "number" || !Number.isInteger(order)) issues.push({ field: "order", message: "must be an integer" });
  else if (order < 0 || order > 9999) issues.push({ field: "order", message: "must be between 0 and 9999" });

  const tags = data["tags"];
  if (tags !== undefined && tags !== null) {
    if (!Array.isArray(tags)) issues.push({ field: "tags", message: "must be an array of strings" });
    else if (tags.some((tag) => typeof tag !== "string" || tag.trim() === ""))
      issues.push({ field: "tags", message: "must contain only non-empty strings" });
  }

  const draft = data["draft"];
  if (draft !== undefined && draft !== null && typeof draft !== "boolean")
    issues.push({ field: "draft", message: "must be true or false" });

  const updated = data["updated"];
  if (updated !== undefined && updated !== null) {
    if (typeof updated !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(updated)) {
      issues.push({ field: "updated", message: "must be a YYYY-MM-DD date string" });
    } else {
      const parsed = new Date(`${updated}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== updated) {
        issues.push({ field: "updated", message: `is not a real calendar date: ${updated}` });
      }
    }
  }

  const lang = data["lang"];
  if (lang !== undefined && lang !== null) {
    if (typeof lang !== "string" || !LANGUAGE_TAG_PATTERN.test(lang)) {
      issues.push({ field: "lang", message: 'must be a language tag such as "en" or "ar"' });
    }
  }

  const dir = data["dir"];
  if (dir !== undefined && dir !== null) {
    if (dir !== "ltr" && dir !== "rtl") {
      issues.push({ field: "dir", message: 'must be "ltr" or "rtl"' });
    }
  }

  for (const key of Object.keys(data)) {
    if (!(FRONTMATTER_KEYS as readonly string[]).includes(key)) {
      issues.push({
        field: key,
        message:
          "unknown field; allowed fields are title, description, order, tags, draft, updated, lang, dir",
      });
    }
  }

  return issues;
}
