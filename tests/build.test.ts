import { describe, expect, test } from "bun:test";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildSite } from "../src/build.ts";
import { loadProject, SteleError } from "../src/project.ts";
import { doc, makeProject } from "./helpers.ts";

async function buildFrom(root: string, out: string, siteTitle?: string) {
  const project = await loadProject({ srcDir: join(root, "docs"), displayRoot: "docs" });
  return buildSite(project, { outDir: out, ...(siteTitle ? { siteTitle } : {}) });
}

async function listFiles(directory: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(join(directory, prefix), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const relPath = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) files.push(...(await listFiles(directory, relPath)));
    else files.push(relPath);
  }
  return files.sort();
}

async function snapshot(directory: string): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  for (const file of await listFiles(directory)) {
    const content = await readFile(join(directory, file));
    result.set(file, Buffer.from(content).toString("base64"));
  }
  return result;
}

const pages = {
  "index.md": doc("Home", "Read [install](guide/install.md) and see the [logo](assets/logo.txt)."),
  "guide/install.md": doc(
    "Install",
    "## Configure\n\nUse the API.\n\n## Verify\n\n```ts\nconst config = loadConfig();\n```\n\n[Home](../index.md#home)",
  ),
  "assets/logo.txt": "logo\n",
  "stele.contract.json": '{"version":1}',
};

const localePages = {
  "index.md": doc("Home", "Read the [guide](guide/install.md).\n\n```ts\nconst home = true;\n```"),
  "guide/install.md": doc("Install", "English page.\n\n```ts\nconst install = true;\n```"),
  "ar/index.md": doc("الصفحة الرئيسية", "اقرأ [الدليل](guide/install.md).\n\n```ts\nconst home = true;\n```", "lang: ar\ndir: rtl\n"),
  "ar/guide/install.md": doc("التثبيت", "صفحة عربية.\n\n```bash\nstele build\n```", "lang: ar\ndir: rtl\n"),
};

