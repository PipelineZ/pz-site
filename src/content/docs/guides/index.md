---
title: "How-to guides"
description: "Every task-oriented pz guide, grouped by job: ingesting data, keeping runs reliable, running in production, working with AI agents, and extending pz."
---

Each guide solves one task and shows how to verify the result. If you are new to pz, read the
[Quickstart](/quickstart/) first; the guides assume a project already exists.

## Ingest

- [Extract from an HTTP API](/how-to/extract-from-http-api/): paginated reads, OAuth2 sign-in, POST queries, proxies, and writing back to an endpoint.
- [Download files and exports from an API](/how-to/download-files-from-an-api/): zip archives, dated URLs, and asynchronous export jobs.
- [Call an API once per record](/how-to/call-an-api-per-record/): `for_each` reads for per-parent endpoints, in parallel and safe to resume.
- [Capture changes with CDC](/how-to/capture-changes-with-cdc/): read change feeds from SQL Server and PostgreSQL.
- [Backfill in slices](/how-to/backfill-in-slices/): load history in bounded windows without losing your place.

## Reliability

- [Run checks and retry](/how-to/run-checks-and-retry/): `pz test`, `pz retry`, and what a retry reuses.
- [Tune retries](/how-to/tune-retries/): attempts, backoff, and jitter per connection or per call.
- [Throttle a source](/how-to/throttle-a-source/): rate limits, concurrency caps, and the circuit breaker.
- [Guard against schema changes](/how-to/handle-schema-drift/): validate-time contracts and sink schema policy.
- [Detect source drift at run time](/how-to/schema-drift/): `on_source_drift` and `pz schema accept`.
- [Debug a failed run](/how-to/debug-a-failed-run/): read the event stream, run results, and staged tables.

## Production

- [Secure connection config](/how-to/secure-connection-config/): secrets through environment variables and managed identity.
- [Move state off the local disk](/how-to/remote-state/): SQL Server or HTTP state backends for containers.
- [Run in CI](/how-to/run-in-ci/): a GitHub Actions job that validates and runs a project.
- [Run on a schedule on Windows](/how-to/run-scheduled-on-windows/): Task Scheduler and the wrapper script.
- [Observe runs with Azure Monitor](/how-to/observe-runs-with-azure-monitor/): OpenTelemetry metrics and traces.
- [Inspect and validate](/how-to/inspect-and-validate/): `pz ls`, `pz plan`, and `pz validate --connect`.
- [Preview data](/how-to/preview-data/): a redacted sample of a source or pipeline, from a run or fresh.
- [Try a change safely with a sandbox run](/how-to/try-a-change-in-a-sandbox/): run a flow on a few rows with sinks redirected, and read what a real run would change.
- [Profile the data a node lands](/how-to/profile-the-data-a-node-lands/): row counts, null counts and column statistics per run, and how they change.
- [Trace a column with lineage](/how-to/trace-a-column-with-lineage/): where a column comes from and what depends on it.
- [Apply a fix from a diagnostic](/how-to/apply-a-fix-from-a-diagnostic/): `--show-fixes`, editor quick fixes and `pz_apply_fix`.
- [Keep a project warm for an agent](/how-to/keep-a-project-warm-for-an-agent/): `pz serve` over stdio or HTTP, bearer token, and what it caches.
- [Require approval before a run writes](/how-to/require-approval-before-a-run-writes/): `policy.yml`, the effects hash from `pz plan`, `pz approve` and `--approved-plan`.

## Authoring

- [Set up your editor](/how-to/set-up-your-editor/): connect an LSP client to `pz lsp` for diagnostics, quick fixes, hover and completion.
- [Format a project](/how-to/format-a-project/): `pz fmt` and the house key order.
- [Document a project and generate a catalog](/how-to/document-a-project/): descriptions, owners, `pii`, and `pz docs`.

## AI agents

- [Use pz with an AI agent](/how-to/use-with-an-ai-agent/): the MCP server and what an agent can do with it, including sandbox runs and fixes.

## Extend

- [Use a DuckDB extension](/how-to/use-a-duckdb-extension/): call an extension's functions from pipeline SQL, online or offline.
- [Author a connector](/how-to/author-a-connector/): build, test, and package a connector.

## Related

- [Connectors](/connectors/): per-connector options when a guide points at one.
- [CLI reference](/reference/cli/): the flags the guides use.
