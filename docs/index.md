---
title: Stele
description: A docs-as-code build that fails when documentation stops matching the product.
order: 0
tags:
  - overview
updated: 2025-10-18
---

# Stele

Stele parses a directory of Markdown files, turns it into a static site, and
refuses to call the result valid until links, anchors, frontmatter, code blocks,
declared contracts, and OpenAPI routes all agree. It is a single Bun/TypeScript
program with no runtime dependencies and no build-time framework.

The name is the stone slab a contract was cut into. The tool works the same way:
the documentation and the machine-readable contract are checked against each
other on every run.

**Other languages:** [العربية](ar/index.md), the same documentation set in
Arabic, checked by the same build.

## Quick start

```bash
bun install
bun run stele -- check --src fixtures/docs --contract fixtures/docs/stele.contract.json
bun run stele -- build --src fixtures/docs --contract fixtures/docs/stele.contract.json --out dist
bun run stele -- serve --src fixtures/docs --out .stele/preview
```

The first command checks the eight-page Lumen fixture set. The second writes a
static site. The third serves it on `http://127.0.0.1:4173/`.

## What gets checked

| Area | Fails when |
| --- | --- |
| Links | an internal target is missing or escapes the docs root |
| Anchors | a `#fragment` does not match a heading id on the target page |
| Structure | two headings produce the same id, a heading skips a level, or a page is unreachable from `index.md` |
| Frontmatter | a required field is missing or an unknown field appears |
| Code blocks | a fence has no language or an unsupported one |
| Contract | a required page, heading, command or code snippet is absent |
| OpenAPI | a route is documented but not in the spec, or in the spec but not documented |
| External links | optional: a remote URL fails or returns a hard error status |

Every failure carries a stable code such as `broken-link` or
`contract-heading-missing`, the file it belongs to, and a line where the defect
has a source line. The full list is in [Checks](guide/checks.md).

## Commands

```bash title="The four entry points"
stele check       # verify only, writes nothing
stele build       # verify, then write the site
stele serve       # verify, build, then preview locally
stele version     # print the version
```

`build` and `serve` run the same checks as `check`; a failing check means no
output is written. Pass `--no-check` only when debugging the renderer.

## Design constraints

- Deterministic output: two builds of the same input are byte-identical.
- No runtime dependencies: the Markdown parser, highlighter and server are local code.
- Safe output handling: a manifest records generated files, so stale pages are
  removed without deleting anything Stele did not write.
- Explicit failure: warnings exist, but `--strict` turns them into failures.

## Next steps

- [Get started](guide/getting-started.md#write-a-page)
- [Understand every check](guide/checks.md#broken-links)
- [Write a contract](guide/contracts.md#contract-file)
- [CLI reference](reference/cli.md#exit-codes)
- [التوثيق بالعربية](ar/index.md)

