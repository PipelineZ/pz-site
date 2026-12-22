---
title: "CLI reference"
description: "Every pz command, its options with their defaults, and the CLI's exit codes and output formats."
sidebar:
  order: 1
---

This page lists every `pz` command and its options, transcribed from `pz --help`. Read it when
you need an exact flag or default. For the narrative version of how a run proceeds, see
[How a run works](/concepts/how-a-run-works/).

## Verbs at a glance

| Verb | What it does |
|---|---|
| `pz init` | Scaffold a new project from a built-in template. |
| `pz validate` | Check config and SQL without running anything. |
| `pz compile` | Render pipelines and build the DAG, without running anything; with node names, print the SQL each will run. |
| `pz plan` | Show the execution strategy the engine would use for each node. |
| `pz run` | Execute a flow end to end: read, transform, check, write. With `--sandbox`, change nothing real and report what a run would do. |
| `pz test` | Run data checks and their required ancestors, without writing to sinks or changing state. |
| `pz retry` | Re-run the failed and skipped nodes of the newest run that is not a test. |
| `pz approve` | Record that you reviewed a plan's effects hash, so an agent's `approved_plan` is honoured; list or revoke records (pz 0.27.0). |
| `pz ls` | List every node in the compiled DAG, in topological order. |
| `pz runs` | List prior runs, newest first, with their command (run or test), status, timing, and provenance. |
| `pz preview` | Show a sample of a source or pipeline, from a run or computed fresh. |
| `pz staging query` | Run one read-only SELECT against a finished run's staging. |
| `pz connectors` | List every registered connector and its capabilities. |
| `pz explain` | Explain an error code offline: what raises it and how to fix it. |
| `pz docs` | Write a markdown catalog of the project from its descriptions, owners and lineage, or check documentation coverage. |
| `pz profile` | Show a node's data profile as a run recorded it, with its change against earlier runs. |
| `pz lineage` | Show which columns a node's or a column's values are computed from, and what depends on them. |
| `pz fmt` | Put `connections.yml` and pipeline sidecars into the house key order and move constant `source()`/`sink()` options into `connections.yml`. |
| `pz lsp` | Serve diagnostics, quick fixes, hover and completion to an editor over the Language Server Protocol. |
| `pz serve` | Serve the project's MCP tools as a long-lived server over stdio or streamable HTTP, with a warm project session (pz 0.27.0). |
| `pz metadata` | Write a finished run's `metadata.json`: schemas, profiles, lineage and diagnostics, no data (pz 0.27.0). |
| `pz restore` | Resolve and download declared non-builtin connector packages. |
| `pz connector test` | Run protocol conformance checks against an out-of-process connector. |
| `pz cdc status` | Report change-capture health for every CDC entity. |
| `pz cdc drop` | Drop change-capture state for one CDC entity. |
| `pz clean` | Reclaim disk space from old runs, or remove sandbox runs with `--sandbox`. |
| `pz state show` | Report stored watermark and sync state. |
| `pz state rollback` | Roll a watermark back to a value from a prior run. |
| `pz state set` | Set a watermark's value directly. |
| `pz state clear` | Remove a watermark entry entirely. |
| `pz schema accept` | Accept observed schema drift as the new baseline. |
| `pz mcp` | Serve the project to AI agents over the Model Context Protocol. |
| `pz mcp init` | Write MCP client config and install the pz-pipelines skill. |
| `pz completion` | Print a shell completion script for pz to stdout. |

## Global options

These options are not verb-specific.

| Option | Meaning |
|---|---|
| `-?`, `-h`, `--help` | Show help and usage information. `pz --help` (and a bare `pz`) lists the commands under headings (Start, Author, Run, Inspect, State and CDC, Connectors, Agents and editors) with one line each; `pz <command> --help` lists that command's options. |
| `--version` | Show version information. Top-level only. |
| `--project <project>` | Project directory (default: current directory). Present on nearly every verb below. `pz init` takes a positional directory argument instead, and `pz connector test` takes neither. |

### Policy options

These two exist only on the verbs that evaluate `policy.yml`: `pz run`, `pz plan`, `pz test`,
`pz retry`, `pz preview`, `pz staging query`, `pz approve`, `pz state set`/`rollback`/`clear`,
`pz cdc drop`, `pz mcp` and `pz serve`. Another verb's help does not list them, and passing one
there is a usage error (`PZ0618`).

| Option | Meaning |
|---|---|
| `--env <name>` | The `policy.yml` environment whose rules apply (pz 0.27.0). Falls back to `PZ_ENV`, then `default`. See [Policy and approvals](/concepts/policy-and-approvals/). |
| `--actor <actor>` | Who is acting for `policy.yml`: `human` (default) or `agent` (pz 0.27.0). Falls back to `PZ_ACTOR`. Advisory: whoever holds the shell can change it. |

### Usage errors

A wrong command line gets one code and one format, whatever the verb: an option the verb does
not have, a command pz does not know, a missing or extra argument, or an option value outside
what it accepts. It prints `error PZ0618: ...` with a hint naming the verb's `--help`, and exits
`2`:

```console
$ pz run --all --no-color
error PZ0618: unrecognized option '--no-color' for pz run.
  = hint: run `pz run --help` for its arguments and options
```

## pz init

Scaffold a new project from a built-in template.

```console
$ pz init my-project --template sample
```

| Option | Meaning | Default |
|---|---|---|
| `<name>` | Directory to scaffold into. `.` scaffolds into the current directory. | required |
| `-t`, `--template <template>` | Which built-in template to scaffold. | `minimal` |
| `--list-templates` | List every built-in template and exit; scaffolds nothing. | — |

See also: [Project layout](/concepts/project-layout/), [Quickstart](/quickstart/).

## pz validate

Validate config and SQL without running anything: tiers 1 to 4 (shape, semantics, connector
option schemas, SQL dry-compile). With `--connect`, also probes live connections and schema
drift (tier 5).

