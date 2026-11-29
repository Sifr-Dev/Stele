/**
 * Small syntax highlighter with no runtime dependencies. It is not a parser;
 * it is a tokenizer with explicit rules per language, which is enough to colour
 * docs code samples consistently and deterministically.
 */

export type TokenKind =
  | "text"
  | "com"
  | "str"
  | "num"
  | "kw"
  | "key"
  | "fn"
  | "attr"
  | "met"
  | "var"
  | "punc"
  | "add"
  | "del";

export interface Token {
  kind: TokenKind;
  text: string;
}

interface Rule {
  kind: TokenKind;
  pattern: RegExp;
}

export const LANGUAGE_ALIASES: Record<string, string> = {
  text: "text",
  plain: "text",
  plaintext: "text",
  txt: "text",
  console: "console",
  bash: "shell",
  sh: "shell",
  shell: "shell",
  zsh: "shell",
  json: "json",
  jsonc: "json",
  ts: "ts",
  typescript: "ts",
  tsx: "ts",
  js: "js",
  javascript: "js",
  jsx: "js",
  mjs: "js",
  http: "http",
  yaml: "yaml",
  yml: "yaml",
  diff: "diff",
  patch: "diff",
  sql: "sql",
  toml: "toml",
  md: "text",
  markdown: "text",
};

export const KNOWN_LANGUAGES = new Set(Object.keys(LANGUAGE_ALIASES));

export function normalizeLanguage(language: string): string | null {
  const key = language.trim().toLowerCase();
  return LANGUAGE_ALIASES[key] ?? null;
}

const TS_KEYWORDS = new Set([
  "abstract", "as", "async", "await", "break", "case", "catch", "class", "const", "continue", "declare",
  "default", "delete", "do", "else", "enum", "export", "extends", "false", "finally", "for", "from",
  "function", "if", "implements", "import", "in", "instanceof", "interface", "keyof", "let", "namespace",
  "new", "null", "of", "private", "protected", "public", "readonly", "return", "satisfies", "static",
  "super", "switch", "this", "throw", "true", "try", "type", "typeof", "undefined", "var", "void",
  "while", "yield",
]);

const JS_KEYWORDS = new Set([
  "async", "await", "break", "case", "catch", "class", "const", "continue", "debugger", "default",
  "delete", "do", "else", "export", "extends", "false", "finally", "for", "from", "function", "if",
  "import", "in", "instanceof", "let", "new", "null", "of", "return", "static", "super", "switch",
  "this", "throw", "true", "try", "typeof", "undefined", "var", "void", "while", "yield",
]);

const SHELL_KEYWORDS = new Set([
  "if", "then", "else", "elif", "fi", "for", "in", "do", "done", "while", "case", "esac", "function",
  "return", "exit", "export", "local", "readonly", "set", "unset", "source", "alias", "echo",
]);

const SQL_KEYWORDS = new Set([
  "select", "from", "where", "insert", "into", "values", "update", "set", "delete", "create", "table",
  "index", "alter", "drop", "join", "left", "right", "inner", "outer", "on", "group", "by", "order",
  "having", "limit", "offset", "and", "or", "not", "null", "as", "distinct", "primary", "key",
  "foreign", "references", "default", "union", "all", "exists", "returning", "with",
]);

