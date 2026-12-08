---
title: Checks
description: Every diagnostic Stele emits, what triggers it, and how to fix it.
order: 20
tags:
  - guide
  - checks
updated: 2025-10-18
---

# Checks

`stele check` writes nothing. It loads the docs, resolves every link, walks the
link graph, validates frontmatter and code fences, applies the contract, and
optionally probes external URLs. Diagnostics are sorted by file, line and code,
so output is stable between runs.

## Broken links

An internal link must resolve to a Markdown page or to a file that exists in the
docs directory.

```text title="Failure"
docs/guide/install.md:48 error[broken-link] cannot resolve "api/keys.md": no page or asset matches "guide/api/keys.md"
```

Resolution rules:

- `guide/install.md` and `./install.md` resolve relative to the current page
- `/guide/install.md` resolves from the docs root
- `install` and `guide/` resolve to `install.md` and `guide/index.md`
- `.html` links are mapped back to the corresponding `.md` page
- any other extension must match a copied asset

A link that climbs above the docs root with `..` is an error rather than a
best-effort guess. External links are classified but not fetched unless
`--external` is passed.

## Missing anchors

Fragments are compared with the final heading ids on the target page. The id is
the GitHub-style slug of the heading text, or an explicit `{#custom-id}` marker.

```text title="Failure"
docs/index.md:18 error[missing-anchor] page guide/install.md has no anchor "#verify-install"
  hint: known ids: requirements, install-with-the-script, verify-the-installation
```

Anchors are case-sensitive. `#top` is not special-cased.

## Duplicate headings and ids

Two headings on one page may not produce the same id. Stele reports the second
heading and points at the first occurrence. Renaming the heading or adding an
explicit id fixes it. This is stricter than GitHub, which silently suffixes the
id; a silently changing anchor is not acceptable in a contract-checked docs set.

## Heading levels

A heading may increase by one level at a time. A jump from `h2` to `h4` fails with
`heading-level-jump`, because the generated table of contents and the document
outline would both skip a level. Decreasing depth is unrestricted. A first heading
that is not `h1` is the `heading-start-depth` warning.

## Orphan pages

A page is reachable when following internal page links from `index.md` reaches
it. Unreachable pages are errors. The generated navigation lists every page, so
navigation alone does not make a page reachable.

If `index.md` is absent the check reports `missing-index` once instead of marking
every page an orphan.

## Frontmatter schema

Frontmatter is parsed with a small YAML subset. Supported values are strings,
numbers, booleans, `null`, flow arrays and block string arrays. Nested maps and
anchors are rejected with `frontmatter-parse`.

Schema failures use `frontmatter-invalid` and name the field. Unknown keys are
errors, which catches typos such as `descriptions` before they silently disable a
description. A file without a frontmatter block fails with `frontmatter-missing`.

## Code-block contracts

Each fence must declare a language. Missing languages fail with
`code-language-missing`; unknown languages fail with `code-language-unknown`.
Supported languages: `text`, `bash`/`sh`/`zsh`/`shell`, `console`, `json`, `ts`,
`js`, `http`, `yaml`, `toml`, `sql`, `diff` and their aliases.

Fence metadata is `key=value` or a bare flag, e.g.:

```text title="Fence metadata"
```bash title="Install" runnable
```

Stele parses the metadata for contract matching and duplicate-key detection.
`runnable` is recorded but not executed; Stele never runs commands from docs.

## Contract and OpenAPI failures

Contract pages, headings and commands are reported against the contract file
because the missing element is a requirement, not a page defect. Missing or
incomplete code blocks are reported against the page that should contain them.
OpenAPI route mismatches are reported against the spec for undocumented routes and
against the page for unknown documented routes. The next page covers the
[contract format](contracts.md#contract-file).

## External links

`--external` probes each unique `http(s)` URL once with `HEAD`, falling back to
`GET` on `405`/`501`. A run fails on network errors and hard `4xx` and `5xx`
statuses. `401`, `403` and `429` are warnings (`external-link-unverified`) because
they usually mean authentication or rate limiting rather than a dead link.

External checks are off by default: CI should not fail because a third-party
site is slow. The timeout is 8 seconds with six concurrent requests.

## Warnings

Warnings do not fail a run unless `--strict` is set:

- `heading-start-depth`: the first heading is not `h1`
- `external-link-unverified`: a remote URL returned an authentication or rate-limit status
- `contract-unknown-key`: the contract contains an unrecognized top-level key

## Next steps

- [Write the contract](contracts.md#top-level-fields)
- [CLI flags and exit codes](../reference/cli.md#exit-codes)

