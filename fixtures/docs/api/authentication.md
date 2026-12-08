---
title: Authentication
description: Create API keys, send them correctly, and rotate them without downtime.
order: 40
tags:
  - api
  - security
updated: 2025-01-06
---

# Authentication

The HTTP API uses bearer keys. Keys are scoped to one project and one set of
permissions; there are no account-wide keys.

## API keys

Create a key in the dashboard under **Project → API keys**. The secret is shown
once. Store it in your secret manager rather than in `lumen.toml`.

Keys have the form `lum_live_<random>` or `lum_test_<random>`. Test keys write
to a separate quota and never produce billable overage.

## Send an API key

Send the key in the `Authorization` header. Do not put it in the query string:
query strings are written to access logs.

```http title="Record one usage event"
POST /v1/usage
Host: api.lumen.example
Authorization: Bearer $LUMEN_API_KEY
Content-Type: application/json

{"project":"demo","meter":"api_calls","quantity":1}
```

A successful request returns `202 Accepted` and an `event_id`:

```json title="Accepted response"
{
  "event_id": "evt_01HZX8V6Q4",
  "accepted": true,
  "remaining": 249999
}
```

Equivalent CLI call:

```bash title="Same event through the CLI"
LUMEN_API_KEY=... lumen usage push --project demo --meter api_calls --quantity 1
```

## Rotate keys

1. Create a second key with the same scopes.
2. Deploy the new key to every caller.
3. Wait for the old key's last request to finish.
4. Revoke the old key in the dashboard.

Both keys work during the overlap. Revocation takes effect immediately, so a
revoked key returns `401` even if it was used seconds earlier.

## Authentication errors

| Status | Code | Meaning |
| --- | --- | --- |
| `401` | `invalid_key` | Key is missing, malformed or revoked |
| `403` | `scope_denied` | Key is valid but lacks the required scope |
| `429` | `rate_limited` | Too many authentication attempts; retry later |

The full list lives in [Error codes](../reference/errors.md#error-codes).

## Next steps

Continue with [events and quotas](events.md#event-envelope) or configure the
[CLI](../reference/cli.md#global-flags).