const RULES: Record<string, Rule[]> = {
  text: [],
  json: [
    { kind: "com", pattern: /\/\/[^\n]*/y },
    { kind: "com", pattern: /\/\*[\s\S]*?\*\//y },
    { kind: "key", pattern: /"(?:[^"\\]|\\.)*"(?=\s*:)/y },
    { kind: "str", pattern: /"(?:[^"\\]|\\.)*"/y },
    { kind: "num", pattern: /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y },
    { kind: "kw", pattern: /(?:true|false|null)\b/y },
    { kind: "punc", pattern: /[{}[\],:]/y },
  ],
  ts: [
    { kind: "com", pattern: /\/\/[^\n]*/y },
    { kind: "com", pattern: /\/\*[\s\S]*?\*\//y },
    { kind: "str", pattern: /`(?:[^`\\]|\\.)*`/y },
    { kind: "str", pattern: /"(?:[^"\\\n]|\\.)*"/y },
    { kind: "str", pattern: /'(?:[^'\\\n]|\\.)*'/y },
    { kind: "num", pattern: /\b(?:0[xX][0-9a-fA-F]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/y },
    { kind: "fn", pattern: /[A-Za-z_$][\w$]*(?=\s*\()/y },
    { kind: "attr", pattern: /@[A-Za-z_$][\w$]*/y },
    { kind: "punc", pattern: /[{}()[\];,.:=+\-*/%<>!&|?^~]/y },
    { kind: "text", pattern: /[A-Za-z_$][\w$]*/y },
  ],
  js: [
    { kind: "com", pattern: /\/\/[^\n]*/y },
    { kind: "com", pattern: /\/\*[\s\S]*?\*\//y },
    { kind: "str", pattern: /`(?:[^`\\]|\\.)*`/y },
    { kind: "str", pattern: /"(?:[^"\\\n]|\\.)*"/y },
    { kind: "str", pattern: /'(?:[^'\\\n]|\\.)*'/y },
    { kind: "num", pattern: /\b(?:0[xX][0-9a-fA-F]+|\d[\d_]*(?:\.\d+)?)\b/y },
    { kind: "fn", pattern: /[A-Za-z_$][\w$]*(?=\s*\()/y },
    { kind: "punc", pattern: /[{}()[\];,.:=+\-*/%<>!&|?^~]/y },
    { kind: "text", pattern: /[A-Za-z_$][\w$]*/y },
  ],
  shell: [
    { kind: "com", pattern: /#[^\n]*/y },
    { kind: "str", pattern: /"(?:[^"\\$]|\\.|\$(?:[A-Za-z_][\w]*|\{[^}]*\}))*"/y },
    { kind: "str", pattern: /'[^']*'/y },
    { kind: "var", pattern: /\$(?:\{[^}]*\}|[A-Za-z_][\w]*|[0-9@*?#$!])/y },
    { kind: "attr", pattern: /(?<=\s)--?[A-Za-z][\w-]*/y },
    { kind: "num", pattern: /\b\d+\b/y },
    { kind: "punc", pattern: /[|&;<>(){}[\]]/y },
    { kind: "text", pattern: /[A-Za-z_][\w-]*/y },
  ],
  console: [
    { kind: "com", pattern: /#[^\n]*/y },
    { kind: "str", pattern: /"(?:[^"\\]|\\.)*"/y },
    { kind: "str", pattern: /'[^']*'/y },
    { kind: "var", pattern: /\$(?:\{[^}]*\}|[A-Za-z_][\w]*)/y },
    { kind: "attr", pattern: /(?<=\s)--?[A-Za-z][\w-]*/y },
    { kind: "num", pattern: /\b\d+\b/y },
    { kind: "punc", pattern: /[|&;<>(){}[\]]/y },
    { kind: "text", pattern: /[A-Za-z_][\w-]*/y },
  ],
  http: [
    { kind: "com", pattern: /#[^\n]*/y },
    { kind: "kw", pattern: /\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE)\b/y },
    { kind: "met", pattern: /HTTP\/\d(?:\.\d)?/y },
    { kind: "num", pattern: /\b[1-5]\d{2}\b/y },
    { kind: "key", pattern: /^[A-Za-z][A-Za-z0-9-]*(?=:)/my },
    { kind: "str", pattern: /"(?:[^"\\]|\\.)*"/y },
    { kind: "punc", pattern: /[{}[\],:]/y },
  ],
  yaml: [
    { kind: "com", pattern: /#[^\n]*/y },
    { kind: "key", pattern: /^[ ]*[A-Za-z0-9_.-]+(?=\s*:)/my },
    { kind: "str", pattern: /"(?:[^"\\]|\\.)*"/y },
    { kind: "str", pattern: /'[^']*'/y },
    { kind: "num", pattern: /\b\d+(?:\.\d+)?\b/y },
    { kind: "kw", pattern: /\b(?:true|false|null|yes|no)\b/y },
    { kind: "punc", pattern: /[-:[\]{},]/y },
  ],
  diff: [
    { kind: "met", pattern: /^(?:diff|index|---|\+\+\+|@@)[^\n]*/my },
    { kind: "add", pattern: /^\+[^\n]*/my },
    { kind: "del", pattern: /^-[^\n]*/my },
  ],
  toml: [
    { kind: "com", pattern: /#[^\n]*/y },
    { kind: "met", pattern: /^\s*\[[^\]\n]+\]/my },
    { kind: "key", pattern: /^\s*[A-Za-z0-9_.-]+(?=\s*=)/my },
    { kind: "str", pattern: /"(?:[^"\\]|\\.)*"/y },
    { kind: "str", pattern: /'[^']*'/y },
    { kind: "num", pattern: /\b\d+(?:\.\d+)?\b/y },
    { kind: "kw", pattern: /\b(?:true|false)\b/y },
    { kind: "punc", pattern: /[\[\]{},.=]/y },
  ],
  sql: [
    { kind: "com", pattern: /--[^\n]*/y },
    { kind: "com", pattern: /\/\*[\s\S]*?\*\//y },
    { kind: "str", pattern: /'(?:[^']|'')*'/y },
    { kind: "num", pattern: /\b\d+(?:\.\d+)?\b/y },
    { kind: "punc", pattern: /[(),;.]/y },
    { kind: "text", pattern: /[A-Za-z_][\w.]*/y },
  ],
};

