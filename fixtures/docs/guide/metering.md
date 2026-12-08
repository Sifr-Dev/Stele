---
title: Metering model
description: Event envelopes, aggregation windows, and how quota overage is computed.
order: 30
tags:
  - concepts
  - metering
updated: 2025-01-06
---

# Metering model

Lumen stores raw events and aggregates them per project, meter and window. The
raw event stays queryable for the retention period even after aggregation.

## Event envelope

Every accepted event has the same shape, independent of the transport.

```json title="A usage event"
{
  "event_id": "evt_01HZX8V6Q4",
  "project": "demo",
  "meter": "api_calls",
  "quantity": 1,
  "timestamp": "2025-01-06T12:00:00Z",
  "idempotency_key": "request-8f2c"
}
```

`timestamp` is optional; when it is omitted Lumen uses the server clock. Events
older than the aggregation window are stored but do not change the current
quota.

A larger sample is available as [sample-events.jsonl](../assets/sample-events.jsonl).

## Aggregation windows

| Window | Boundary | Typical use |
| --- | --- | --- |
| `hour` | UTC hour | Rate-based products |
| `day` | UTC midnight | Daily API budgets |
| `month` | First day of the UTC month | Subscription quotas |

The window is part of the quota definition, not the event. Changing the window
recomputes future periods only.

## Quotas and overage

A project has exactly one active quota per meter. When usage crosses the
included quantity, Lumen records an overage event and applies the project's
`overage` policy:

- `bill` keeps accepting events and marks the overage as billable.
- `block` rejects further events with `quota_exceeded`.

Rejected events are not retried automatically. See
[Retry policy](../reference/errors.md#retry-policy).

## Next steps

- [Send usage over HTTP](../api/authentication.md#send-an-api-key)
- [Read quota state](../api/events.md#read-a-quota)
- [Inspect the CLI commands](../reference/cli.md#commands)

