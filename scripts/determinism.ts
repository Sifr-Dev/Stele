#!/usr/bin/env bun
/**
 * Builds the same docs twice into fresh temporary directories and fails when
 * any generated file differs. This is the determinism claim, checked rather
 * than asserted.
 */
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const repoRoot = join(import.meta.dir, "..");
const cli = join(repoRoot, "src", "cli.ts");

async function build(outDir: string): Promise<void> {
  const proc = Bun.spawn(
    [
      process.execPath,
      cli,
      "build",
      "--src",
      "fixtures/docs",
      "--contract",
      "fixtures/docs/stele.contract.json",
      "--out",
      outDir,
      "--quiet",
    ],
    { cwd: repoRoot, stdout: "pipe", stderr: "pipe" },
  );
  const [code, stderr] = await Promise.all([proc.exited, new Response(proc.stderr).text()]);
  if (code !== 0) {
    throw new Error(`build exited ${code}\n${stderr}`);
  }
}

async function walk(root: string, prefix = ""): Promise<string[]> {
  const entries = await readdir(join(root, prefix), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const rel = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) files.push(...(await walk(root, rel)));
    else files.push(rel);
  }
  return files.sort();
}

const first = await mkdtemp(join(tmpdir(), "stele-determinism-a-"));
const second = await mkdtemp(join(tmpdir(), "stele-determinism-b-"));

try {
  await build(first);
  await build(second);

  const filesA = await walk(first);
  const filesB = await walk(second);
  const onlyA = filesA.filter((file) => !filesB.includes(file));
  const onlyB = filesB.filter((file) => !filesA.includes(file));
  const changed: string[] = [];

  for (const file of filesA) {
    if (!filesB.includes(file)) continue;
    const [a, b] = await Promise.all([readFile(join(first, file)), readFile(join(second, file))]);
    if (!a.equals(b)) changed.push(file);
  }

  if (onlyA.length > 0 || onlyB.length > 0 || changed.length > 0) {
    process.stderr.write("stele determinism: FAILED\n");
    for (const file of onlyA) process.stderr.write(`  only in first build: ${file}\n`);
    for (const file of onlyB) process.stderr.write(`  only in second build: ${file}\n`);
    for (const file of changed) process.stderr.write(`  differs: ${file}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`stele determinism: ok — ${filesA.length} files byte-identical across two builds\n`);
  }
} finally {
  await Promise.all([rm(first, { recursive: true, force: true }), rm(second, { recursive: true, force: true })]);
}

