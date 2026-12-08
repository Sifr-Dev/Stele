---
title: Errors
description: Error format, the complete error code list, and the retry policy.
order: 60
tags:
  - reference
  - api
updated: 2025-01-06
---

# Errors

Every API error uses the same JSON shape. The CLI maps the same codes to exit
statuses, so scripts can branch on either transport.

## Error format

```json title="Quota exceeded"
{
  "error": {
    "code": "quota_exceeded",
    "message": "monthly quota reached for meter api_calls",
    "request_id": "req_01HZX9A2",
    "retryable": false
  }
}
```

`request_id` is safe to share with support. `message` is for humans and may
change; branch on `code`.

## Error codes

| Code | HTTP | Retryable | Meaning |
| --- | --- | --- | --- |
| `invalid_key` | 401 | no | Key is missing, malformed or revoked |
| `scope_denied` | 403 | no | Key lacks the required scope |
| `invalid_event` | 422 | no | Event failed validation |
| `quota_exceeded` | 429 | no | Project quota is exhausted and overage is blocked |
| `rate_limited` | 429 | yes | Per-key rate limit; retry after `Retry-After` |
| `idempotency_conflict` | 409 | no | Key reused with a different body |
| `internal_error` | 500 | yes | Unexpected server failure |

## Retry policy

Retry only when `retryable` is `true`. Use exponential backoff with jitter,
starting at 250 ms and capping at 30 seconds:

```text title="Backoff schedule"
attempt 1: immediate
attempt 2: 250-500 ms
attempt 3: 500-1000 ms
attempt 4: 1-2 s
attempt 5: 2-4 s
```

Respect `Retry-After` when present; it overrides the computed delay. After five
attempts, surface the error instead of retrying indefinitely.

`quota_exceeded` is not retryable with the same key: either raise the quota or
wait for the next window. The [metering model](../guide/metering.md#quotas-and-overage)
explains how windows are computed.

## Next steps

- [Authentication errors](../api/authentication.md#authentication-errors)
- [CLI exit codes](../reference/cli.md#exit-codes)

