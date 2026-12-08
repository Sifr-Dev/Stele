---
title: Getting started
description: Create a docs directory, write a page, and produce a deterministic site.
order: 10
tags:
  - guide
updated: 2025-10-18
---

# Getting started

Stele expects a directory of Markdown files and, optionally, a contract file.
There is no configuration file and no plugin system.

## Requirements

- Bun 1.1 or newer
- A docs directory containing at least an `index.md`
- Optional: a `stele.contract.json` at the repository root

The tool itself has no runtime dependencies. TypeScript and Bun type definitions
are development dependencies only.

## Create the minimum docs set

```bash title="Two pages and a contract"
mkdir -p docs/guide
```

`docs/index.md`:

```markdown title="docs/index.md"
---
title: Acme
description: Acme product documentation.
order: 0
---

# Acme

Start with [installation](guide/install.md#verify).
```

`docs/guide/install.md`:

```markdown title="docs/guide/install.md"
---
title: Install
description: Install the Acme CLI.
order: 10
---

# Install

## Verify

Run `acme --version`.
```

The link `guide/install.md#verify` resolves relative to `index.md`, and `#verify`
matches the id generated from the `Verify` heading.

## Write a page

Frontmatter is required and is validated as a schema:

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | string | yes | 1-120 characters; used in navigation and `<title>` |
| `description` | string | yes | 1-200 characters; used for search and meta description |
| `order` | integer | yes | 0-9999; lower numbers sort first |
| `tags` | string array | no | Validated; not rendered or indexed |
| `draft` | boolean | no | Built by default; `--exclude-drafts` removes it and makes links to it fail |
| `updated` | `YYYY-MM-DD` | no | Rendered in the page footer |
| `lang` | string | no | Language tag for `<html lang>`, e.g. `ar`; defaults to `en` |
| `dir` | `ltr` or `rtl` | no | Text direction for `<html dir>`; defaults to `ltr` |

Unknown fields are errors. Nested maps are rejected; use tags or a separate data
file instead. A page filename must end in `.md`, start with a lowercase letter or
digit, and contain only lowercase letters, digits, dots, underscores and hyphens.

A right-to-left page sets `lang: ar` and `dir: rtl`. Fenced code blocks keep
`direction: ltr`, so commands and source stay readable in Arabic prose.

Markdown support is deliberately small: ATX and setext headings, paragraphs,
fenced and indented code, ordered and unordered lists, blockquotes, pipe tables,
horizontal rules, links, images, inline code, emphasis, strikethrough and
autolinks. Raw HTML is escaped, not rendered.

## Build the site

```bash title="Build and preview"
stele build --src docs --out dist
stele serve --src docs --out .stele/preview --port 4173
```

The build writes:

- one HTML file per page, preserving the directory structure
- `_stele/style.css` and `_stele/search.js`
- `_stele/search-index.json`
- every other non-Markdown file from the docs directory, preserving paths, except
  the contract and the generated manifest
- `.stele-manifest.json`, which records what was generated

A leading `h1` whose text matches the frontmatter title is not rendered twice: the
template supplies the page `<h1>` and the duplicate body heading is skipped.

## Next steps

Read [Checks](checks.md#broken-links) to see what fails a build, or go straight
to the [contract format](contracts.md#contract-file).

