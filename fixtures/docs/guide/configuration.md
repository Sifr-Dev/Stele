---
title: Configure a project
description: Project files, environment variables, and the validation command.
order: 20
tags:
  - configuration
updated: 2025-01-06
---

# Configure a project

Each project has one configuration file and one API key. The CLI reads the file
from `./lumen.toml` unless `--config` points somewhere else.

## Project configuration

```toml title="lumen.toml"
[project]
name = "demo"
default_meter = "api_calls"

[quota]
monthly = 250000
overage = "bill"
```

`name` must match the project slug in the dashboard. `overage` accepts `bill` or
`block`; an unknown value is rejected before any request is sent.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `LUMEN_API_KEY` | unset | API key used by the CLI and SDKs |
| `LUMEN_API_URL` | `https://api.lumen.example` | Base URL for requests |
| `LUMEN_PROJECT` | value from `lumen.toml` | Overrides the project slug |
| `LUMEN_TIMEOUT` | `10s` | Per-request timeout |

Environment variables win over the configuration file. Precedence is documented
once, on this page, so operators do not have to guess.

## Validate the configuration

```bash title="Validate without sending usage"
lumen config validate --config ./lumen.toml
```

Validation checks types, unknown keys and the project slug format. It never
contacts the API, so it is safe to run in CI.

```console title="Successful validation"
$ lumen config validate --config ./lumen.toml
ok: demo (default meter: api_calls, monthly quota: 250000)
```

If validation fails, the CLI prints the file name and line number. Fix the file
and run the command again; nothing is cached between runs.

## Next steps

Read the [metering model](metering.md#aggregation-windows) before choosing a
window, or jump to the [CLI reference](../reference/cli.md#commands).

