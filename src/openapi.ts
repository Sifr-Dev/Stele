import { readFile } from "node:fs/promises";
import type { Diagnostic } from "./diag.ts";

export const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head", "options", "trace"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export interface OpenApiRoute {
  method: HttpMethod;
  path: string;
}

export interface OpenApiInspection {
  ok: boolean;
  routes: OpenApiRoute[];
  diagnostics: Diagnostic[];
  title?: string;
}

export interface LoadedOpenApi extends OpenApiInspection {
  file: string;
}

export interface OpenApiLoadResult {
  spec: LoadedOpenApi | null;
}

export async function loadOpenApi(file: string, displayPath: string): Promise<OpenApiLoadResult> {
  let raw: string;
  try {
    raw = await readFile(file, "utf8");
  } catch {
    return {
      spec: {
        ok: false,
        file,
        routes: [],
        diagnostics: [
          {
            severity: "error",
            code: "openapi-missing",
            file: displayPath,
            message: `OpenAPI document not found: ${file}`,
          },
        ],
      },
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      spec: {
        ok: false,
        file,
        routes: [],
        diagnostics: [
          {
            severity: "error",
            code: "openapi-invalid",
            file: displayPath,
            message: `invalid JSON: ${(error as Error).message}`,
          },
        ],
      },
    };
  }

  const inspection = inspectOpenApi(parsed, displayPath);
  return { spec: { ...inspection, file } };
}

export function inspectOpenApi(value: unknown, file: string): OpenApiInspection {
  const diagnostics: Diagnostic[] = [];
  const routes: OpenApiRoute[] = [];
  const error = (message: string, code = "openapi-invalid"): void => {
    diagnostics.push({ severity: "error", code, file, message });
  };

  if (!isObject(value)) {
    error("document root must be an object");
    return { ok: false, routes, diagnostics };
  }

  const version = value["openapi"];
  if (typeof version !== "string" || !/^3\.\d+\.\d+$/.test(version)) {
    error('"openapi" must be a 3.x.y version string');
  }

  const info = value["info"];
  if (!isObject(info)) {
    error('"info" object is required');
  } else {
    if (typeof info["title"] !== "string" || info["title"].trim() === "") error('"info.title" is required');
    if (typeof info["version"] !== "string" || info["version"].trim() === "") error('"info.version" is required');
  }

  const paths = value["paths"];
  if (!isObject(paths)) {
    error('"paths" object is required');
    return { ok: false, routes, diagnostics };
  }

  const operationIds = new Map<string, string>();

  for (const [routePath, pathItem] of Object.entries(paths)) {
    if (!routePath.startsWith("/")) {
      error(`path "${routePath}" must start with "/"`);
      continue;
    }
    if (!isObject(pathItem)) {
      error(`path item "${routePath}" must be an object`);
      continue;
    }

    const pathLevelParameters = readParameters(pathItem["parameters"], `paths.${routePath}.parameters`, error);
    const templateParameters = [...routePath.matchAll(/\{([^}/]+)\}/g)].map((match) => match[1] ?? "");

    for (const key of Object.keys(pathItem)) {
      if (HTTP_METHODS.includes(key as HttpMethod)) continue;
      if (["parameters", "summary", "description", "servers", "$ref"].includes(key)) continue;
      error(`path item "${routePath}" has unsupported key "${key}"`);
    }

    for (const method of HTTP_METHODS) {
      const operation = pathItem[method];
      if (operation === undefined) continue;
      const pointer = `paths.${routePath}.${method}`;
      if (!isObject(operation)) {
        error(`operation ${pointer} must be an object`);
        continue;
      }
      const responses = operation["responses"];
      if (!isObject(responses) || Object.keys(responses).length === 0) {
        error(`operation ${pointer} must declare at least one response`);
      }
      const operationParameters = readParameters(operation["parameters"], `${pointer}.parameters`, error);
      checkPathParameters(templateParameters, [...pathLevelParameters, ...operationParameters], pointer, error);

      const operationId = operation["operationId"];
      if (operationId !== undefined) {
        if (typeof operationId !== "string" || operationId.trim() === "") {
          error(`operation ${pointer} has an invalid operationId`);
        } else if (operationIds.has(operationId)) {
          error(`duplicate operationId "${operationId}" (also used by ${operationIds.get(operationId)})`);
        } else {
          operationIds.set(operationId, pointer);
        }
      }

      const tags = operation["tags"];
      if (tags !== undefined && (!Array.isArray(tags) || tags.some((tag) => typeof tag !== "string"))) {
        error(`operation ${pointer} has invalid tags`);
      }

      routes.push({ method: method as HttpMethod, path: routePath });
    }
  }

  return {
    ok: diagnostics.length === 0,
    routes,
    diagnostics,
    ...(isObject(info) && typeof info["title"] === "string" ? { title: info["title"] } : {}),
  };
}