const KEYWORD_SETS: Record<string, Set<string>> = {
  ts: TS_KEYWORDS,
  js: JS_KEYWORDS,
  shell: SHELL_KEYWORDS,
  console: SHELL_KEYWORDS,
  sql: SQL_KEYWORDS,
};

const PROMPT_LANGUAGES = new Set(["shell", "console"]);

export function highlight(code: string, language: string): Token[] {
  const normalized = normalizeLanguage(language);
  if (!normalized || normalized === "text") return code === "" ? [] : [{ kind: "text", text: code }];

  const rules = RULES[normalized] ?? [];
  const keywords = KEYWORD_SETS[normalized];
  const tokens: Token[] = [];
  let index = 0;
  const length = code.length;

  // Console transcripts: " $ stele build" at the start of a line is a prompt.
  const promptAt = (position: number): number => {
    if (!PROMPT_LANGUAGES.has(normalized)) return 0;
    const lineStart = position === 0 || code[position - 1] === "\n";
    if (!lineStart) return 0;
    const match = /^\$ /y;
    match.lastIndex = position;
    return match.test(code) ? 2 : 0;
  };

  while (index < length) {
    const promptWidth = promptAt(index);
    if (promptWidth > 0) {
      tokens.push({ kind: "met", text: "$ " });
      index += promptWidth;
      continue;
    }

    const char = code[index] ?? "";
    if (char === "\n" || char === " " || char === "\t") {
      let end = index;
      while (end < length && /[\s]/.test(code[end] ?? "")) end += 1;
      tokens.push({ kind: "text", text: code.slice(index, end) });
      index = end;
      continue;
    }

    let matched = false;
    for (const rule of rules) {
      rule.pattern.lastIndex = index;
      const match = rule.pattern.exec(code);
      if (!match || match[0] === "") continue;
      let kind = rule.kind;
      const text = match[0];
      if (keywords && (kind === "text" || kind === "kw") && keywords.has(text.toLowerCase())) kind = "kw";
      tokens.push({ kind, text });
      index += text.length;
      matched = true;
      break;
    }
    if (!matched) {
      tokens.push({ kind: "text", text: char });
      index += 1;
    }
  }

  return mergeTokens(tokens);
}

const KIND_ORDER: TokenKind[] = [
  "text", "punc", "kw", "key", "attr", "fn", "var", "str", "num", "com", "met", "add", "del",
];

function mergeTokens(tokens: Token[]): Token[] {
  const merged: Token[] = [];
  for (const token of tokens) {
    if (token.text === "") continue;
    const previous = merged[merged.length - 1];
    if (previous && previous.kind === token.kind) {
      previous.text += token.text;
      continue;
    }
    merged.push({ ...token });
  }
  return merged;
}

export function tokenClass(kind: TokenKind): string | null {
  if (kind === "text") return null;
  return `tok-${kind}`;
}

export { KIND_ORDER };
