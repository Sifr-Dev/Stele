---
title: Events and quotas
description: Read quota state and fetch a single event over the HTTP API.
order: 50
tags:
  - api
  - events
updated: 2025-01-06
---

# Events and quotas

All read endpoints are idempotent. Responses include an `ETag`; send
`If-None-Match` to receive `304 Not Modified` when nothing changed.

## Event envelope

Events are returned exactly as they were accepted, plus server-assigned fields:

```json title="Stored event"
{
  "event_id": "evt_01HZX8V6Q4",
  "project": "demo",
  "meter": "api_calls",
  "quantity": 1,
  "timestamp": "2025-01-06T12:00:00Z",
  "recorded_at": "2025-01-06T12:00:00.184Z",
  "billable": true
}
```

`recorded_at` is the ingest time. `timestamp` is the client-supplied event time
and may be older.

## Read a quota

```http title="Read the active quota"
GET /v1/quotas/{project}
Authorization: Bearer $LUMEN_API_KEY
```

The response contains every meter with `included`, `used` and `overage` values.
A meter that was never used is reported with `used: 0` rather than omitted.

## Fetch an event

```http title="Fetch one event"
GET /v1/events/{event_id}
Authorization: Bearer $LUMEN_API_KEY
```

Fetching an event that belongs to another project returns `404`, not `403`, so
event ids cannot be probed across projects.

## Idempotency keys

Every write accepts an `Idempotency-Key` header. Repeating a request with the
same key and body returns the original response for 24 hours. Reusing a key with
a different body returns `409 idempotency_conflict`.

The CLI generates a key per invocation; pass `--idempotency-key` to control it
yourself. See the [CLI reference](../reference/cli.md#commands).

## Next steps

- [Error codes](../reference/errors.md#error-codes)
- [Metering model](../guide/metering.md#quotas-and-overage)

