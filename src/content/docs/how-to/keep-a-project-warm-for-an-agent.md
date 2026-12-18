---
title: "Keep a project warm for an agent (pz serve)"
description: "How to run pz serve as a long-lived MCP server over stdio or HTTP, protect it with a bearer token, what it caches between calls, and how runs report progress."
sidebar:
  order: 25
---

This guide shows you how to run `pz serve` (pz 0.27.0): the same MCP tools as `pz mcp`, as a server that stays up and
keeps the opened project warm between calls. Use it when an agent or a tool calls pz often enough that opening and
compiling the project each time matters, or when something other than a spawned child process has to reach it over
HTTP. For a client that just spawns pz, `pz mcp` is still the simplest choice, and it is unchanged.

## Prerequisites

- A project that compiles, and an MCP client that speaks stdio or streamable HTTP.
- Decide the gates first. `pz serve` takes the same `--allow-run` and `--allow-data` as `pz mcp`, and the same
  [`policy.yml`](/concepts/policy-and-approvals/). Nothing here widens them. See
  [Use pz with an AI agent](/how-to/use-with-an-ai-agent/).

## Steps

1. **Start it on loopback.** Run it from the project directory, or pass `--project`. Over a terminal it serves
   streamable HTTP; with `--stdio`, or when stdin is redirected, it serves stdio and writes nothing but protocol
   frames to stdout:

   ```console
   $ pz serve --http --project .
   pz serve: listening on http://127.0.0.1:7433/mcp
   ```

   The address is printed on stderr. The default is `127.0.0.1:7433`; `--listen host:port` changes it. Point the
   client at the `/mcp` URL. Add `--allow-run` or `--allow-data` only if the agent should move or read data.

2. **Require a token to listen beyond loopback.** A host that is not loopback needs a bearer token, or the server
   refuses to start:

   ```console
   $ pz serve --http --listen 0.0.0.0:7433
   error PZ0616: refusing to listen on '0.0.0.0': it is not a loopback address and no bearer token is set
     set PZ_SERVE_TOKEN (or pass --token-file) so every request must carry it, or listen on 127.0.0.1
   ```

   Set `PZ_SERVE_TOKEN`, or write the token to a file and pass `--token-file`, then start again. Every request
   must then carry `Authorization: Bearer <token>`. A token also works on loopback, and is worth setting when other
   users share the machine. pz has no TLS, so put a reverse proxy in front for any network you do not trust.

3. **Know what a refusal looks like.** A request that fails a check is refused before any tool runs, with HTTP 401
   for a token and 403 for an origin or host, and a body in the usual envelope. These are real responses from a
   server started with `PZ_SERVE_TOKEN` set:

   ```console
   $ curl -s -i -X POST http://127.0.0.1:7433/mcp -H 'Content-Type: application/json' -d '{}'
   HTTP/1.1 401 Unauthorized
   WWW-Authenticate: Bearer
   ...
   {"ok":false,"applied":false,"errors":[{"code":"PZ0617","message":"send 'Authorization: Bearer <token>' (the server's PZ_SERVE_TOKEN)","next_step":"authenticate with the server's bearer token and call from an allowed origin"}]}
   $ curl -s -X POST http://127.0.0.1:7433/mcp -H 'Authorization: Bearer <token>' -H 'Origin: https://example.com' -H 'Content-Type: application/json' -d '{}'
   {"ok":false,"applied":false,"errors":[{"code":"PZ0617","message":"Origin 'https://example.com' is not allowed; list it with --allow-origin","next_step":"authenticate with the server's bearer token and call from an allowed origin"}]}
   ```

   The `Origin` and `Host` checks stop a web page in your browser from driving a loopback server: a page on another
   site, and a hostile name that resolves to `127.0.0.1` (DNS rebinding). A call with no `Origin` header, which is
   what a command-line client sends, is not affected. A browser page you trust is listed with `--allow-origin
   https://tool.example.com`, repeated for each one; pages served from loopback are accepted on a loopback listener.

4. **Edit the project and keep asking.** Between calls the server keeps the opened project and its compiled DAG. It
   does not watch files: on every call it hashes the project's `.yml`, `.yaml` and `.sql` files and `pz.lock.json`
   (skipping `.pz`, `.git`, `node_modules`, `bin` and `obj`) and drops the cached project when the hash changed. A
   call after an edit therefore never sees a stale DAG. A call that carries per-call inputs such as `vars` is
   not served from the cache.

5. **Run through it.** With `--allow-run` an agent can call `pz_run`. A run is not cached and does not use the warm
   project: it opens its own session and executes in-process, with its own DuckDB connection and run directory, as
   it does under `pz mcp`. If the client sent a progress token with the call, the run reports MCP
   `notifications/progress`: one when it starts (progress 0 of the node count, with the run id) and one per finished
   node (for example `pipeline stg_orders: success`). Without a token nothing is sent, and the final result is
   the same either way.

## What is and is not cached

| Cached between calls | Not cached |
|---|---|
| The opened project and its compiled DAG, keyed by the content hash above. | Anything a run does: sources, DuckDB, sinks, state. |
| | Calls with `vars`. |
| | Environment variables and the policy environment, which are fixed when the server starts. A change to either needs a restart. |

Data files are not in the hash and are never cached by the project cache: a changed CSV needs no restart.

## The gates are unchanged

`pz serve` offers exactly the tools `pz mcp` would offer with the same flags, so without `--allow-run` there is no
`pz_run`, and without `--allow-data` there is no `pz_preview`. The policy actor is `agent` unless you pass
`--actor human`. An approved plan still needs a person's recorded approval (`PZ0627`). The token and
`Origin` checks decide who may call the server. They do not decide what the tools may do, and a bearer token is
a shared secret, not an identity: anyone who holds it is the agent.

## Verify

- The `listening on` line appears on stderr, and a call with the token returns the tool list. Each result carries
  `structuredContent` and each tool an `outputSchema` (see the
  [MCP contract](/reference/mcp-contract/#structured-content-and-output-schemas)).
- A request with no token is `PZ0617`, and a non-loopback `--listen` with no token does not start.

## Related

- [`pz serve`](/reference/cli/#pz-serve) and [`pz mcp`](/reference/cli/#pz-mcp) in the CLI reference.
- [Use pz with an AI agent](/how-to/use-with-an-ai-agent/)
- [Policy and approvals](/concepts/policy-and-approvals/)
- [Error codes](/reference/error-codes/): `PZ0616` and `PZ0617`.