interface ParameterInfo {
  name: string;
  in: string;
  required: boolean;
}

function readParameters(
  value: unknown,
  pointer: string,
  error: (message: string) => void,
): ParameterInfo[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    error(`${pointer} must be an array`);
    return [];
  }
  const parameters: ParameterInfo[] = [];
  for (const [index, entry] of value.entries()) {
    if (!isObject(entry)) {
      error(`${pointer}[${index}] must be an object`);
      continue;
    }
    if (typeof entry["name"] !== "string" || entry["name"] === "") {
      error(`${pointer}[${index}].name must be a non-empty string`);
      continue;
    }
    if (typeof entry["in"] !== "string") {
      error(`${pointer}[${index}].in must be a string`);
      continue;
    }
    const required = entry["required"] === true;
    parameters.push({ name: entry["name"], in: entry["in"], required });
  }
  return parameters;
}

function checkPathParameters(
  template: string[],
  parameters: ParameterInfo[],
  pointer: string,
  error: (message: string) => void,
): void {
  const declared = new Map(parameters.filter((parameter) => parameter.in === "path").map((parameter) => [parameter.name, parameter]));
  for (const name of template) {
    const parameter = declared.get(name);
    if (!parameter) {
      error(`operation ${pointer} path parameter "{${name}}" is not declared`);
    } else if (!parameter.required) {
      error(`operation ${pointer} path parameter "{${name}}" must be required: true`);
    }
  }
  for (const parameter of declared.values()) {
    if (!template.includes(parameter.name)) {
      error(`operation ${pointer} declares path parameter "${parameter.name}" that is not in the path template`);
    }
  }
}

interface DocumentedRoute {
  method: string;
  path: string;
  file: string;
  line: number;
}

const ROUTE_PATTERN = new RegExp(`^(${HTTP_METHODS.map((method) => method.toUpperCase()).join("|")})\\s+(/\\S*)$`);

/** Reads the first non-empty line of an `http` fence as `METHOD /path`. */
export function parseDocumentedRoute(code: string): { method: string; path: string } | null {
  for (const rawLine of code.split("\n")) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;
    const match = ROUTE_PATTERN.exec(line);
    if (!match) return null;
    const path = (match[2] ?? "").replace(/[?#].*$/, "").replace(/\/$/, "");
    return { method: (match[1] ?? "").toLowerCase(), path: path === "" ? "/" : path };
  }
  return null;
}

export function documentedRoutes(pages: readonly { relPath: string; codeBlocks: readonly { lang: string; code: string; line: number }[] }[]): DocumentedRoute[] {
  const routes: DocumentedRoute[] = [];
  for (const page of pages) {
    for (const block of page.codeBlocks) {
      if (block.lang !== "http") continue;
      const route = parseDocumentedRoute(block.code);
      if (route) routes.push({ ...route, file: page.relPath, line: block.line });
    }
  }
  return routes;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
