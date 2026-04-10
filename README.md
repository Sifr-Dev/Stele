<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/negative-wordmark.svg">
    <img src="assets/negative-wordmark-void.svg" alt="Negative" width="240">
  </picture>
</p>

# Stele

Docs-as-code static site builder that fails when documentation stops matching the product.

[![CI](https://github.com/Sifr-Dev/Stele/actions/workflows/ci.yml/badge.svg)](https://github.com/Sifr-Dev/Stele/actions/workflows/ci.yml)
[![Bun](https://img.shields.io/badge/Bun-1.4-black)](https://bun.sh)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Language:** **English** | [العربية](README.ar.md)

Stele parses a directory of Markdown files, renders a static HTML site, and then
refuses to call the result valid until links, anchors, heading ids, the link
graph, frontmatter, code fences, a declared contract, and OpenAPI routes all
agree. It is one Bun/TypeScript program with no runtime dependencies: the
Markdown parser, highlighter, and preview server are local code.

The name is the stone slab a contract was cut into. The tool treats documentation
the same way: the prose and a machine-readable contract are checked against each
other on every run.

**Other languages:** [العربية](README.ar.md) — this README and the main docs
pages are also available in Arabic under [`docs/ar/`](docs/ar/index.md).

## What it does

- **Builds a site.** Markdown plus validated frontmatter becomes HTML with
  navigation, a per-page table of contents, a client-side search index, and a
  stylesheet. Non-Markdown files are copied unchanged.
- **Checks before it writes.** `build` and `serve` run the same checks as
  `check`; a failing check means no output is written.
- **Fails on broken structure.** Missing link targets, absent anchors, duplicate
  heading ids, unreachable pages, invalid frontmatter, unknown or missing code
  languages, and contract violations all produce a file, a line, a stable code,
  and a hint.
- **Validates a contract.** `stele.contract.json` can require pages, headings,
  commands, code-block contents, and OpenAPI route coverage.
- **Is deterministic.** Two builds of unchanged input are byte-identical,
  including the search index and file order. `bun run check:determinism` proves
  it by building twice and comparing every byte.

## Quick start

```bash
bun install

# Check the eight-page Lumen fixture set
bun run stele -- check --src fixtures/docs --contract fixtures/docs/stele.contract.json

# Write the static site
bun run stele -- build --src fixtures/docs --contract fixtures/docs/stele.contract.json --out dist

# Preview it at http://127.0.0.1:4173/
bun run stele -- serve --src fixtures/docs --out .stele/preview
```

Observed on the fixture:

```console
$ bun run stele -- check --src fixtures/docs --contract fixtures/docs/stele.contract.json
stele check: ok — 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings

$ bun run stele -- build --src fixtures/docs --contract fixtures/docs/stele.contract.json --out dist
stele build: 8 pages, 33 links, 33 contract checks, 0 errors, 0 warnings
stele build: wrote 12 files (75.3 KiB) to dist
```

The build writes 12 tracked outputs: 8 HTML pages, `_stele/style.css`,
`_stele/search.js`, `_stele/search-index.json`, and the copied
`assets/sample-events.jsonl`. A thirteenth file, `.stele-manifest.json`, records
what Stele generated so stale pages can be removed without deleting files Stele
did not write.

## What `check` verifies

| Area | Fails when | Example code |
| --- | --- | --- |
| Internal links | a target is missing or climbs above the docs root | `broken-link` |
| Anchors | a `#fragment` does not match a heading id on the target page | `missing-anchor` |
| Heading ids | two headings on a page produce the same id | `duplicate-heading` |
| Link graph | a page is unreachable from `index.md`, or `index.md` is absent | `orphan-page`, `missing-index` |
| Frontmatter | a required field is missing, an unknown field appears, or the YAML subset cannot parse | `frontmatter-missing`, `frontmatter-invalid`, `frontmatter-parse` |
| Filenames | a page is not lowercase kebab-case `.md` | `filename-policy` |
| Code fences | a fence has no language, an unknown language, malformed metadata, or no closing fence | `code-language-missing`, `code-language-unknown`, `code-meta-invalid`, `code-fence-unclosed` |
| Contract | a required page, heading, command, or snippet is absent | `contract-page-missing`, `contract-heading-missing`, `contract-command-missing`, `contract-code-block-*` |
| OpenAPI | a documented route is absent from the spec, or a spec route is undocumented | `openapi-route-unknown`, `openapi-route-undocumented` |
| External links | optional `--external`: a remote URL fails or returns `4xx`/`5xx` | `external-link-failed` |

Warnings—heading depth jumps, unverified external links, unknown contract
keys—do not fail a run unless `--strict` is set. Diagnostics are sorted by file,
line, and code so output is stable between runs. The full behaviour of every
check is documented in [`docs/guide/checks.md`](docs/guide/checks.md).

## Contract file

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

Commands are matched against `bash`, `sh`, `zsh`, and `console` blocks after
stripping `$ ` prompts. OpenAPI routes are documented in fenced `http` blocks
whose first line is `METHOD /path`; query strings and trailing slashes are
ignored, path templates must match exactly. Contract diagnostics point at the
contract file because the missing element is a requirement, not a page defect.

## Commands

| Command | Purpose |
| --- | --- |
| `stele check` | Run checks, write nothing |
| `stele build` | Run checks, then write the site |
| `stele serve` | Run checks, build, then preview locally |
| `stele version` | Print the version |

Common flags: `--src`, `--out`, `--contract`, `--title`, `--no-contract`,
`--no-check`, `--exclude-drafts`, `--external`, `--strict`, `--json`,
`--quiet`, `--port`, `--host`. Exit codes: `0` clean, `1` errors (or warnings
under `--strict`), `2` usage or configuration failure, including a missing docs
directory or unreadable contract.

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
  render.ts       HTML templates, navigation, TOC
  build.ts        deterministic output and manifest
  serve.ts        preview server
  assets.ts       embedded stylesheet and search script
docs/             the project's own documentation, checked by the tool
docs/ar/          the Arabic edition of the same documentation pages
fixtures/docs/    the eight-page Lumen fixture, with contract and OpenAPI spec
fixtures/broken/  a fixture that intentionally fails six structural checks
tests/            parser, graph, anchor, contract, determinism, and CLI tests
scripts/          the two-build determinism proof
assets/           Negative brand assets used by the READMEs
```

## Verification

```bash
bun run typecheck          # tsc --noEmit
bun test                   # 125 tests, 301 assertions, 9 files
bun run check              # 10 pages, 39 links, 26 contract checks
bun run check:fixtures     # 8 pages, 33 links, 33 contract checks
bun run build              # writes dist/
bun run check:determinism  # 13 outputs byte-identical across two builds
```

The docs set is bilingual: `docs/` is English, `docs/ar/` is Arabic, and the
contract requires both editions to keep the same five pages and the CLI exit
code section, so a missing translation fails the build instead of drifting.

The suite covers frontmatter parsing and schema failures, the Markdown parser
and highlighter, slug and anchor allocation, link resolution, the link graph and
orphans, every contract requirement kind, OpenAPI route matching in both
directions, deterministic repeated builds, JSON output, exit codes, `--strict`,
`--no-contract`, and `--exclude-drafts`. `fixtures/broken` is asserted to
produce exactly six errors: broken link, missing anchor, duplicate heading,
missing code language, orphan page, and an unknown frontmatter field.

CI runs the same commands on every push and pull request, plus the expected
failure of the broken fixture, so the failure path is exercised too.

## Limitations

These are deliberate, not hidden:

- **Markdown is a subset.** ATX and setext headings, paragraphs, fenced and
  indented code, ordered/unordered lists, blockquotes, pipe tables, horizontal
  rules, links, images, inline code, emphasis, strikethrough, and autolinks.
  Raw HTML is escaped, not rendered. There are no footnotes, definition lists,
  or MDX.
- **Frontmatter is a YAML subset.** Top-level scalars, flow arrays, and block
  arrays of scalars only. Nested maps, anchors, aliases, and multi-line block
  scalars are rejected rather than reinterpreted.
- **Search is simple.** A client-side substring search over each page's first
  1500 characters and level-2+ headings. No stemming, ranking model, or fuzzy
  matching.
- **External checks are opt-in and shallow.** `--external` sends `HEAD`, falls
  back to `GET` on `405`/`501`, times out at 8 seconds, and runs six requests at
  a time. It does not render pages or validate response bodies.
- **OpenAPI validation is structural.** It checks `info`, `paths`, responses on
  every operation, path parameters, and route coverage in both directions. It
  does not validate schemas, examples, or security requirements.
- **No incremental builds.** Every run re-parses and re-renders the whole docs
  tree; the manifest only removes stale outputs.
- **One docs root.** No versioned docs, i18n, themes, plugins, or multiple
  source trees.
- **No code execution.** Fence metadata such as `runnable` is recorded, never
  run.
- **Preview server only.** `serve` has no watch mode, caching, or range
  requests; it is for local review, not production hosting.
- **Assets are copied verbatim.** No image optimisation, hashing, or
  fingerprinting.

## License

MIT. See [LICENSE](LICENSE).
