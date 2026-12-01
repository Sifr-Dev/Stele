# Verification

Stele is checked with the commands below. CI runs the same set on every push and
pull request.

```sh
bun run typecheck          # tsc --noEmit
bun test                   # 125 tests, 301 assertions, 9 files
bun run check              # 10 pages, 40 links, 26 contract checks
bun run check:fixtures     # 8 pages, 33 links, 33 contract checks
bun run build              # writes dist/
bun run check:determinism  # 13 outputs byte-identical across two builds
```

## What the suite covers

- Frontmatter parsing and schema failures.
- The Markdown parser and highlighter.
- Slug and anchor allocation, link resolution, the link graph and orphan pages.
- Every contract requirement kind, and OpenAPI route matching in both
  directions.
- Deterministic repeated builds, JSON output and exit codes.
- `--strict`, `--no-contract`, and `--exclude-drafts`.
- The CLI against the fixture sets, including the expected failure.

`fixtures/broken` must produce exactly six errors: a broken link, a missing
anchor, a duplicate heading, a missing code language, an orphan page, and an
unknown frontmatter field. CI asserts that failure, so the error path is tested
as well as the clean path.

## Determinism

`bun run check:determinism` builds the fixture twice and compares every byte.
The thirteen outputs, including `_stele/search-index.json` and file order, are
identical between the two builds.
