---
title: Contracts
description: The stele.contract.json schema, matching rules, and OpenAPI route validation.
order: 30
tags:
  - guide
  - contract
updated: 2025-10-18
---

# Contracts

A contract states what the documentation must contain. It is optional; when
absent, link and structure checks still run. When present, every requirement is
checked and a missing item fails the run.

## Contract file

The default location is `stele.contract.json` in the working directory. Pass
`--contract path/to/file.json` to use another file, or `--no-contract` to skip
contract and OpenAPI checks entirely.

```json title="stele.contract.json skeleton"
{
  "version": 1,
  "requiredPages": ["index.md", "guide/install.md"],
  "requiredHeadings": [
    { "page": "guide/install.md", "heading": "Verify the installation", "depth": 2 }
  ],
  "requiredCommands": [
    { "command": "acme --version", "page": "guide/install.md" }
  ],
  "codeBlocks": [
    {
      "page": "guide/install.md",
      "language": "bash",
      "contains": ["curl -fsSL"],
      "minCount": 1
    }
  ],
  "openapi": { "file": "openapi.json" }
}
```

## Top-level fields

| Field | Type | Required | Purpose |
| --- | --- | --- | --- |
| `version` | `1` | yes | Schema version; any other value is rejected |
| `requiredPages` | array | no | Pages that must exist |
| `requiredHeadings` | array | no | Headings that must appear on a page |
| `requiredCommands` | array | no | Commands that must appear in shell blocks |
| `codeBlocks` | array | no | Code blocks with required content |
| `openapi` | object | no | OpenAPI document to cross-check routes against |

Unknown top-level keys are warnings, so a typo does not silently disable a
section without notice. Missing pages, headings and commands are reported against
the contract file. Missing or incomplete code blocks are reported against the
page that should contain them.

## Required pages

Entries are docs-relative paths. Paths starting with `/` and paths that climb
above the docs root are rejected as invalid. A required page that is a draft
counts when drafts are part of the build, which is the default. With
`--exclude-drafts`, the page is absent from the build and the requirement fails.

## Required headings

`heading` is matched case-insensitively after collapsing whitespace. `depth` is
optional; when present the heading level must match. A match on a different
level does not satisfy a requirement with `depth`.

## Required commands

Commands are matched as substrings against the text of `bash`, `sh`, `zsh`,
`shell` and `console` blocks. Leading `$ `, `# ` or `> ` prompts are stripped
line by line before matching, so a console transcript and a copy-paste command
are treated equally.

The match is a substring of the block text, including flags. To require a command
only on one page, set `page`; omit it to allow the command anywhere in the docs.
Stele checks that the command appears in the text; it never executes it.

## Code blocks

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `page` | string | required | Page containing the block |
| `language` | string | required | Expected fence language; aliases are normalized |
| `contains` | string[] | `[]` | Substrings that must appear in the block |
| `minCount` | integer | `1` | Minimum number of matching blocks |
| `title` | string | unset | Match only fences whose `title=` metadata equals this |

`language` matching is family-based: `bash`, `sh` and `zsh` all normalize to the
same highlighter. A block that exists but lacks a required snippet fails with
`contract-code-block-content`, which names the snippet.

## OpenAPI validation

```json title="Route checks"
{
  "openapi": {
    "file": "../openapi.json",
    "requireDocumentedRoutes": true,
    "requireRoutesInSpec": true
  }
}
```

`file` is resolved relative to the contract file. The document must be OpenAPI
3.x JSON with `info`, `paths`, responses on every operation, and declared path
parameters. Stele reports `openapi-invalid` for structural problems.

Routes are documented in fenced `http` blocks whose first non-empty, non-comment
line is `METHOD /path`:

```http title="A documented route"
GET /v1/quotas/{project}
Authorization: Bearer $ACME_API_KEY
```

With both flags on (the default), every operation in the spec must have a block
and every block must exist in the spec. Query strings and trailing slashes are
ignored when comparing; path templates must match exactly.

## Failure shape

```text title="Contract failure"
stele.contract.json error[contract-heading-missing] page "guide/install.md" must contain heading "Verify the installation"
  hint: headings on the page: h1 Install, h2 Requirements
```

Because the diagnostic points at the contract, the hint lists what the page
actually contains. Fix the page or correct the contract; Stele cannot know which
one is wrong.

## Next steps

- [Run the checks](checks.md#contract-and-openapi-failures)
- [CLI flags](../reference/cli.md#options)

