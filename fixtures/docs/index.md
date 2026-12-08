---
title: Lumen
description: Usage metering and quota API for product teams that bill by consumption.
order: 0
tags:
  - overview
  - metering
updated: 2025-01-06
---

# Lumen

Lumen records billable usage, aggregates it into quota windows, and exposes the
result through a small HTTP API and a command-line client. This documentation
set is the working fixture for Stele: every page, heading, route and command
here is verified by `stele check`.

## How it fits together

| Component | Responsibility | Reference |
| --- | --- | --- |
| CLI | Authenticate, push usage, inspect quotas | [CLI reference](reference/cli.md) |
| HTTP API | Ingest usage and read quotas | [Authentication](api/authentication.md) |
| Metering model | Define events, windows and overage | [Metering model](guide/metering.md) |

The CLI and the API share the same event envelope. Push an event with either
transport and Lumen applies the project's aggregation window before updating
the quota.

## Quick start

1. [Install the CLI](guide/install.md#verify-the-installation).
2. [Create an API key](api/authentication.md#api-keys) and export it.
3. Push a usage event for the `demo` project.

```bash title="First usage event"
lumen login
lumen usage push --project demo --meter api_calls --quantity 1
```

The command prints the event id and the remaining quota. A rejected event exits
with status `2` and prints an error code that is listed in
[Errors](reference/errors.md#error-codes). API errors follow
[RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem details.

## Where to go next

- [Install the CLI](guide/install.md)
- [Configure a project](guide/configuration.md#project-configuration)
- [Understand the metering model](guide/metering.md#event-envelope)
- [Read the CLI reference](reference/cli.md#commands)

> Lumen does not retry failed pushes for you. The retry policy is documented in
> [Error codes](reference/errors.md#retry-policy) because it depends on the error
> class.

