---
title: CLI reference
description: Commands, global flags, and exit codes for the Lumen command-line client.
order: 70
tags:
  - reference
  - cli
updated: 2025-01-06
---

# CLI reference

The CLI is intentionally small: four commands cover the metering workflow. All
commands accept the global flags described below.

## Commands

| Command | Arguments | Purpose |
| --- | --- | --- |
| `lumen login` | none | Store an API key in the OS keychain |
| `lumen usage push` | `--project`, `--meter`, `--quantity` | Record a usage event |
| `lumen quota show` | `--project` | Print quota state as JSON |
| `lumen config validate` | `--config` | Validate a project file offline |

`lumen usage push` exits `0` when the event is accepted and `2` when the API
rejects it. See [exit codes](#exit-codes).

## Global flags

| Flag | Default | Purpose |
| --- | --- | --- |
| `--config` | `./lumen.toml` | Project configuration file |
| `--api-url` | `$LUMEN_API_URL` | Override the API base URL |
| `--timeout` | `10s` | Per-request timeout |
| `--json` | off | Print machine-readable output |
| `--quiet` | off | Suppress progress output |

## Examples

```bash title="Inspect quota as JSON"
lumen quota show --project demo --json
```

```console title="Expected shape"
$ lumen quota show --project demo --json
{"project":"demo","meters":[{"meter":"api_calls","included":250000,"used":1,"overage":0}]}
```

Push with an explicit idempotency key so a retried shell command cannot double
count:

```bash title="Idempotent push"
lumen usage push \
  --project demo \
  --meter api_calls \
  --quantity 1 \
  --idempotency-key ci-run-4821
```

## Exit codes

| Exit | Meaning |
| --- | --- |
| `0` | Success |
| `1` | Usage error or invalid configuration |
| `2` | API returned an error; the code is printed on stderr |
| `3` | Network failure or timeout |

Exit code `3` is retryable; `2` is not. The full mapping from API error codes to
exit statuses is in [Errors](errors.md#error-codes).

