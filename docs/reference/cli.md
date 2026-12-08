---
title: CLI reference
description: Commands, flags, exit codes, and observed output for the stele binary.
order: 40
tags:
  - reference
updated: 2025-10-18
---

# CLI reference

The CLI has three working commands. All flags are long-form; `-h` and `-v` are
the only short aliases. Unknown flags, unknown commands, and flags used outside
their command exit `2` without touching the filesystem.

## Synopsis

```bash title="Synopsis"
stele build [--src docs] [--out dist] [--contract file] [--title text]
stele check [--src docs] [--contract file] [--external] [--strict] [--json]
stele serve [--src docs] [--out .stele/preview] [--port 4173] [--host 127.0.0.1]
```

## Options

| Option | Commands | Default | Effect |
| --- | --- | --- | --- |
| `--src` | all | `docs` | Docs directory to load |
| `--out` | build, serve | `dist` / `.stele/preview` | Output directory |
| `--contract` | all | `stele.contract.json` if it exists | Contract file |
| `--title` | build, serve | `index.md` title | Site title in the header |
| `--no-contract` | all | off | Skip contract and OpenAPI checks |
| `--no-check` | build, serve | off | Skip checks; debugging only |
| `--exclude-drafts` | all | off | Omit pages with `draft: true` |
| `--external` | check, build, serve | off | Probe remote URLs |
| `--strict` | check, build, serve | off | Treat warnings as failures |
| `--json` | check, build | off | Machine-readable output |
| `--quiet` | check, build | off | Errors only; suppress warnings and success summaries |
| `--port` | serve | `4173` | Port; `0` picks a free port |
| `--host` | serve | `127.0.0.1` | Bind address |
| `--help`, `-h` | all | off | Print usage |
| `--version`, `-v` | all | off | Print the version |

A flag used outside its command exits `2` before any file is read. `serve` runs
checks and a full build before it starts listening. A failed check means no server
starts.

## Exit codes

| Exit | Meaning |
| --- | --- |
| `0` | Checks passed and, for build/serve, output was written |
| `1` | At least one error, or any warning under `--strict` |
| `2` | Usage error, missing docs directory, missing or unreadable contract, no pages to build, or an unexpected failure |

## Observed output

Successful check against the bundled fixture, with the contract enabled:

```console title="stele check"
$ stele check --src fixtures/docs --contract fixtures/docs/stele.contract.json
stele check: ok - 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings
```

The build prints the same summary plus the write count:

```console title="stele build"
$ stele build --src fixtures/docs --contract fixtures/docs/stele.contract.json --out dist
stele build: 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings
stele build: wrote 12 files (75.5 KiB) to dist
```

Failures are printed before the summary. The `fixtures/broken` set exists to show
failure output. It is checked without a contract so only structural failures
appear:

```text title="stele check --src fixtures/broken --no-contract"
fixtures/broken/guide/setup.md:15 error[duplicate-heading] heading "Duplicate" produces duplicate id "duplicate" (first used on line 11)
  hint: rename the heading or give it an explicit id with {#custom-id}
fixtures/broken/guide/setup.md:19 error[code-language-missing] fenced code block has no language
  hint: annotate the fence, e.g. ```bash
fixtures/broken/index.md:11 error[broken-link] cannot resolve "guide/missing.md": file not found: guide/missing.md
  hint: relative links resolve against the page directory; root-relative links start with / and are measured from the docs root
fixtures/broken/index.md:12 error[missing-anchor] page guide/setup.md has no anchor "#no-such-section"
  hint: known ids: setup, duplicate, duplicate-1
fixtures/broken/reference/notes.md:1 error[orphan-page] page is not reachable from index.md
  hint: link it from the landing page or another reachable page
fixtures/broken/reference/notes.md:5 error[frontmatter-invalid] status: unknown field; allowed fields are title, description, order, tags, draft, updated, lang, dir
stele check: failed - 3 pages, 3 links, 6 errors, 0 warnings
```

`check --json` returns `{ ok, summary, diagnostics }` with the same strings and
exit code, so CI can archive the machine-readable copy. A successful
`build --json` returns `{ ok, pages, files, bytes, outDir }`. A failed
`build --json` or an unloadable contract returns `{ ok: false, diagnostics }`.

## Determinism

Two builds of unchanged input are byte-identical, including the search index and
file order. The only generated file that changes between builds is
`.stele-manifest.json`, and only when the set of outputs changes. A rebuild
removes previously generated files that are no longer produced; it does not
delete files it did not write.

## Next steps

- [Checks](../guide/checks.md#broken-links)
- [Contracts](../guide/contracts.md#contract-file)
- [Getting started](../guide/getting-started.md#build-the-site)

