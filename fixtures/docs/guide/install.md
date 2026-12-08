---
title: Install the CLI
description: Install the Lumen command-line client and verify that it can reach the API.
order: 10
tags:
  - install
  - cli
updated: 2025-01-06
---

# Install the CLI

The CLI is a single static binary. The installer verifies the release signature
before it writes anything to disk.

## Requirements

- Linux or macOS on x86-64 or arm64
- A project API key with the `usage:write` scope
- Network access to `api.lumen.example`

## Install with the script

```bash title="Install on Linux or macOS"
curl -fsSL https://get.lumen.example/install.sh | sh
```

The script installs `lumen` into `~/.local/bin` and prints the resolved version.
Set `LUMEN_INSTALL_DIR` to install somewhere else.

## Verify the installation

Run the version check first. It does not contact the API.

```console title="Check the binary"
$ lumen --version
lumen 1.4.0 (linux/amd64)
```

Then authenticate and confirm that the key is accepted:

```bash title="Authenticate"
lumen login
lumen quota show --project demo
```

A `401` here means the key was copied with a trailing newline. See
[Authentication errors](../api/authentication.md#authentication-errors).

## Record the first event

```bash title="Push one unit"
lumen usage push --project demo --meter api_calls --quantity 1
```

The CLI exits `0` when the event is accepted. The server may still return a
quota warning on stderr; warnings do not change the exit code.

## Next steps

Continue with [project configuration](configuration.md#project-configuration) or
return to the [overview](../index.md).