describe("site build", () => {
  test("writes HTML, assets, and a search index", async () => {
    const root = await makeProject({ docs: pages });
    const out = join(root, "dist");
    const result = await buildFrom(root, out, "Docs");
    expect(result.pages).toBe(2);
    expect(result.files).toContain("index.html");
    expect(result.files).toContain("guide/install.html");
    expect(result.files).toContain("assets/logo.txt");
    expect(result.files).toContain("_stele/style.css");
    expect(result.files).toContain("_stele/search-index.json");
    expect(result.files).not.toContain("stele.contract.json");

    const install = await readFile(join(out, "guide/install.html"), "utf8");
    expect(install).toContain('<a href="../index.html#home">Home</a>');
    expect(install).toContain('<nav class="toc"');
    expect(install).toContain('<span class="tok-kw">const</span>');
    expect(install).toContain('<h2 id="configure">');
    expect(install).toContain('<title>Install · Docs</title>');

    const index = await readFile(join(out, "_stele/search-index.json"), "utf8");
    const parsed = JSON.parse(index) as { pages: { path: string; headings: string[]; text: string }[] };
    expect(parsed.pages.map((page) => page.path)).toEqual(["guide/install.html", "index.html"]);
    expect(parsed.pages[0]?.headings).toContain("Configure");
    expect(parsed.pages[0]?.text).toContain("Use the API.");
  });

  test("renders the title once and the nav marks the active page", async () => {
    const root = await makeProject({ docs: pages });
    const out = join(root, "dist");
    await buildFrom(root, out);
    const install = await readFile(join(out, "guide/install.html"), "utf8");
    expect(install.match(/<h1>/g)).toHaveLength(1);
    expect(install).toContain('class="nav-link active" href="install.html" aria-current="page"');
  });

  test("sets lang and dir on <html> from frontmatter, defaulting to en/ltr", async () => {
    const root = await makeProject({ docs: localePages });
    const out = join(root, "dist");
    await buildFrom(root, out);

    const english = await readFile(join(out, "guide/install.html"), "utf8");
    expect(english).toContain('<!doctype html>\n<html lang="en" dir="ltr">');

    const arabic = await readFile(join(out, "ar/guide/install.html"), "utf8");
    expect(arabic).toContain('<!doctype html>\n<html lang="ar" dir="rtl">');
    expect(arabic).not.toContain('lang="en"');
  });

  test("keeps fenced code blocks left-to-right on a right-to-left page", async () => {
    const root = await makeProject({ docs: localePages });
    const out = join(root, "dist");
    await buildFrom(root, out);

    const arabic = await readFile(join(out, "ar/guide/install.html"), "utf8");
    expect(arabic).toContain('<pre class="code"><code class="language-bash">');
    expect(arabic).not.toContain('<pre class="code" dir="rtl"');

    const css = await readFile(join(out, "_stele/style.css"), "utf8");
    expect(css).toMatch(/pre\.code[^{}]*\{[^}]*direction:\s*ltr/);
    expect(css).toMatch(/pre\.code[^{}]*\{[^}]*text-align:\s*left/);
  });

  test("writes a nested section index as <section>/index.html", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "Read the [guide](guide/index.md) or jump to [install](guide/install.md)."),
        "guide/index.md": doc("Guide", "Landing page for the guide section."),
        "guide/install.md": doc("Install", "Back to the [guide](index.md)."),
      },
    });
    const out = join(root, "dist");
    const result = await buildFrom(root, out);
    expect(result.files).toContain("guide/index.html");
    expect(result.files).not.toContain("guideindex.html");
    const guideIndex = await readFile(join(out, "guide/index.html"), "utf8");
    expect(guideIndex).toContain('href="install.html"');
    const install = await readFile(join(out, "guide/install.html"), "utf8");
    expect(install).toContain('href="index.html"');
  });

  test("two builds of the same input are byte-identical", async () => {
    const root = await makeProject({ docs: pages });
    await buildFrom(root, join(root, "dist-a"));
    await buildFrom(root, join(root, "dist-b"));
    const first = await snapshot(join(root, "dist-a"));
    const second = await snapshot(join(root, "dist-b"));
    expect([...first.keys()]).toEqual([...second.keys()]);
    for (const [file, hash] of first) expect(second.get(file)).toBe(hash);
  });

  test("a rebuild removes stale outputs but leaves foreign files alone", async () => {
    const root = await makeProject({ docs: { ...pages, "guide/extra.md": doc("Extra", "Temporary page.") } });
    const out = join(root, "dist");
    await buildFrom(root, out);
    expect(await listFiles(out)).toContain("guide/extra.html");

    await writeFile(join(out, "handwritten.txt"), "keep me\n", "utf8");
    await rename(join(root, "docs", "guide", "extra.md"), join(root, "extra.md.removed"));
    await buildFrom(root, out);

    const files = await listFiles(out);
    expect(files).not.toContain("guide/extra.html");
    expect(files).toContain("handwritten.txt");
    const manifest = JSON.parse(await readFile(join(out, ".stele-manifest.json"), "utf8")) as { files: string[] };
    expect(manifest.files).not.toContain("guide/extra.html");
  });

  test("refuses to overwrite a page with an asset of the same name", async () => {
    const root = await makeProject({
      docs: {
        "index.md": doc("Home", "Text."),
        "index.html": "an asset that collides",
      },
    });
    const project = await loadProject({ srcDir: join(root, "docs"), displayRoot: "docs" });
    await expect(buildSite(project, { outDir: join(root, "dist") })).rejects.toBeInstanceOf(SteleError);
  });

  test("empty docs sets are rejected", async () => {
    const root = await makeProject({ docs: {} });
    await mkdir(join(root, "docs"), { recursive: true });
    const project = await loadProject({ srcDir: join(root, "docs"), displayRoot: "docs" });
    await expect(buildSite(project, { outDir: join(root, "dist") })).rejects.toBeInstanceOf(SteleError);
  });
});
