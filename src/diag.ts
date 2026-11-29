export type Severity = "error" | "warning";

export interface Diagnostic {
  severity: Severity;
  /** Stable machine-readable code, e.g. "broken-link". */
  code: string;
  /** Path relative to the working directory, or the file the diagnostic is about. */
  file: string;
  line?: number;
  column?: number;
  message: string;
  hint?: string;
}

export interface DiagnosticCounts {
  errors: number;
  warnings: number;
}

export class DiagnosticBag {
  readonly items: Diagnostic[] = [];

  error(code: string, file: string, line: number | undefined, message: string, hint?: string): void {
    this.push({ severity: "error", code, file, line, message, hint });
  }

  warn(code: string, file: string, line: number | undefined, message: string, hint?: string): void {
    this.push({ severity: "warning", code, file, line, message, hint });
  }

  add(diagnostic: Diagnostic): void {
    this.push(diagnostic);
  }

  addAll(diagnostics: readonly Diagnostic[]): void {
    for (const diagnostic of diagnostics) this.push(diagnostic);
  }

  private push(diagnostic: Diagnostic): void {
    const item: Diagnostic = { ...diagnostic };
    if (item.line === undefined) delete item.line;
    this.items.push(item);
  }

  get counts(): DiagnosticCounts {
    let errors = 0;
    let warnings = 0;
    for (const item of this.items) {
      if (item.severity === "error") errors += 1;
      else warnings += 1;
    }
    return { errors, warnings };
  }

  get hasErrors(): boolean {
    return this.items.some((item) => item.severity === "error");
  }

  /** Sorted, de-duplicated copy: deterministic output regardless of check order. */
  sorted(): Diagnostic[] {
    const seen = new Set<string>();
    const unique: Diagnostic[] = [];
    for (const item of this.items) {
      const key = [item.file, item.line ?? 0, item.column ?? 0, item.code, item.message].join("\u0000");
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(item);
    }
    return unique.sort((a, b) => {
      if (a.file !== b.file) return a.file < b.file ? -1 : 1;
      const lineA = a.line ?? 0;
      const lineB = b.line ?? 0;
      if (lineA !== lineB) return lineA - lineB;
      if (a.code !== b.code) return a.code < b.code ? -1 : 1;
      return a.message < b.message ? -1 : a.message > b.message ? 1 : 0;
    });
  }
}

export function formatDiagnostic(diagnostic: Diagnostic): string {
  const location = diagnostic.line === undefined ? diagnostic.file : `${diagnostic.file}:${diagnostic.line}`;
  const head = `${location} ${diagnostic.severity}[${diagnostic.code}] ${diagnostic.message}`;
  return diagnostic.hint ? `${head}\n  hint: ${diagnostic.hint}` : head;
}

export interface SummaryInput {
  pages: number;
  links: number;
  contracts?: number;
  diagnostics: readonly Diagnostic[];
}

export function formatSummary(input: SummaryInput): string {
  let errors = 0;
  let warnings = 0;
  for (const item of input.diagnostics) {
    if (item.severity === "error") errors += 1;
    else warnings += 1;
  }
  const parts = [
    `${input.pages} page${input.pages === 1 ? "" : "s"}`,
    `${input.links} link${input.links === 1 ? "" : "s"}`,
  ];
  if (input.contracts !== undefined) parts.push(`${input.contracts} contract check${input.contracts === 1 ? "" : "s"}`);
  parts.push(`${errors} error${errors === 1 ? "" : "s"}`);
  parts.push(`${warnings} warning${warnings === 1 ? "" : "s"}`);
  return parts.join(", ");
}
