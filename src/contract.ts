import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { DiagnosticBag, type Diagnostic } from "./diag.ts";
import { normalizeRelPath } from "./paths.ts";

export interface RequiredPage {
  path: string;
  description?: string;
}

export interface RequiredHeading {
  page: string;
  heading: string;
  depth?: number;
}

export interface RequiredCommand {
  command: string;
  page?: string;
}

export interface RequiredCodeBlock {
  page: string;
  language: string;
  contains: string[];
  minCount: number;
  title?: string;
}

export interface OpenApiContract {
  file: string;
  requireDocumentedRoutes: boolean;
  requireRoutesInSpec: boolean;
}

export interface Contract {
  version: 1;
  requiredPages: RequiredPage[];
  requiredHeadings: RequiredHeading[];
  requiredCommands: RequiredCommand[];
  codeBlocks: RequiredCodeBlock[];
  openapi?: OpenApiContract;
  /** Absolute path of the loaded contract file. */
  path: string;
  /** Directory used to resolve relative paths inside the contract. */
  dir: string;
}

export interface ContractLoadResult {
  contract: Contract | null;
  diagnostics: Diagnostic[];
}

export async function loadContract(path: string, displayPath: string): Promise<ContractLoadResult> {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch {
    return {
      contract: null,
      diagnostics: [
        {
          severity: "error",
          code: "contract-missing",
          file: displayPath,
          message: `contract file not found: ${path}`,
        },
      ],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      contract: null,
      diagnostics: [
        {
          severity: "error",
          code: "contract-invalid",
          file: displayPath,
          message: `invalid JSON: ${(error as Error).message}`,
        },
      ],
    };
  }

  const bag = new DiagnosticBag();
  const contract = validateContract(parsed, path, displayPath, bag);
  return { contract, diagnostics: bag.sorted() };
}

export function validateContract(value: unknown, path: string, displayPath: string, bag: DiagnosticBag): Contract | null {
  if (!isObject(value)) {
    bag.error("contract-invalid", displayPath, undefined, "contract root must be a JSON object");
    return null;
  }

  if (value["version"] !== 1) {
    bag.error("contract-invalid", displayPath, undefined, 'contract must declare "version": 1');
    return null;
  }

  const requiredPages = readPages(value["requiredPages"], displayPath, bag);
  const requiredHeadings = readHeadings(value["requiredHeadings"], displayPath, bag);
  const requiredCommands = readCommands(value["requiredCommands"], displayPath, bag);
  const codeBlocks = readCodeBlocks(value["codeBlocks"], displayPath, bag);
  const openapi = readOpenApi(value["openapi"], displayPath, bag);

  const known = new Set(["version", "requiredPages", "requiredHeadings", "requiredCommands", "codeBlocks", "openapi"]);
  for (const key of Object.keys(value)) {
    if (!known.has(key)) bag.warn("contract-unknown-key", displayPath, undefined, `unknown contract key "${key}"`);
  }

  return {
    version: 1,
    requiredPages,
    requiredHeadings,
    requiredCommands,
    codeBlocks,
    ...(openapi ? { openapi } : {}),
    path,
    dir: dirname(path),
  };
}

function readPages(value: unknown, file: string, bag: DiagnosticBag): RequiredPage[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    bag.error("contract-invalid", file, undefined, "requiredPages must be an array");
    return [];
  }
  const pages: RequiredPage[] = [];
  value.forEach((entry, index) => {
    if (typeof entry === "string") {
      const path = normalizeContractPath(entry);
      if (!path) {
        bag.error("contract-invalid", file, undefined, `requiredPages[${index}]: path must be docs-relative without ".."`);
        return;
      }
      pages.push({ path });
      return;
    }
    if (!isObject(entry) || typeof entry["path"] !== "string") {
      bag.error("contract-invalid", file, undefined, `requiredPages[${index}]: expected a string or { path }`);
      return;
    }
    const path = normalizeContractPath(entry["path"]);
    if (!path) {
      bag.error("contract-invalid", file, undefined, `requiredPages[${index}]: path must be docs-relative without ".."`);
      return;
    }
    const description = entry["description"];
    if (description !== undefined && typeof description !== "string") {
      bag.error("contract-invalid", file, undefined, `requiredPages[${index}].description must be a string`);
      return;
    }
    pages.push({ path, ...(typeof description === "string" ? { description } : {}) });
  });
  return pages;
}

