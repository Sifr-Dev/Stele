<p align="center"><img src="assets/brand/product.svg" alt="Stele" width="64" height="64"></p>

# Stele

Stele turns a folder of Markdown into a static documentation site, then refuses to
write it until the documentation agrees with itself. Internal links, anchors,
heading ids, frontmatter, code fences, a contract file and OpenAPI route coverage
are checked on every run. One failed check means no output is written.

[![CI](https://github.com/Sifr-Dev/Stele/actions/workflows/ci.yml/badge.svg)](https://github.com/Sifr-Dev/Stele/actions/workflows/ci.yml)
[![Bun](https://img.shields.io/badge/Bun-1.1%2B-black)](https://bun.sh)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**English** | [العربية](README.ar.md)

Stele is for teams that keep product documentation in the same repository as the
code and want CI to reject stale links, missing pages, undocumented API routes and
contract drift. It is a build tool, not a hosted documentation platform.

## Requirements

- Bun 1.1 or newer. Tested with Bun 1.4.5.
- Node.js is not supported. The CLI is TypeScript executed by Bun, and `serve`
  uses `Bun.serve`.
- No runtime dependencies. The Markdown parser, highlighter and preview server
  are local code.
- Stele is published on npm as `@sifr-dev/stele`.

## Install

```sh
bunx @sifr-dev/stele version
```

Or install it globally:

```sh
bun add -g @sifr-dev/stele
stele version
```

### Work from the repository

```sh
git clone https://github.com/Sifr-Dev/Stele.git
cd Stele
bun install
bun src/cli.ts version
```

The last command prints:

```console
0.1.0
```

## Quick start

The repository ships a complete eight-page fixture, its contract and an OpenAPI
document. These are the commands used to verify this release:

```console
$ bun src/cli.ts check --src fixtures/docs --contract fixtures/docs/stele.contract.json
stele check: ok - 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings

$ bun src/cli.ts build --src fixtures/docs --contract fixtures/docs/stele.contract.json --out dist
stele build: 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings
stele build: wrote 12 files (75.5 KiB) to dist

$ bun src/cli.ts serve --src fixtures/docs --contract fixtures/docs/stele.contract.json --out .stele/preview
stele serve: http://127.0.0.1:4173/ (8 pages, 12 files from .stele/preview)
stele serve: press Ctrl+C to stop
```

The build writes eight HTML pages, `_stele/style.css`, `_stele/search.js`,
`_stele/search-index.json`, and the copied `assets/sample-events.jsonl`. A
thirteenth file, `.stele-manifest.json`, records the generated set so a later
build can remove stale pages without touching files Stele did not write.

## What `check` enforces

| Area | Fails when | Diagnostic code |
| --- | --- | --- |
| Internal links | a target is missing or climbs above the docs root | `broken-link` |
| Anchors | a `#fragment` does not match a final heading id on the target page | `missing-anchor` |
| Heading ids | two headings on one page produce the same id | `duplicate-heading` |
| Heading levels | a heading increases by more than one level | `heading-level-jump` |
| Link graph | a page is unreachable from `index.md`, or `index.md` is absent | `orphan-page`, `missing-index` |
| Frontmatter | the block is missing, a field is invalid, a field is unknown, or the YAML subset cannot parse | `frontmatter-missing`, `frontmatter-invalid`, `frontmatter-parse` |
| Filenames | a page name is not a lowercase `.md` name built from letters, digits, dots, underscores and hyphens | `filename-policy` |
| Code fences | a fence has no language, an unknown language, malformed metadata, or no closing fence | `code-language-missing`, `code-language-unknown`, `code-meta-invalid`, `code-fence-unclosed` |
| Contract | a required page, heading, command, block or block content is absent | `contract-page-missing`, `contract-heading-missing`, `contract-command-missing`, `contract-code-block-missing`, `contract-code-block-content` |
| OpenAPI | a documented route is absent from the spec, a spec route is undocumented, an `http` block is malformed, or the spec is structurally invalid | `openapi-route-unknown`, `openapi-route-undocumented`, `http-block-invalid`, `openapi-invalid`, `openapi-missing` |
| External links | `--external` finds a network failure or a hard `4xx`/`5xx` response | `external-link-failed` |

Diagnostics are sorted by file, line and code, so output is stable between runs.
A diagnostic carries a stable code and the file it belongs to, plus a line when
the defect has a source line.

The following are warnings, not failures, unless `--strict` is set:

- `heading-start-depth`: the first heading is not `h1`.
- `external-link-unverified`: a remote URL returned `401`, `403` or `429`.
- `contract-unknown-key`: the contract contains an unrecognized top-level key.

A heading-level jump is an error, not a warning: the build fails and writes
nothing.

Frontmatter supports eight fields:

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | string | yes | 1 to 120 characters |
| `description` | string | yes | 1 to 200 characters |
| `order` | integer | yes | 0 to 9999; lower numbers sort first |
| `tags` | string array | no | Validated; not rendered or indexed |
| `draft` | boolean | no | Built by default; `--exclude-drafts` removes it |
| `updated` | `YYYY-MM-DD` | no | Rendered in the page footer |
| `lang` | string | no | `<html lang>`; defaults to `en` |
| `dir` | `ltr` or `rtl` | no | `<html dir>`; defaults to `ltr` |

Unknown fields are errors. Nested maps, anchors, aliases and multi-line block
scalars are rejected instead of being reinterpreted.

## Contract file

A contract states what the documentation must contain. It is optional. When it is
absent, link, structure, frontmatter and code-fence checks still run. When it is
present, every requirement is checked.

```json
{
  "version": 1,
  "requiredPages": ["index.md", "guide/install.md"],
  "requiredHeadings": [
    { "page": "guide/install.md", "heading": "Verify the installation", "depth": 2 }
  ],
  "requiredCommands": [
    { "command": "lumen --version", "page": "guide/install.md" }
  ],
  "codeBlocks": [
    {
      "page": "guide/install.md",
      "language": "bash",
      "contains": ["curl -fsSL"],
      "minCount": 1
    }
  ],
  "openapi": {
    "file": "../openapi.json",
    "requireDocumentedRoutes": true,
    "requireRoutesInSpec": true
  }
}
```

- `requiredPages` entries are docs-relative. Absolute paths and paths that climb
  above the docs root are rejected. A draft page counts only when it is part of
  the build.
- `requiredHeadings` match heading text case-insensitively after whitespace is
  collapsed. `depth` is optional and must match exactly when present.
- `requiredCommands` are substring matches inside `bash`, `sh`, `zsh`, `shell`
  and `console` blocks. Leading `$`, `#` and `>` prompts are stripped line by line
  before matching. Commands are never executed.
- `codeBlocks` match the fence language after alias normalization. `title` matches
  the fence's `title=` metadata. `minCount` defaults to `1`.
- `openapi.file` is resolved relative to the contract file. Both route-coverage
  flags default to `true`. Routes are documented in fenced `http` blocks whose
  first non-empty, non-comment line is `METHOD /path`. Query strings and trailing
  slashes are ignored; path templates must match exactly.

Missing pages, headings and commands are reported against the contract file.
Missing or incomplete code blocks are reported against the page that should
contain them. OpenAPI mismatches are reported against the spec for undocumented
routes and against the page for routes that are not in the spec.

## Commands, flags and exit codes

| Command | Purpose |
| --- | --- |
| `stele check` | Run every check and write nothing |
| `stele build` | Run checks, then write the site |
| `stele serve` | Run checks, build, then preview locally |
| `stele version` | Print the version |
| `stele help` | Print usage |

| Flag | Commands | Default | Effect |
| --- | --- | --- | --- |
| `--src <dir>` | check, build, serve | `docs` | Docs directory |
| `--out <dir>` | build, serve | `dist` / `.stele/preview` | Output directory |
| `--contract <file>` | check, build, serve | `stele.contract.json` if present | Contract file |
| `--title <text>` | build, serve | title of `index.md` | Site title |
| `--no-contract` | check, build, serve | off | Skip contract and OpenAPI checks |
| `--no-check` | build, serve | off | Skip checks; generator debugging only |
| `--exclude-drafts` | check, build, serve | off | Remove pages with `draft: true` |
| `--external` | check, build, serve | off | Probe remote URLs |
| `--strict` | check, build, serve | off | Treat warnings as failures |
| `--json` | check, build | off | Machine-readable output |
| `--quiet` | check, build | off | Errors only; suppress warnings and success summaries |
| `--port <number>` | serve | `4173` | Port; `0` picks a free port |
| `--host <address>` | serve | `127.0.0.1` | Bind address |
| `--help`, `-h` | all | off | Print usage |
| `--version`, `-v` | all | off | Print the version |

A flag used outside its command exits `2` before any file is read. `-h` and `-v`
are the only short aliases.

Exit codes are part of the interface:

| Exit | Meaning |
| --- | --- |
| `0` | Every check passed; for `build` and `serve`, output was written |
| `1` | One or more errors, or any warning under `--strict` |
| `2` | The command could not run: usage error, unknown flag or command, missing docs directory, missing or unreadable contract, no pages to build, or an unexpected failure |

An explicit contract that cannot be read or parsed is exit `2`. A contract that
loads but fails a requirement is exit `1`.

`check --json` prints `{ ok, summary, diagnostics }`. A successful `build --json`
prints `{ ok, pages, files, bytes, outDir }`. A failed `build --json` or an
unloadable contract prints `{ ok: false, diagnostics }`.

## Determinism and output safety

Two builds of unchanged input are byte-identical, including the search index and
file order. `bun run check:determinism` builds the fixture twice in separate
temporary directories and compares every byte. The build also reads the previous
`.stele-manifest.json` and removes only files Stele generated on an earlier run,
so handwritten files in the output directory are left alone.

## Repository layout

```text
src/
  cli.ts          argument parsing, command dispatch, output
  project.ts      docs walk, frontmatter, page model
  markdown.ts     Markdown parser and link extraction
  frontmatter.ts  YAML-subset parser and schema
  graph.ts        link resolution
  checks.ts       link, anchor, orphan, contract, external checks
  contract.ts     contract loading and validation
  openapi.ts      OpenAPI parsing and route inspection
  render.ts       HTML templates, navigation, table of contents
  build.ts        deterministic output and manifest
  serve.ts        preview server
  assets.ts       embedded stylesheet and search script
  diag.ts         diagnostic model and formatting
  paths.ts        safe docs-relative paths
  slug.ts         heading slug rules
  highlight.ts    dependency-free syntax highlighting
assets/brand/     Sifr v6 lockups used by the READMEs
docs/             the project's own documentation, checked by Stele
docs/ar/          the Arabic edition of the same pages
fixtures/docs/    eight-page Lumen fixture with contract and OpenAPI spec
fixtures/broken/  a fixture that fails six structural checks
tests/            parser, graph, anchor, contract, determinism and CLI tests
scripts/          the two-build determinism proof
```

## Verification

```console
$ bun run typecheck
$ bun run lint
$ bun test
 134 pass
 0 fail
 331 expect() calls
Ran 134 tests across 10 files.

$ bun run check
stele check: ok - 10 pages, 40 links, 26 contract checks, 0 errors, 0 warnings

$ bun run check:fixtures
stele check: ok - 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings

$ bun run build
stele build: 10 pages, 40 links, 26 contract checks, 0 errors, 0 warnings
stele build: wrote 13 files (149.8 KiB) to dist

$ bun run check:determinism
stele determinism: ok: 13 files byte-identical across two builds
```

`fixtures/broken` must produce exactly six errors: a broken link, a missing
anchor, a duplicate heading, a missing code language, an orphan page and an
unknown frontmatter field. CI runs the same checks on every push and pull
request, including that expected failure.

## What Stele does not do

- **Not a full Markdown implementation.** It supports ATX and setext headings,
  paragraphs, fenced and indented code, ordered and unordered lists, blockquotes,
  pipe tables, horizontal rules, links, images, inline code, emphasis,
  strikethrough and autolinks. Raw HTML is escaped, not rendered. Footnotes,
  definition lists and MDX are unsupported.
- **Not a general YAML parser.** Frontmatter is limited to top-level scalars, flow
  arrays and block arrays of scalars.
- **No full-text search service.** The build emits a static JSON index. The
  browser searches title, description, level-2 and deeper headings, and the first
  1500 characters of each page. Results use a fixed field-weight score. There is
  no stemming, fuzzy matching or external search service.
- **No deep external-link validation.** `--external` sends `HEAD`, falls back to
  `GET` on `405`/`501`, times out after 8 seconds and runs six requests at a time.
  It does not render pages or inspect response bodies.
- **No schema validation for OpenAPI.** It checks the document version, `info`,
  `paths`, responses, path parameters, duplicate operation ids and route coverage
  in both directions. It does not validate schemas, examples or security
  requirements.
- **No incremental build.** Every run parses and renders the whole docs tree. The
  manifest only removes stale outputs.
- **One docs root.** There are no versioned docs, themes, plugins or multiple
  source trees. Arabic pages set `lang` and `dir`, but the generated navigation,
  search labels and footer are English.
- **No code execution.** Fence metadata such as `runnable` is recorded, never run.
- **No production server.** `serve` has no watch mode, caching or range requests.
  It is for local review.
- **No asset pipeline.** Non-Markdown files are copied byte for byte. There is no
  image optimization, hashing or fingerprinting.
- **No Node.js support.** The CLI and preview server target Bun. Do not install
  this package on a Node-only host.

## Documentation

The product documentation lives in `docs/` and is checked by Stele itself:

- [Documentation index](docs/index.md)
- [Getting started](docs/guide/getting-started.md)
- [Checks](docs/guide/checks.md)
- [Contracts](docs/guide/contracts.md)
- [CLI reference](docs/reference/cli.md)
- [Arabic documentation](docs/ar/index.md)

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="assets/brand/lockup-horizontal-light.svg"><img src="assets/brand/lockup-horizontal-dark.svg" alt="Sifr" width="240"></picture><br><sub><a href="https://sifr.is-a.dev/p/stele/">Stele</a> · part of <a href="https://sifr.is-a.dev">Sifr</a> · <a href="assets/brand/README.md">Brand assets</a></sub></p>

## License

MIT. Copyright (c) 2026 Mohamed Salahy. See [LICENSE](LICENSE).