```console
$ pz validate --connect
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--vars <vars>` | JSON object of var overrides. | none |
| `--connect` | Also probe connectivity and detect schema drift (tier 5). | off |
| `--no-lock-check` | Skip `pz.lock.json` drift verification against `project.yml`. | off |
| `--show-fixes` | Under each error, list every fix it offers (the first one prints without this flag). The edits themselves are in `--json`. | off |
| `--fix` | Apply every fix that needs no choice (the error offers one fix, and that fix is one edit), then validate again and report what is left. Prints a `fixed <file>:<line>:<col>: <title> (<code>)` line per fix. | off |
| `--overlay <file\|->` | Read unsaved editor buffers over the project, from a JSON file or `-` for stdin (pz 0.30.0). Nothing is written. See [Unsaved buffers](#unsaved-buffers---overlay). | none. Not with `--fix` or `--connect` (`PZ0619`). |
| `--json` | Print one JSON line, the [MCP envelope](#json-output), instead of text. | off |

See also: [Apply a fix from a diagnostic](/how-to/apply-a-fix-from-a-diagnostic/), [Validation and errors](/concepts/validation-and-errors/), [Error codes](/reference/error-codes/).

## pz compile

Render pipelines, build the DAG, and write `.pz/target` artifacts. Does not execute anything.
With node names (pz 0.30.0), print the SQL each node will run instead, and write nothing.

```console
$ pz compile
$ pz compile orders_enriched raw.orders
```

| Option | Meaning | Default |
|---|---|---|
| `<node>...` | Print the SQL these nodes will run: a canonical name such as `raw.orders`, or an internal node name. An unknown name is `PZ0210`, with the nearest name as a hint. | none |
| `--project <project>` | Project directory. | current directory |
| `--vars <vars>` | JSON object of var overrides. | none |
| `--select <select>` | dbt-style node selector restricting which nodes are processed. Not together with node names (`PZ0216`). | none |
| `--show-fixes` | Under each error, list every fix it offers (the first one prints without this flag). The edits themselves are in `--json`. | off |
| `--overlay <file\|->` | Read unsaved editor buffers over the project, from a JSON file or `-` for stdin (pz 0.30.0). Nothing is written. See [Unsaved buffers](#unsaved-buffers---overlay). | none |
| `--json` | Print one JSON line, the [MCP envelope](#json-output), instead of text. | off |

With node names, pz compiles the project with every `env()` and `${NAME}` rendered as the placeholder
`pzvar_NAME`, never its value, and prints each node as a `-- <canonical name> (<kind>, <file>)` header
followed by its SQL:

- a pipeline: its rendered SQL, with a `watermark()` shown as `'<watermark connection.entity>'`, the
  value a run reads from state;
- a check: the statement that counts its violations (the check fails when the count is above zero);
- a source load or sink write: no SQL, since it moves data through a connector; a note says what it
  reads or writes.

With `--json`, `result` is `{"nodes":[{"id","name","label","kind","file","sql","verbatim","note"}],"notices":[...]}`.
`kind` is `source_load`, `pipeline`, `check` or `sink_write`; `sql` is null for a source load or sink
write; `verbatim` is true when a pipeline's SQL is its file rendered line for line, so a line of `sql`
is the same line of `file`.

See also: [Apply a fix from a diagnostic](/how-to/apply-a-fix-from-a-diagnostic/), [How a run works](/concepts/how-a-run-works/).

## pz plan

Show the per-node execution strategy the engine would use, and why: native scan or copy versus
the universal batch path, or the spool (`spool`: DuckDB writes local files that the connector delivers, as `sftp` does). Always compiles the full project and writes `.pz/target/plan.json`;
names, `--select`, and `--all` only filter the printed table. The selection also tells the planner
which nodes `pz run` with the same selection would execute, so a connector's plan-time refusal
([`PZ0353`](/reference/error-codes/)) on a node outside it is recorded in `plan.json`, not raised.

```console
$ pz plan orders_enriched
```

Since pz 0.12.0, a `native_scan` node reports its pushdown like any other read. A native scan
applies the pipeline's column projection and filter in DuckDB, and the printed row ends with
the counts, for example `[pushed: 3 columns + filter]`; `plan.json` carries the same figures as
`pushdown` (`columns_pushed`, `predicate_pushed`). The filter's text is never printed. Because a
native scan stages only the pushed columns and the rows that match, a native `SourceLoad`'s `rows`
in `run_results.json` and in the NDJSON `node_completed` event is the number of filtered staged
rows, not the size of the source.

| Option | Meaning | Default |
|---|---|---|
| `<names>` | Flow name(s): filter the printed table to each node plus every ancestor and descendant. | every node |
| `--project <project>` | Project directory. | current directory |
| `--vars <vars>` | JSON object of var overrides. | none |
| `--select <select>` | dbt-style node selector restricting which nodes are processed. | none |
| `--all` | Select the whole project. Required for bare `pz run` when the project has 2+ independent flows. | — |
| `--no-lock-check` | Skip `pz.lock.json` drift verification against `project.yml`. | off |
| `--full-refresh` | Plan the effects of `pz run --full-refresh`, so the hash to approve matches that run (pz 0.27.0). | off |
| `--json` | Print one JSON line, the [MCP envelope](#json-output), instead of text. | off |

From pz 0.27.0 every plan carries the effects a run of the selection would have (`effects`) and their hash
(`effects_hash`; `effectsHash` in `plan.json`): each sink write with its strategy, and the watermark and sync
state an incremental or cdc source would advance. In a project with a `policy.yml`, the text output ends with an
`effects:` line and one `policy:` line per refusal or approval the rules give for the actor and environment;
`--json` adds a `policy` array. A project without a `policy.yml` prints nothing extra. See
[Policy and approvals](/concepts/policy-and-approvals/).

See also: [How a run works](/concepts/how-a-run-works/), [Selecting nodes](/concepts/selecting-nodes/).

## pz run

Execute a flow end to end: load sources, run pipelines and checks, write sinks. `pz run <name>`
runs the flow through that node. With two or more independent flows, bare `pz run` is an error
(`PZ0215`): name a flow, pass `--select`, or pass `--all`.

```console
$ pz run orders_enriched --full-refresh
```

| Option | Meaning | Default |
|---|---|---|
| `<names>` | Flow name(s): each runs that node plus every ancestor and descendant. Exact node names only. | none |
| `--project <project>` | Project directory. | current directory |
| `--vars <vars>` | JSON object of var overrides. | none |
| `--fail-fast` | Cancel remaining nodes as soon as one fails. | off |
| `--full-refresh` | Ignore stored watermarks and sync state for this run; capture and advancement still run and re-establish them from the full extract. With `--until-caught-up`, the first pass only. | off |
| `--until-caught-up` | Repeat the run while any windowed source with a stop (`until`, or a SQL ceiling) reports `caughtUp: false`. Each pass is a full run. Stops when every such source has caught up (exit `0`), a pass fails (its exit code), on a stop signal (`3`), or at `--max-runs` (`0`); with no such source it runs once. Ends with a `note: until-caught-up: …` line. See [Backfill in slices](/how-to/backfill-in-slices/). | off |
| `--max-runs <n>` | With `--until-caught-up`: the most passes to run. Without it, or below `1`, it's a usage error (exit `2`). | `100` |
| `--select <select>` | dbt-style node selector restricting which nodes are processed. | none |
| `--all` | Select the whole project. Required when the project has 2+ independent flows. | — |
| `--no-lock-check` | Skip `pz.lock.json` drift verification against `project.yml`. | off |
| `--log-format <log-format>` | Output format: `text` or `json` (NDJSON, one object per run event). | `text` |
| `--log-sql` | Publish a [`node_sql`](/reference/events/#node_sql) event with the exact statement each pipeline node and `custom_sql` check hands DuckDB, once per attempt, before it runs. Needs `--log-format json` (otherwise exit `2`). The text can carry values `env()` inlined: mask it before showing or storing it. | off |
| `--otel-endpoint <otel-endpoint>` | OTLP/grpc collector endpoint (absolute `http(s)` URL). Falls back to `PZ_OTEL_ENDPOINT` when no `--otel-*` flag is given. | none |
| `--otel-protocol <otel-protocol>` | `grpc` (default) or `http/protobuf`. Falls back to `PZ_OTEL_PROTOCOL` when no `--otel-*` flag is given. | `grpc` |
| `--otel-traces-endpoint <url>` | `http/protobuf` only: the full traces URL, used as-is. Falls back to `PZ_OTEL_TRACES_ENDPOINT` when no `--otel-*` flag is given. | none |
| `--otel-metrics-endpoint <url>` | `http/protobuf` only: the full metrics URL, used as-is. Falls back to `PZ_OTEL_METRICS_ENDPOINT` when no `--otel-*` flag is given. | none |
| `--otel-headers-file <path>` | `http/protobuf` only: a file of `Name=value` header lines, re-read before every export. Falls back to `PZ_OTEL_HEADERS_FILE` when no `--otel-*` flag is given. | none |
| `--state-url <state-url>` | Run-scoped HTTP state endpoint (absolute `http(s)` URL). Outranks `project.yml`'s `state:` and `PZ_STATE_*`. | none |
| `--sandbox` | Run the selected flow for real, but change nothing real: every source read is capped at `--slice` rows, every sink writes to a DuckDB file under `.pz/sandbox/<run-id>/` instead of its target, cdc datasets are read as snapshots, and state is read-only. Ends with a change report. Cannot be combined with `--until-caught-up` (exit `2`). | off |
| `--slice <n>` | With `--sandbox`: the most rows each source read lands, 1 to 100000. A value outside that range is `PZ0550`. Without `--sandbox` it is a usage error (exit `2`). | `100` |
| `--compare` | With `--sandbox`: read each real sink's row count and columns through its own connector (read only), report the count next to the sandbox's and diff the columns against the sandbox's (pz 0.28.0). A default `localfiles` sink is read where it writes, `<root>/<entity>/`. Without `--sandbox` it is a usage error (exit `2`). | off |
| `--approved-plan <hash>` | The `effectsHash` from `pz plan --json` that a person reviewed (pz 0.27.0). The run is refused (`PZ0625`) before any source is read unless its effects hash to exactly this, and a `policy.yml` `approval` rule (`PZ0623`) is satisfied only by it. For the agent actor the hash also needs a record from `pz approve` (`PZ0627`). A sandbox run never needs one. | none |

A sandbox run (pz 0.26.0) is described in [Try a change safely with a sandbox run](/how-to/try-a-change-in-a-sandbox/).
It keeps its own run directory, so `pz runs`, `pz retry` and `pz clean` (without `--sandbox`) never see it.
After the run summary it prints the change report: first its `summary` (pz 0.28.0), a headline and one line per
output saying which columns it gains, loses or retypes and how many rows it would write, then four blocks
(Effects, Schema, Data, Plan). It writes `change_report.json` next to the run's `run_results.json`. With
`--log-format json` stdout carries run events only (pz 0.28.0); the stream ends with `change_report_written`,
which names the file to read. The report is information: the exit code follows node and check
failures alone. The newest 5 sandbox runs are kept; older ones are removed when the next sandbox run starts.

See also: [How a run works](/concepts/how-a-run-works/), [Delivery guarantees](/concepts/delivery-guarantees/).

## pz test

Run data checks (`not_null`, `unique`, `row_count`, `freshness`, `accepted_values`, `custom_sql`)
and their required ancestors, the owning pipeline and its sources, without executing any sink.

Read-only: a test records its own run and changes no state. A cdc dataset is read as a full
snapshot (no replication slot is touched); an incremental or feed dataset reads from its stored
position, and nothing advances. No schema baseline, watermark, sync token or `.pz/target/plan.json`
is written, and no earlier run is swept. A SQL Server state store's schema is never created or
migrated: a store that is not at this pz's version is refused with `PZ0549`. Known exception: a
Kafka source still commits its consumer-group offsets. A test's `run_results.json` carries
`"command": "test"`, which `pz retry` uses to look past it.

```console
$ pz test --select tag:daily
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--vars <vars>` | JSON object of var overrides. | none |
| `--select <select>` | dbt-style node selector narrowing which checks run. | none |
| `--no-lock-check` | Skip `pz.lock.json` drift verification against `project.yml`. | off |
| `--log-format <log-format>` | Output format: `text` or `json`. | `text` |
| `--otel-endpoint <otel-endpoint>` | OTLP/grpc collector endpoint. Falls back to `PZ_OTEL_ENDPOINT` when no `--otel-*` flag is given. | none |
| `--otel-protocol <otel-protocol>` | `grpc` (default) or `http/protobuf`. Falls back to `PZ_OTEL_PROTOCOL` when no `--otel-*` flag is given. | `grpc` |
| `--otel-traces-endpoint <url>` | `http/protobuf` only: the full traces URL, used as-is. Falls back to `PZ_OTEL_TRACES_ENDPOINT` when no `--otel-*` flag is given. | none |
| `--otel-metrics-endpoint <url>` | `http/protobuf` only: the full metrics URL, used as-is. Falls back to `PZ_OTEL_METRICS_ENDPOINT` when no `--otel-*` flag is given. | none |
| `--otel-headers-file <path>` | `http/protobuf` only: a file of `Name=value` header lines, re-read before every export. Falls back to `PZ_OTEL_HEADERS_FILE` when no `--otel-*` flag is given. | none |
| `--state-url <state-url>` | Run-scoped HTTP state endpoint. | none |

See also: [Checks](/concepts/checks/).

## pz retry

Re-run the failed and skipped nodes of the newest run that is not a `pz test`, plus their
required ancestors, against the current project. A test changed no state, so retry looks past
it. A run recorded in a SQL Server state store before the store kept the command cannot be told
apart from a test; retry treats it as a run and prints a note saying so. Takes no `--select` or
`--vars`: retry re-runs the prior intent verbatim.

`--run <runId>` retries another run (pz 0.29.0). An id that names no run, or a `pz test`, is
[`PZ0502`](/errors/pz0502/). When a newer run already ran again any node the retry would run, it
refuses with [`PZ0552`](/errors/pz0552/): retrying would repeat that work, and an append output
would get the rows twice. Otherwise it runs, reading sources again rather than reusing the older
run's staged data, and prints a note saying the run is not the newest.

```console
$ pz retry --fail-fast
$ pz retry --run 20261220T101500123Z-3f9a
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--run <runId>` | The run to retry, an id from [`pz runs`](#pz-runs) (pz 0.29.0). | the newest run that is not a test |
| `--fail-fast` | Cancel remaining nodes as soon as one fails. | off |
| `--full-refresh` | Ignore stored watermarks for this invocation; capture and watermark advancement still run and re-establish them from the full extract. | off |
| `--approved-plan <hash>` | As for [`pz run`](#pz-run) (pz 0.27.0). | none |
| `--no-lock-check` | Skip `pz.lock.json` drift verification against `project.yml`. | off |
| `--log-format <log-format>` | Output format: `text` or `json`. | `text` |
| `--log-sql` | Publish a [`node_sql`](/reference/events/#node_sql) event with the exact statement each pipeline node and `custom_sql` check hands DuckDB, once per attempt, before it runs. Needs `--log-format json` (otherwise exit `2`). The text can carry values `env()` inlined: mask it before showing or storing it. | off |
| `--otel-endpoint <otel-endpoint>` | OTLP/grpc collector endpoint. Falls back to `PZ_OTEL_ENDPOINT` when no `--otel-*` flag is given. | none |
| `--otel-protocol <otel-protocol>` | `grpc` (default) or `http/protobuf`. Falls back to `PZ_OTEL_PROTOCOL` when no `--otel-*` flag is given. | `grpc` |
| `--otel-traces-endpoint <url>` | `http/protobuf` only: the full traces URL, used as-is. Falls back to `PZ_OTEL_TRACES_ENDPOINT` when no `--otel-*` flag is given. | none |
| `--otel-metrics-endpoint <url>` | `http/protobuf` only: the full metrics URL, used as-is. Falls back to `PZ_OTEL_METRICS_ENDPOINT` when no `--otel-*` flag is given. | none |
| `--otel-headers-file <path>` | `http/protobuf` only: a file of `Name=value` header lines, re-read before every export. Falls back to `PZ_OTEL_HEADERS_FILE` when no `--otel-*` flag is given. | none |
| `--state-url <state-url>` | Run-scoped HTTP state endpoint. | none |

See also: [Delivery guarantees](/concepts/delivery-guarantees/).

## pz ls

List every node in the compiled DAG, in topological order.

```console
$ pz ls --select +orders_enriched
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--vars <vars>` | JSON object of var overrides. | none |
| `--select <select>` | dbt-style node selector restricting which nodes are processed. | none |
| `--overlay <file\|->` | Read unsaved editor buffers over the project, from a JSON file or `-` for stdin (pz 0.30.0). Nothing is written. See [Unsaved buffers](#unsaved-buffers---overlay). | none |
| `--json` | Print one JSON line, the [MCP envelope](#json-output), instead of text. | off |

Since pz 0.30.0 the text output's `name` column shows each node's canonical name (`raw.orders`); see
[Selecting nodes](/concepts/selecting-nodes/#canonical-names).

With `--json`, `result` is `{"nodes":[{"id","name","kind","dependsOn","tags","file"}]}`, in the same
topological order as the text output. `kind` is spelled as in `pz_compile` (`SourceLoad`, `Pipeline`,
`Check`, `SinkWrite`), `dependsOn` holds node names, and `tags` and `file` are what the node declares
(`file` is project-relative).

See also: [Selecting nodes](/concepts/selecting-nodes/).

## pz runs

List prior runs, newest first, with their command (`run` or `test`), status, timing, and
provenance (how many nodes were `reused` or `carried_forward` from an earlier run). The command is
`?` in the table, and `null` in `--json`, for a run recorded in a SQL Server state store before
the store kept it. Reads only `state:` out of `project.yml`, the
same way `pz clean` does, so a broken pipeline or connections.yml never stops it reporting what
already ran. Works identically under a remote state backend.

```console
$ pz runs --limit 5
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--json` | Print one JSON object per run (NDJSON) instead of a table. | off |
| `--limit <limit>` | Show only the N most recent runs. Must be 1 or greater (`PZ0534`). | all |

See also: [How a run works](/concepts/how-a-run-works/).

## pz preview

Show a small sample of one source or pipeline node: from a finished run's staging, or computed
fresh from the current project. Columns marked `redact: true` show `•••` in every row. Since pz
0.30.0 a mark applies across the project: a column marked on any node (a source, an entity, an
ephemeral pipeline) shows `•••` wherever a column of that name appears, also where it passes
through a pipeline that does not mark it. With `--actor agent`, columns marked `pii: true` are
masked too, as `pz_preview` masks them.

```console
$ pz preview stg_customers --run 20260902T094011003Z-7c2a
$ pz preview stg_customers --run-dir /backups/runs/20260902T094011003Z-7c2a --json
$ pz preview stg_customers --fresh --slice 500
```

Give exactly one of three modes:

- `--run <id>` reads `.pz/runs/<id>/staging.duckdb` under the project directory, read-only.
- `--run-dir <path>` reads a run directory directly. It needs no project files: `pz run` and
  `pz retry` record in the run's `staging.duckdb` which relation holds each node and which
  columns are marked, so a copied run directory is enough. A run directory that lies under a
  project's `.pz/runs` (symlinks resolved) belongs to that project and is treated like `--run`:
  its policy and marks apply, and a `--project` that names a different project is refused.
  A copied run directory that no project owns is refused with `--actor agent`.
- With `--run`, or a run directory a project owns, what the project marks now applies on top of
  what the run recorded. While the project does not compile, which columns are marked cannot be
  settled and the preview is refused (`PZ0537`).
- `--fresh` compiles the current project and runs the node and its ancestors in a throwaway
  in-memory DuckDB, reading at most `--slice` rows from each source.

| Option | Meaning | Default |
|---|---|---|
| `<node>` | A source or pipeline node name, as `pz ls` prints it. | required |
| `--run <id>` | Read a finished run's staging: `.pz/runs/<id>`. The id must be a plain directory name. | none |
| `--run-dir <path>` | Read a run directory directly; needs no project files. | none |
| `--fresh` | Compute the node now from a slice of each source. | off |
| `--limit <n>` | Rows to show, `1` to `500`. | `50` |
| `--slice <n>` | With `--fresh` only: rows read per source, `1` to `100000`. | `1000` |
| `--json` | Print one JSON object on stdout instead of a table. | off |
| `--project <project>` | Project directory. | current directory |
| `--vars <vars>` | With `--fresh` only: JSON object of var overrides. A run's values are already in its staging. | none |

The sample has no `order by`: it is a sample, not the first rows by any key.

**From a run.** Source nodes and `table` and `view` pipelines are previewable from a run. An
ephemeral pipeline is inlined into its readers and never stored, so it can be previewed only with
`--fresh` (`PZ0538`). A run written by a pz older than 0.17.0 has no preview index and reports
`PZ0537`, as does a run directory whose `staging.duckdb` was cleaned, a run still in progress,
and a node that did not run or failed in that run.

**Fresh.** `--fresh` never runs a sink or a check, and never reads or writes state: no
watermark, sync token or cdc slot is touched, sources are read from the start, `--state-url` and
`PZ_STATE_URL` play no part, and no `.pz/runs` directory is written. A `cdc` dataset is read as a
plain snapshot. Because each source stops after `--slice` rows, joins can match fewer rows than a
real run would and totals can look thin. Marks come from the current project files.

A sink or a check is never previewable, in either mode (`PZ0538`).

**Output.** Without `--json`, a plain text table: a marked column's header reads
`<name> (redacted)`, a null shows as `NULL`, control characters in values are escaped, and the
last line gives `<shown> of <total> rows` (from a run) or notes that the rows were computed from
a slice (fresh). With `--json`, stdout is exactly one object, with its fields in this order:

```json
{"node":"stg_customers","mode":"run","runId":"20260902T094011003Z-7c2a",
 "columns":[{"name":"id","type":"INTEGER","redacted":false},{"name":"email","type":"VARCHAR","redacted":true}],
 "rows":[[101,"•••"],[102,"•••"]],
 "totalRows":12408,"limit":50,"sliced":false}
```

| Field | Meaning |
|---|---|
| `node` | The node name asked for. |
| `mode` | `run` or `fresh`. |
| `runId` | The `--run` id; `null` with `--run-dir` or `--fresh`. |
| `columns` | One `{ name, type, redacted }` per column, in order. `type` is the DuckDB type. |
| `rows` | One array of cells per row, in column order. |
| `totalRows` | The relation's row count in `run` mode; `null` in `fresh` mode. |
| `limit` | The `--limit` in effect. |
| `sliced` | `true` in `fresh` mode, `false` from a run. |

Cells: JSON numbers, booleans and `null` appear as themselves; every other value is a string. A
number JSON cannot spell (`NaN`, infinity) is a string. A string longer than 200 characters keeps
its first 200 characters followed by `…`. Every cell of a redacted column is the string `"•••"`,
nulls included.

On failure with `--json`, stdout is `{"error":{"code":"PZ####","message":"..."}}`; the error also
prints on stderr.

| Exit | When |
|---|---|
| `0` | The sample printed. |
| `1` | With `--fresh`, a node failed; the error carries that node's own code. |
| `2` | `PZ0537`, `PZ0538`, `PZ0539`, an unknown node (`PZ0210`), or a project configuration error. |
| `3` | An unexpected failure. |

See also: [Preview data](/how-to/preview-data/), [Pipeline config](/reference/pipeline-config/#columns).

## pz staging query

Runs one read-only SELECT against a finished run's `staging.duckdb`: join and filter what the run
staged, where [`pz preview`](#pz-preview) samples one node. Every source's landed rows and every
pipeline's output are tables named `staging.<name>`.

```console
$ pz staging query --run 20261123T165230019Z-3af8 \
    --sql "select status, count(*) n, sum(amount) total from staging.stg_orders group by all order by n desc"
status    n  total
--------  -  -----
shipped   2  41.25
returned  1  42.0
2 rows
```

| Option | Meaning |
|---|---|
| `--run <id>` | Query `.pz/runs/<id>`. Give exactly one of `--run` and `--run-dir`. |
| `--run-dir <path>` | Query a run directory directly; needs no project files. |
| `--sql <select>` | One SELECT, or `WITH … SELECT`. A trailing `;` is fine. Required. |
| `--limit <n>` | Rows to return, 1-500. Default 50. |
| `--json` | Print one JSON object instead of a table. |
| `--project <dir>` | Project directory. Default: the current directory. |

- **Reads the run's tables, and nothing else.** The query runs in the same session `pz preview --run`
  reads with: the file is attached read-only, and filesystem and network access are switched off
  and locked before the query runs. A write, DDL, several statements, a `PRAGMA`, or reading any
  other file or URL fails with `PZ0545`.
- **Rows come in the query's own order.** With more rows than `--limit`, the first `--limit` are
  printed and the output says so (`truncated` in JSON).
- **`redact: true` marks do not apply.** A query can join, rename and compute columns, so there is
  no node column to attach a mark to. Since pz 0.30.0 an agent (`--actor agent` or
  `PZ_ACTOR=agent`) is refused (`PZ0612`) before any SQL runs while any column is marked
  anywhere in the project, as `pz_staging_query` refuses it.
- `select * from duckdb_tables()` lists what the run staged.

With `--json`, stdout is exactly one object, with its fields in this order:

```json
{"runId":"20261123T165230019Z-3af8",
 "columns":[{"name":"customer_id","type":"BIGINT"},{"name":"total","type":"DOUBLE"}],
 "rows":[[1,67.5],[2,15.75]],
 "limit":50,"truncated":false}
```

| Field | Meaning |
|---|---|
| `runId` | The `--run` id; `null` with `--run-dir`. |
| `columns` | One `{ name, type }` per column, in order. `type` is the DuckDB type. Duplicate output names come back renamed (`id`, `id_1`). |
| `rows` | One array of cells per row, formatted exactly as [`pz preview --json`](#pz-preview) formats them. |
| `limit` | The `--limit` in effect. |
| `truncated` | `true` when the query returned more rows than `limit`. |

On failure with `--json`, stdout is `{"error":{"code":"PZ####","message":"..."}}`; the error also
prints on stderr.

| Exit | When |
|---|---|
| `0` | The rows printed. |
| `2` | `PZ0543` (no such run, cleaned, or still in progress), `PZ0544` (an option rule), or `PZ0545` (the SQL did not run). |
| `3` | An unexpected failure. |

## pz connectors

List every registered connector, builtin and restored, with its capabilities and tiers.

```console
$ pz connectors
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--vars <vars>` | JSON object of var overrides. | none |
| `--json` | Print one JSON line, the [MCP envelope](#json-output), instead of text. | off |

With `--json`, `result` is `{"connectors":[{"name","package","version","builtin","sdk","capabilities","tiers"}]}`:
one entry per registered connector, with the same facts the text table prints.

See also: [Connectors](/concepts/connectors/).

## pz explain

Explain a PZ error code from the catalog built into `pz`: its name, its area, what raises it, and
how to fix it. Offline, and needs no project.

```console
$ pz explain PZ0214
$ pz explain --all
```

The code may be written `PZ0214`, `pz0214` or `0214`. A string that is not a known code exits `2`
with `PZ0613`, naming the nearest code when one is a single edit away. Running with neither a code
nor `--all` is also `PZ0613`.

| Option | Meaning | Default |
|---|---|---|
| `<code>` | The error code to explain. | required unless `--all` |
| `--all` | List every code, one per line: code, area and name. | off |
| `--json` | Print one JSON line, the [MCP envelope](#json-output). | off |

Since pz 0.29.0 the answer ends with how to fix it, whether running again can help (`yes`, `no` or
`depends`) and the code's page on this site:

```console
$ pz explain PZ0506
PZ0506  BreakerOpen  (runtime)

A node's owning source/sink instance CircuitBreaker is Open (or stayed Open through the executor gate's bounded MaxOpenWaits give-up) -- the connector was never invoked for this attempt.

fix: Wait for the connector's circuit breaker to cool down, then `pz retry`; if it keeps opening, fix what the earlier connector failures point at.
retryable: yes (running again with no change can succeed)
docs: https://pipelinez.dev/errors/pz0506/
```

With `--json`, `result` is `{"code","name","area","description","fix","retryable","docsUrl"}` for
one code and `{"codes":[...]}`, each entry with those fields, for `--all` (`fix`, `retryable` and
`docsUrl` since pz 0.29.0). This is what the MCP tool `pz_explain` returns. The full list is also on
the [Error codes](/reference/error-codes/) page, and every code has a page of its own.

See also: [Error codes](/reference/error-codes/), [MCP contract](/reference/mcp-contract/).

## pz docs

Write a markdown catalog of the project: an index, one page per node and per connection, and a lineage
diagram, built from the descriptions, owners and column notes the project declares. The catalog comes
from the analysed project (no connectors, no network) and is byte-stable: no timestamps, so a committed
catalog changes only when the project does. New in pz 0.26.0.

```console
$ pz docs
$ pz docs --out docs/catalog --runs
$ pz docs --check-coverage --min 80
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--out <dir>` | Output directory. | `.pz/docs` under the project |
| `--runs` | Add the latest run's status and row count to each node page. | off |
| `--check-coverage` | Write nothing; report documentation coverage and exit `2` (`PZ0152`) when under `--min`. | off |
| `--min <percent>` | With `--check-coverage`: the percentage of nodes, and of their known columns, that must have a description. | `100` |

Text the project did not write reads `_undocumented_`. See
[Document a project and generate a catalog](/how-to/document-a-project/).

## pz profile

Show a node's data profile as a finished run recorded it: the row count and each column's null
count, and for a `full` profile also min, max, approximate distinct count, mean, median and the most
frequent values of low-cardinality columns. Only nodes that opted in with
[`profile:`](/how-to/profile-the-data-a-node-lands/) have one. It reads run artifacts and does not open DuckDB,
unless `--recompute` is given.

```console
$ pz profile latest src_raw__orders
$ pz profile latest stg_orders.amount --history 5
$ pz profile 20261201T081500Z-3f9a stg_orders --recompute --json
```

| Option | Meaning | Default |
|---|---|---|
| `<run>` | A run id (see `pz runs`), or `latest`. | required |
| `<node>[.<column>]` | A source or pipeline node name as the run summary prints it (a source is `src_<connection>__<entity>`), optionally narrowed to one column. | required |
| `--project <project>` | Project directory. | current directory |
| `--history <n>` | Also list the node's profile in this many earlier runs, 0 to 50, with the row-count change against the previous run. | `0` |
| `--recompute` | Compute a fresh `full` profile from the run's retained `staging.duckdb`. This scans the table again, so it needs the run's staging to still exist (see `pz clean`). | off |
| `--env <name>`, `--actor <human\|agent>` | The policy scope (since 0.30.0): an agent is shown no value of a `pii: true` column. | `PZ_ENV`, `PZ_ACTOR` |
| `--json` | Print one JSON object instead of a table. | off |

A run, node, recorded profile or column that does not exist is `PZ0370` (exit `2`). A `--history`
outside 0 to 50 is a usage error. `pz profile` is new in pz 0.26.0. See [Profile the data a node lands](/how-to/profile-the-data-a-node-lands/).

## pz lineage

Show column-level lineage (pz 0.26.0): which upstream columns a node's (or one column's) values are computed
from, and which downstream columns depend on them. Read-only: it compiles the project and reads the
pipelines' SQL through DuckDB's own parser, with no run, no connector I/O and nothing written.

```console
$ pz lineage orders_enriched
$ pz lineage orders_enriched.total --downstream
$ pz lineage raw.orders --downstream --depth 2
```

The argument is a pipeline name, or `connection.entity` for a source or a sink, optionally followed
by `.column`. With a node alone the default direction is upstream; with a column it is both.

| Option | Meaning | Default |
|---|---|---|
| `<node>[.<column>]` | The node or column to start from. | required |
| `--project <project>` | Project directory. | current directory |
| `--upstream` | Only what the node (or column) is computed from. Cannot be combined with `--downstream`. | off |
| `--downstream` | Only what is computed from the node (or column). | off |
| `--depth <n>` | Follow at most this many hops. | all |
| `--json` | Print one JSON line, the [MCP envelope](#json-output). `result` is the same as the `pz_lineage` tool's. | off |

Each line is one edge group, indented by hop: `orders.total <- [derived] stg_orders.amount, stg_orders.tax`.
The tag is the column's class, or its role. The classes are:

- `direct`: a bare reference to one input column.
- `derived`: an expression, `CASE`, function, cast or window function over input columns (a window function prints as `derived via window`).
- `aggregated`: an aggregate.
- `opaque`: a construct the analysis does not classify. The line starts with `?` and carries its reason. An opaque column lists every column in scope as a flagged superset; it is never a guess.

Columns used only to filter, join, group or order are reported with the roles `filter` and `join`
rather than as output columns. The opaque reasons are listed in
[Trace a column with lineage](/how-to/trace-a-column-with-lineage/): `recursive_cte`, `table_function`, `pivot`,
`unknown_function`, `columns_expression`, `lambda_expression`, `positional_reference`, `lateral_reference`,
`ambiguous_column`, `unresolved_column`, `unresolved_relation`, `unbound_star`, `star_form`,
`unbound_natural_join`, `unbound_using`, `set_operation_arity` and `unsupported_query_node`.
A source without a `columns:` contract has no known columns until a run has observed them.

An unknown node is `PZ0630`, an unknown column `PZ0631`, and `--upstream` with `--downstream`, an
unknown direction or a negative depth is `PZ0632`. All exit `2`.

See also: [Trace a column with lineage](/how-to/trace-a-column-with-lineage/).

## pz fmt

New in pz 0.26.0. Put `connections.yml` and the pipeline sidecars into one house form, and move the constant options of
`source()`/`sink()` calls into `entities: <e>: read:`/`write:` in `connections.yml`. It plans plain text
edits over the original files rather than re-emitting YAML, so comments, quoting, blank lines and line
endings are kept. Without `--check` it writes in place.

```console
$ pz fmt
$ pz fmt --check --diff
$ pz fmt connections.yml --explain
```

| Option | Meaning | Default |
|---|---|---|
| `[paths]` | Files or directories to format. A path outside the project, or one that is neither a file nor a directory, is `PZ0615`. | the whole project |
| `--project <project>` | Project directory. | current directory |
| `--check` | Write nothing; print the unified diff and exit `1` if any file would change. | off |
| `--diff` | Print the unified diff of every change, also when writing. | off |
| `--explain` | Say what was moved and what was left alone, and why. | off |
| `--force` | Format a project that does not compile: key order only, no moves, no equivalence check. | off |
| `--json` | Print one JSON line, the [MCP envelope](#json-output), with the whole format as one fix (`result.fix.edits`, the shape of a diagnostic's fix) and `applied`. | off |

Exit codes: `0` when the project is formatted (or was just formatted), `1` for `--check` when a file
would change, `2` when the project does not load or compile (without `--force`) or when the format was
refused (`PZ0615`). Before it writes, `pz fmt` compiles the result in a scratch copy and requires the same
manifest (node ids and options) and a second pass with nothing left to do; a move that fails is retried
as key order only, and one that still fails is refused with nothing written. There is no MCP tool for it.

See also: [Format a project](/how-to/format-a-project/).

## pz lsp

New in pz 0.26.0. Serve a Language Server (LSP 3.17) over stdio for the project the edited file belongs to (the nearest
`project.yml` upward). Stdout carries only protocol frames.

```console
$ pz lsp
$ pz lsp --log /tmp/pz-lsp.log
```

| Option | Meaning | Default |
|---|---|---|
| `--log <file>` | Append the server's own log lines to this file instead of stderr. | stderr |

The server provides diagnostics, quick fixes, hover, completion and, since pz 0.30.0, go to
definition (a `ref()` to the pipeline's file, a `source()` or `sink()` to the entity in
`connections.yml`). Since 0.30.0 diagnostics follow what you type: the server analyses the open
buffers laid over the saved project, 300 ms after you stop typing, as [`--overlay`](#unsaved-buffers---overlay) does. See [Set up your editor](/how-to/set-up-your-editor/) for what
each feature does and how to attach the server in VS Code, Neovim and Helix.

## pz approve

Record that you reviewed a plan (pz 0.27.0). An agent's `--approved-plan` or `approved_plan` is honoured only for an
effects hash recorded here, because an agent can compute the hash itself. `pz approve` writes
`.pz/approvals/<hex digest>.json` with the hash, who approved (`human:<os user>`), the note, and the creation and
expiry times. It never recomputes anything: you read `pz plan`, and name the hash you read. Run it in a shell the
agent does not control; with the agent actor it is refused (`PZ0628`). See
[Require approval before a run writes](/how-to/require-approval-before-a-run-writes/).

```console
$ pz approve sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f --note "reviewed pz plan" --expires 2h
approved sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f until 2026-12-18T15:26:13Z
```

| Option | Meaning | Default |
|---|---|---|
| `<effects-hash>` | The `effectsHash` from `pz plan --json`: `sha256:` and 64 hex digits. | required, unless `--list` or `--revoke` |
| `--project <project>` | Project directory. | current directory |
| `--note <text>` | Why it was approved; kept in the record. | none |
| `--expires <duration>` | How long the approval lasts, such as `30m`, `12h` or `7d`. Zero or negative is `PZ0628`. | `24h` |
| `--list` | Print every recorded approval, oldest first, as `hash  active\|expired  expires <time>  <approver>  <note>`. | off |
| `--revoke <hash>` | Delete the approval recorded for this hash. | none |

## pz metadata

Write the `metadata.json` of a finished run (pz 0.27.0): what a run leaves behind that outlives its staged data, with
no cell of data in it. Per node: the output schema, the profile the run recorded, the column lineage, and the
declared description and owner; then the project's analysis diagnostics and, for a sandbox run, its change report.
It is built from the run's `run_results.json` and an analysis with schemas bound, so it runs no pipeline, opens no
connector and needs no secret. The shape is the `run_metadata` JSON Schema published with `Pz.Contracts`
(`https://pipelinez.dev/schemas/run_metadata/v1.json`), `schemaVersion: 1`, byte-stable. No object in it has a
`sample`, `rows` or `values` member, so a copy can be stored or uploaded without moving data.

```console
$ pz metadata --out metadata.json
wrote metadata.json
$ pz metadata | head -c 330
{"schemaVersion":1,"runId":"<run-id>","project":"pz_new_project","status":"success","startedAt":"2026-12-18T15:08:20.306Z","finishedAt":"2026-12-18T15:08:20.627Z","nodes":[{"id":"018dfc546500c9bd","name":"src_raw__customers","kind":"source_load","status":"success","outputSchema":[{"name":"id","type":"BIGINT"},{"name":"email","type":"VARCHAR"}]},
```

A pipeline node in the same document, after `pz run --all` on the `sample` template (formatted here):

```json
{"id": "e57c0c96391041ac", "name": "order_totals", "kind": "pipeline", "status": "success",
 "outputSchema": [{"name": "customer_id", "type": "BIGINT"}, {"name": "total", "type": "DOUBLE"}],
 "lineage": {"columns": [
   {"name": "customer_id", "ordinal": 0, "class": "direct",
    "inputs": [{"node": "ce9efedc6c603257", "relation": "stg_orders", "column": "customer_id"}]},
   {"name": "total", "ordinal": 1, "class": "aggregated",
    "inputs": [{"node": "ce9efedc6c603257", "relation": "stg_orders", "column": "amount"}]}],
  "filterOnly": [], "joinKeys": []}}
```

Optional members are present only when there is something to say: `description` and `owner` when declared,
`profile` when the node opted in to [profiling](/how-to/profile-the-data-a-node-lands/), `changeReport` for a sandbox
run, and a column's `pii` and `inheritedPii` marks.

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--run <id>` | The run to describe, a sandbox run included. | the latest run |
| `--out <file>` | Write the document to this file and print `wrote <file>` on stderr. | stdout |

## pz serve

Serve the project's MCP tools as a long-lived server (pz 0.27.0). It offers exactly the tools of [`pz mcp`](#pz-mcp)
under the same gates (`--allow-run`, `--allow-data` and `policy.yml`), over stdio or streamable HTTP, and keeps the
opened project and its compiled DAG warm between calls. `pz mcp` is unchanged: it stays the short-lived stdio verb
a client spawns. Use `pz serve` for a daemon you start and an agent reaches. See
[Keep a project warm for an agent](/how-to/keep-a-project-warm-for-an-agent/).

```console
$ pz serve --http --project .
pz serve: listening on http://127.0.0.1:7433/mcp
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--allow-run` | Also expose `pz_run`/`pz_retry`/`pz_run_results`, letting a connected agent move real data. | off |
| `--allow-data` | Also expose `pz_preview`/`pz_staging_query`/`pz_profile`, letting a connected agent read rows. | off |
| `--stdio` | Serve over stdio. Stdout then carries only protocol frames. | the default when stdin is redirected |
| `--http` | Serve streamable HTTP at `/mcp`. | the default when stdin is a terminal |
| `--listen <host:port>` | HTTP listen address. A host that is not loopback needs a bearer token or the server refuses to start (`PZ0616`). | `127.0.0.1:7433` |
| `--token-file <path>` | Read the bearer token from this file (trimmed) instead of `PZ_SERVE_TOKEN`. | none |
| `--allow-origin <origin>` | Also accept this `Origin` (`scheme://host[:port]`). Repeatable. Loopback pages are accepted on a loopback listener. | none |

The policy actor is `--actor` or `PZ_ACTOR`, and for `pz serve` it is `agent` unless you say `human`.
With a bearer token set, every request must carry `Authorization: Bearer <token>`; a missing or wrong token, an
`Origin` that is not allowed, or on a loopback listener a `Host` that is not a loopback name, is refused with
`PZ0617` before any tool runs. pz has no TLS: put a reverse proxy in front for anything beyond loopback.

```console
$ pz serve --http --listen 0.0.0.0:7433
error PZ0616: refusing to listen on '0.0.0.0': it is not a loopback address and no bearer token is set
  set PZ_SERVE_TOKEN (or pass --token-file) so every request must carry it, or listen on 127.0.0.1
```

Exit code `2` on a refused start.

## pz restore

Resolve declared non-builtin connectors against the host feeds, materialize them under
`.pz/packages`, and write `pz.lock.json`.

An existing `pz.lock.json` is honoured, not overwritten: every package it names is restored at
exactly the locked version and must hash to the locked `sha512`, or restore fails with `PZ0327`.
A requirement the lock no longer satisfies (a bumped version, a new or removed connector) is
`PZ0321`, with `--update` as the next step. A lock honoured for exactly this host, with every
package already content-verified in the local cache, never touches a feed at all: once a project
has restored once, a later restore that changes nothing succeeds fully offline. Any other
failure reaching a feed or writing under `.pz` is reported as `PZ0328` (feed unreachable or
refused) or `PZ0329` (a local disk failure) instead of a raw exception.

```console
$ pz restore
$ pz restore --update
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--feeds <feeds>` | NuGet feed URL or local folder path, in probe order. Repeatable. Overrides `PZ_FEEDS`. | nuget.org |
| `--update` | Ignore the existing `pz.lock.json`: re-resolve every declared connector against the feeds and write a new lock. Without it, an existing lock pins every package to its locked version and content. | off |

See also: [Connectors](/concepts/connectors/).

## pz connector test

Run black-box PCP protocol conformance checks against an out-of-process connector.

```console
$ pz connector test ./dist/my-connector --config probe.yml
```

| Option | Meaning | Default |
|---|---|---|
| `<target>` | Path to a connector package directory containing `pz.connector.json`, or a bare entrypoint binary. | required |
| `--config <config>` | YAML file naming the connection to configure and the `read:`/`write:` entity(ies) to probe. | none |

This is the one verb with no `--project` option: it targets a connector package directly, not a
pz project. See also: [Author a connector](/how-to/author-a-connector/).

## pz cdc

Inspect and tear down server-side change-capture state.

### pz cdc status

Report server-side change-capture state for every CDC entity in the project. Exits `0` when
every reported entity is healthy, `1` when any is unhealthy.

```console
$ pz cdc status
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--log-format <log-format>` | Output format: `text` or `json` (NDJSON `cdc_status` / `cdc_dropped` events, see [Events](/reference/events/)). | `text` |
| `--state-url <state-url>` | Run-scoped HTTP state endpoint (absolute `http(s)` URL). Outranks `project.yml`'s `state:` and `PZ_STATE_*`; the token comes from `PZ_STATE_TOKEN`. | none |

### pz cdc drop

Drop server-side change-capture state for one CDC entity and clear pz's sync-state entry for it,
so the next run re-snapshots. Exactly one target; there is no bulk drop.

On Postgres, a replication slot may be read by another environment that shares the database, so
the drop is refused (`PZ0548`) when the slot exists and this state store cannot show it is its
own: the store holds no position for the entity, holds a position read from another slot, or
holds a position another reader has confirmed the slot past. Give each environment its own slot
with `sync.slot`. Use `--force` only for an orphan, such as a slot a crashed first run left behind.
A drop with no slot to drop, and a SQL Server drop, are never refused.

```console
$ pz cdc drop crm.orders
```

| Option | Meaning | Default |
|---|---|---|
| `<target>` | The CDC entity to drop, as `<connection>.<entity>`. Exactly one required. | required |
| `--force` | Drop the replication slot even though this state store cannot show it is its own. It may be another environment's, so use only for an orphan. | off |
| `--approved-plan <hash>` | The effects hash a person approved for this drop, when `policy.yml` lists `cdc_drop` under `approval` (pz 0.27.0). See [Policy and approvals](/concepts/policy-and-approvals/). | none |
| `--project <project>` | Project directory. | current directory |
| `--log-format <log-format>` | Output format: `text` or `json` (NDJSON `cdc_status` / `cdc_dropped` events, see [Events](/reference/events/)). | `text` |
| `--state-url <state-url>` | Run-scoped HTTP state endpoint (absolute `http(s)` URL). Outranks `project.yml`'s `state:` and `PZ_STATE_*`; the token comes from `PZ_STATE_TOKEN`. | none |

See also: [Capture changes with CDC](/how-to/capture-changes-with-cdc/).

## pz clean

Reclaim disk from `.pz/runs`. By default deletes `staging.duckdb` from every run but the newest,
keeping every `run_results.json`. Never touches `.pz/state`, `.pz/target`, or `.pz/packages`.

```console
$ pz clean --keep-last 5
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--keep-last <keep-last>` | Keep the newest N runs. `0` selects every run, including the newest. | `1` |
| `--older-than <older-than>` | Select runs older than a duration like `30m`, `12h`, or `7d`. The newest run is kept regardless. | none |
| `--purge` | Delete whole run directories instead of only `staging.duckdb`. | off |
| `--sandbox` | Delete every sandbox run under `.pz/sandbox/` that no live run holds, and nothing else. Combined with `--keep-last`, `--older-than` or `--purge` it is `PZ0511`. | off |
| `--dry-run` | Print what would be deleted, and delete nothing. | off |

`--keep-last` and `--older-than` are mutually exclusive (`PZ0511`). See also:
[project.yml reference](/reference/project-yml/#retention) for the automatic sweep this verb
also does by hand.

## pz state

Inspect and repair watermark state in `.pz/state`.

### pz state show

Report stored watermark and sync state. With a key, add that entity's run-by-run history and
any manual changes. Exits `1` when a state file is corrupt.

```console
$ pz state show crm.orders
```

| Option | Meaning | Default |
|---|---|---|
| `<key>` | A single `<connection>.<entity>` to detail, with its run history. | list everything |
| `--project <project>` | Project directory. | current directory |
| `--json` | Print one JSON line, the [MCP envelope](#json-output), instead of text. With a `<key>`, only that key's entries. | off |

### pz state rollback

Roll a stored watermark back to the value a named prior run advanced it to. Backward only; use
`pz state set` to move one forward.

```console
$ pz state rollback crm.orders --to-run 20260901T120000Z --yes
```

| Option | Meaning | Default |
|---|---|---|
| `<key>` | The `<connection>.<entity>` whose watermark to roll back. | required |
| `--project <project>` | Project directory. | current directory |
| `--to-run <to-run>` | The run whose recorded watermark becomes the new value. Pick one from `pz state show <key>`. | required |
| `--reason <reason>` | Free text recorded in `.pz/state/audit.jsonl`. | none |
| `--dry-run` | Print what would change, and change nothing. | off |
| `--yes` | Skip the confirmation prompt. Required when stdout is not a TTY. | off |
| `--approved-plan <hash>` | The effects hash a person approved for this change, when `policy.yml` requires one (pz 0.27.0). `--dry-run` prints the hash. | none |

### pz state set

Set a watermark's value directly, in either direction. An existing entry keeps its cursor column
and type. A missing entry is created from `--cursor` and `--type`, so a fresh clone can start
from a known position instead of extracting in full.

```console
$ pz state set crm.orders --value 2026-09-01T00:00:00Z --yes
$ pz state set crm.orders --value 2026-09-01T00:00:00Z --cursor updated_at --type timestamp --yes
```

| Option | Meaning | Default |
|---|---|---|
| `<key>` | The `<connection>.<entity>` whose watermark to set. | required |
| `--project <project>` | Project directory. | current directory |
| `--cursor <column>` | The cursor column. Required to create a missing entry; must match an existing one. | none |
| `--type <type>` | The cursor type: `int`, `bigint`, `decimal`, `date` or `timestamp`. Required to create a missing entry; must match an existing one. pz cannot see the column here; if the type does not fit, the next run fails with an error that names the watermark and the fix. | none |
| `--value <value>` | The new cursor value, canonicalized against the stored cursor type. | required |
| `--reason <reason>` | Free text recorded in `.pz/state/audit.jsonl`. | none |
| `--dry-run` | Print what would change, and change nothing. | off |
| `--yes` | Skip the confirmation prompt. Required when stdout is not a TTY. | off |
| `--approved-plan <hash>` | The effects hash a person approved for this change, when `policy.yml` requires one (pz 0.27.0). `--dry-run` prints the hash. | none |

### pz state clear

Remove a stored watermark entirely, so the next run extracts that entity in full. The only
remedy for an entry whose cursor type pz has no arithmetic for.

```console
$ pz state clear crm.orders --yes
```

| Option | Meaning | Default |
|---|---|---|
| `<key>` | The `<connection>.<entity>` whose watermark to remove. | required |
| `--project <project>` | Project directory. | current directory |
| `--reason <reason>` | Free text recorded in `.pz/state/audit.jsonl`. | none |
| `--dry-run` | Print what would change, and change nothing. | off |
| `--yes` | Skip the confirmation prompt. Required when stdout is not a TTY. | off |
| `--approved-plan <hash>` | The effects hash a person approved for this change, when `policy.yml` requires one (pz 0.27.0). `--dry-run` prints the hash. | none |

See also: [State](/concepts/state/).

## pz schema accept

Accept the latest run's observed schema for one or more entities as the new baseline. Never
contacts the source: it only reads the latest run's recorded observed schema and the current
baseline.

```console
$ pz schema accept crm.orders
```

| Option | Meaning | Default |
|---|---|---|
| `<targets>` | One or more `<connection>.<entity>` entities to accept. | every entity the latest run recorded a differing schema for |
| `--project <project>` | Project directory. | current directory |

See also: [Schema contracts](/concepts/schema-contracts/), [Detect schema drift at run time](/how-to/handle-schema-drift/).

## pz mcp

Serve this project to AI agents over the Model Context Protocol, over stdio.

```console
$ pz mcp
```

| Option | Meaning | Default |
|---|---|---|
| `--project <project>` | Project directory. | current directory |
| `--allow-run` | Also expose `pz_run`/`pz_retry`/`pz_run_results`, letting a connected agent move real data. | off |
| `--allow-data` | Also expose `pz_preview`/`pz_staging_query`, letting a connected agent read rows of the project's data (pz 0.25.0). Independent of `--allow-run`. | off |

### pz mcp init

Write MCP client config files, merge-preserving, and install the `pz-pipelines` skill, for one
or more AI clients.

```console
$ pz mcp init claude-code vscode
```

| Option | Meaning | Default |
|---|---|---|
| `<clients>` | One or more of `vscode`, `claude-code`, `copilot-cli`, `opencode`. | none |
| `--all` | Wire up all four clients. | off |
| `--allow-run` | Bake `--allow-run` into every generated pz server entry. | off |
| `--allow-data` | Bake `--allow-data` into every generated pz server entry (pz 0.25.0). | off |
| `--skill-locations <skill-locations>` | Comma-separated install locations: `standard`, `claudecode`, `github`, `opencode`, or `all`/`none`. | `standard` plus the locations the chosen clients imply |
| `--project <project>` | Project directory. | current directory |

See also: [Use pz with an AI agent](/how-to/use-with-an-ai-agent/), [MCP contract](/reference/mcp-contract/).

An existing client config file that legally carries comments or trailing commas (JSONC, such as
a hand-edited `.vscode/mcp.json`) cannot be merged and rewritten without silently deleting those
comments, so `pz mcp init` refuses to touch it (`PZ0611`) and instead prints the exact entry to
paste in by hand. A file that isn't valid JSON even tolerantly is the pre-existing `PZ0605`.

## pz completion

Print a shell completion script for `pz` to stdout. Each script is a thin shim: it hands the
command line and cursor position back to `pz "[suggest:<position>]" "<line>"`, answered by the
command-line parser itself, so verbs, sub-verbs, and options complete from whatever the
installed `pz` accepts — an upgrade never leaves a stale script behind. Where pz has nothing to
offer (an option's value is usually a path), the script falls back to the shell's own file
completion. No network, no file writes.

```console
$ pz completion bash
```

| Option | Meaning | Default |
|---|---|---|
| `<shell>` | `bash`, `zsh`, `fish`, or `pwsh`. Anything else is `PZ0535`. | required |

Install per shell:

| Shell | Install |
|---|---|
| bash | Add `source <(pz completion bash)` to `~/.bashrc`. |
| zsh | Add `source <(pz completion zsh)` to `~/.zshrc` (works whether zsh autoloads it from `fpath` or sources it directly). |
| fish | `pz completion fish > ~/.config/fish/completions/pz.fish` |
| pwsh | Add `pz completion pwsh \| Out-String \| Invoke-Expression` to `$PROFILE`. |

## Unsaved buffers (`--overlay`)

New in pz 0.30.0. `pz validate`, `pz compile` and `pz ls` take `--overlay <file|->`: the
buffers an editor holds, laid over the project on disk, so an editor or a web IDE can check text
before it is saved. The wire format is one JSON object:

```json
{"files":[
  {"path":"pipelines/orders.sql","content":"select ..."},
  {"path":"pipelines/old.sql","content":null}
]}
```

`path` is project-relative (`/` or `\`); `content: null` reads the file as deleted. pz refuses
(`PZ0619`) before reading anything: malformed JSON, an absolute path, a `..` or `.` segment, a
segment that starts with `.` (so nothing under `.pz` or `.git`), an extension other than `.yml`,
`.yaml`, `.sql` or `.md`, a path listed twice, more than 1000 files, a file over 1 MiB or more than
16 MiB in all.

An overlay changes what SQL is compiled and shown, never how pz behaves:

- Nothing is written: no `.pz/target` manifest, no fix applied.
- No connector sees the buffers: `pz validate --overlay` skips the connectors' own checks of connection
  and entity settings (a notice says so) and still dry-compiles the SQL; those checks run on save.
- `env()` and `${NAME}` in the buffers render as the placeholder `pzvar_NAME`, never a value from
  this machine.
- `extensions:`, `connectors:` and `state:` come from the saved `project.yml`, and policy from the
  saved `policy.yml`. An unsaved change to them is reported as a notice and takes effect when saved.
- Buffer SQL is bound with DuckDB's external access off, so it cannot read files or URLs, and no
  extension is installed.
- A buffer may not loop, assign, define functions or capture (`{{ for }}`, `{{ x = ... }}`), and its
  rendering is bounded in time and size: none of these is part of the pz template language.

`pz run`, `pz test`, `pz retry`, `pz plan` (which opens connectors), `pz preview`, `pz restore`,
connector listing, and `pz validate` with `--fix` or `--connect` read the saved project only and refuse
an overlay with `PZ0619`.

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Success. Every node succeeded, or the reported check (`pz cdc status`, `pz state show`) is healthy. |
| `1` | Run or check failure. At least one node failed, or `pz cdc status` found an unhealthy entity, or `pz state show` found a corrupt state file. Also returned for a run cancelled (Ctrl-C, `SIGTERM`, `SIGHUP`) after at least one node had already failed. |
| `2` | Usage or configuration error: a wrong command line (`PZ0618`), invalid `project.yml`/`connections.yml`, a validation failure. |
| `3` | Fatal engine error: an unexpected failure outside normal node execution or configuration, or a run cancelled before any node had failed. |

Set `PZ_DEBUG=1` (any non-empty, non-`0` value) to include the full stack trace on an
unanticipated internal error (`PZ0500`); without it, only the error type and message print.

A stop signal — Ctrl-C, `SIGTERM` (the default stop signal of systemd, Docker, Kubernetes, and
Airflow), or `SIGHUP` (a closing terminal or SSH session) — winds a run down cooperatively
instead of killing the process outright: the first signal cancels the run cooperatively, so
in-flight nodes stop at their next cancellation point, pending ones are skipped,
`run_results.json` records the final status, and connector processes get to clean up. A second signal is left unhandled and terminates the process immediately, so a
run that will not wind down never traps an operator or a supervisor's stop sequence. `SIGQUIT` is
left alone, for an operator to request a stuck process's dump.

## Output formats

### Errors and warnings

In a terminal, an error or warning reads like a compiler's: the location as `file:line:col`, the
line itself with a caret under the problem, the hint, and the first fix:

```console
$ pz validate
error PZ0120: engine: unknown key 'thread' -- did you mean 'threads'.
  --> project.yml:13:3
   |
13 |   thread: 2
   |   ^^^^^^
   = hint: engine: accepts: batch_bytes, breaker, check_samples, duckdb, force_universal, node_timeout, threads
   = fix: rename `thread` to `threads` (pz validate --fix applies it)
```

The location is `file:line` or `file` when the error knows no column, and the frame is left out
when the file cannot be read. A frame never shows a credential: from a key that names one (`password:`,
`client_secret:`, `PWD=`, `SECRET '...'`) the rest of the line prints as `***` unless the value is one `${VAR}`
reference, and a URL's userinfo prints as `***@`. A warning's fix is shown but never applied by `--fix`.

With `--log-format json`, where a program reads stderr line by line, every error and warning stays
on one line instead: `error PZ####: <message> (<file>:<line>), hint: <hint>` and
`warning: PZ#### <message> (<file>), hint: <hint>`.

### Run output

`pz run`, `pz test`, and `pz retry` accept `--log-format text` (the default) or
`--log-format json`, which emits NDJSON: one JSON object per run event on stdout, instead of the
human-readable renderer. Both formats describe the same underlying event stream; the contract
for each event's shape is in [Run events](/reference/events/).

In text output each node prints under its canonical name. A `severity: warn` check that found
violations prints as succeeded with a `warning:` line under it, and a sink write a failed blocking
check held back prints as `skip <sink> (blocked by <check>)` (pz 0.30.0; see
[Checks](/concepts/checks/#blocking-checks)).

### JSON output

`pz validate`, `pz compile`, `pz plan`, `pz ls`, `pz connectors`, `pz state show` and `pz explain`
accept `--json` (pz 0.25.0); `pz lineage` and `pz fmt` (pz 0.26.0) accept it too. Stdout is then exactly one line, the
[MCP result envelope](/reference/mcp-contract/#the-envelope), so a script or an agent with only a
shell reads what an MCP client would:

```console
$ pz validate --json
{"ok":true,"result":{"pipelines":3,"connections_checked":0,"undeclared_datasets":[]},"notices":[],"warnings":[]}
$ pz validate --json
{"ok":false,"errors":[{"code":"PZ0341","message":"...","file":"pipelines/stg_orders.sql","line":12,"next_step":"..."}]}
```

- `ok` says whether the verb succeeded, `errors[]` carries the same entries as the MCP tools, and
  `result` has the same shape as the matching tool: `pz_validate`, `pz_compile`, `pz_plan` and
  `pz_state` for the verbs of those names, and the shapes given under [`pz ls`](#pz-ls),
  [`pz connectors`](#pz-connectors) and [`pz explain`](#pz-explain) for the others.
- The notices and warnings that text mode prints ride inside the envelope as `notices[]` and
  `warnings[]`, so nothing goes to stdout but the one line.
- Exit codes and side effects do not change: `0`, `1`, `2` and `3` mean what they do in text mode,
  and `pz compile` still writes `.pz/target` and `pz plan` still writes `plan.json`.
- The CLI trusts paths as it always has: `--json` does not apply the MCP server's path guard
  (`PZ0606`), and its hints are the CLI's own.

Console output during a run is a live tree on a TTY, showing per-node status, rows moved,
throughput, and elapsed time, and plain sequential lines when stdout is piped or redirected. The
`CI` environment variable forces plain rendering even on a TTY: set it to any value in a CI
pipeline to get deterministic, ANSI-free logs. See
[Environment variables](/reference/environment-variables/).

## Related

- [project.yml reference](/reference/project-yml/): every key `pz run` and its siblings read from the project.
- [connections.yml reference](/reference/connections-yml/): the connection and entity config these verbs load.
- [Run events](/reference/events/): the full NDJSON event contract for `--log-format json`.
- [How a run works](/concepts/how-a-run-works/): the phases behind `pz run`, `pz compile`, and `pz plan`.
- [Error codes](/reference/error-codes/): every `PZ####` code these verbs can raise.