function readHeadings(value: unknown, file: string, bag: DiagnosticBag): RequiredHeading[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    bag.error("contract-invalid", file, undefined, "requiredHeadings must be an array");
    return [];
  }
  const headings: RequiredHeading[] = [];
  value.forEach((entry, index) => {
    if (!isObject(entry)) {
      bag.error("contract-invalid", file, undefined, `requiredHeadings[${index}]: expected an object`);
      return;
    }
    const page = typeof entry["page"] === "string" ? normalizeContractPath(entry["page"]) : null;
    const heading = typeof entry["heading"] === "string" ? entry["heading"].trim() : "";
    const depth = entry["depth"];
    if (!page) {
      bag.error("contract-invalid", file, undefined, `requiredHeadings[${index}].page must be a docs-relative path`);
      return;
    }
    if (heading === "") {
      bag.error("contract-invalid", file, undefined, `requiredHeadings[${index}].heading must be a non-empty string`);
      return;
    }
    if (depth !== undefined && (typeof depth !== "number" || !Number.isInteger(depth) || depth < 1 || depth > 6)) {
      bag.error("contract-invalid", file, undefined, `requiredHeadings[${index}].depth must be an integer 1-6`);
      return;
    }
    headings.push({ page, heading, ...(typeof depth === "number" ? { depth } : {}) });
  });
  return headings;
}

function readCommands(value: unknown, file: string, bag: DiagnosticBag): RequiredCommand[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    bag.error("contract-invalid", file, undefined, "requiredCommands must be an array");
    return [];
  }
  const commands: RequiredCommand[] = [];
  value.forEach((entry, index) => {
    if (!isObject(entry) || typeof entry["command"] !== "string" || entry["command"].trim() === "") {
      bag.error("contract-invalid", file, undefined, `requiredCommands[${index}]: expected { command: string, page?: string }`);
      return;
    }
    let page: string | undefined;
    if (entry["page"] !== undefined) {
      if (typeof entry["page"] !== "string") {
        bag.error("contract-invalid", file, undefined, `requiredCommands[${index}].page must be a string`);
        return;
      }
      const normalized = normalizeContractPath(entry["page"]);
      if (!normalized) {
        bag.error("contract-invalid", file, undefined, `requiredCommands[${index}].page must be docs-relative`);
        return;
      }
      page = normalized;
    }
    commands.push({ command: entry["command"], ...(page ? { page } : {}) });
  });
  return commands;
}

function readCodeBlocks(value: unknown, file: string, bag: DiagnosticBag): RequiredCodeBlock[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    bag.error("contract-invalid", file, undefined, "codeBlocks must be an array");
    return [];
  }
  const blocks: RequiredCodeBlock[] = [];
  value.forEach((entry, index) => {
    if (!isObject(entry)) {
      bag.error("contract-invalid", file, undefined, `codeBlocks[${index}]: expected an object`);
      return;
    }
    const page = typeof entry["page"] === "string" ? normalizeContractPath(entry["page"]) : null;
    const language = typeof entry["language"] === "string" ? entry["language"].trim().toLowerCase() : "";
    if (!page) {
      bag.error("contract-invalid", file, undefined, `codeBlocks[${index}].page must be a docs-relative path`);
      return;
    }
    if (language === "") {
      bag.error("contract-invalid", file, undefined, `codeBlocks[${index}].language must be a non-empty string`);
      return;
    }
    const containsValue = entry["contains"];
    if (containsValue !== undefined && (!Array.isArray(containsValue) || containsValue.some((item) => typeof item !== "string" || item === ""))) {
      bag.error("contract-invalid", file, undefined, `codeBlocks[${index}].contains must be an array of non-empty strings`);
      return;
    }
    const minCount = entry["minCount"] ?? 1;
    if (typeof minCount !== "number" || !Number.isInteger(minCount) || minCount < 1) {
      bag.error("contract-invalid", file, undefined, `codeBlocks[${index}].minCount must be a positive integer`);
      return;
    }
    const title = entry["title"];
    if (title !== undefined && typeof title !== "string") {
      bag.error("contract-invalid", file, undefined, `codeBlocks[${index}].title must be a string`);
      return;
    }
    blocks.push({
      page,
      language,
      contains: Array.isArray(containsValue) ? (containsValue as string[]) : [],
      minCount,
      ...(typeof title === "string" ? { title } : {}),
    });
  });
  return blocks;
}

function readOpenApi(value: unknown, file: string, bag: DiagnosticBag): OpenApiContract | undefined {
  if (value === undefined) return undefined;
  if (!isObject(value) || typeof value["file"] !== "string" || value["file"].trim() === "") {
    bag.error("contract-invalid", file, undefined, 'openapi must be an object with a "file" string');
    return undefined;
  }
  const requireDocumentedRoutes = value["requireDocumentedRoutes"] ?? true;
  const requireRoutesInSpec = value["requireRoutesInSpec"] ?? true;
  if (typeof requireDocumentedRoutes !== "boolean" || typeof requireRoutesInSpec !== "boolean") {
    bag.error("contract-invalid", file, undefined, "openapi flags must be booleans");
    return undefined;
  }
  return { file: value["file"], requireDocumentedRoutes, requireRoutesInSpec };
}

function normalizeContractPath(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.startsWith("/")) return null;
  const normalized = normalizeRelPath(trimmed);
  if (normalized === null || normalized === "") return null;
  return normalized;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
