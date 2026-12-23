---
title: "Checks"
description: "What a check is, the six check types, how they gate a run's exit code without blocking sink writes, and how to run just the checks with pz test."
sidebar:
  order: 5
---

This page explains what a check is, the six types you can declare, and what happens when one
fails. Read it when you're adding data-quality assertions to a pipeline, or when a run exits
nonzero and you need to know why.

## What it is

A check is a data-quality assertion attached to a pipeline: "this column is never null", "ids
are unique". Checks are declared in the pipeline's sidecar YAML, under `pipelines/configs/`, and
each one compiles into its own node in the dependency graph.

## Why it matters

A check runs inside the staging database, right where its pipeline's data already sits, so it is
close to free to run. Declaring checks next to the pipeline they cover, rather than in a
separate test suite, keeps the assertion and the SQL it tests in view together.

## How it works

### The six check types

| Check | Declares | Fails when |
|---|---|---|
| `not_null` | a list of columns | any listed column has a NULL |
| `unique` | a list of columns | that column group appears more than once |
| `row_count` | `min` and/or `max` | the row count falls outside the bounds |
| `freshness` | a `column` and `max_age` | the newest value in `column` is older than `max_age`, or the table is empty |
| `accepted_values` | a `column` and a list of `values` | a non-NULL value falls outside the list |
| `custom_sql` | a `name` and a `sql` query | the query returns any rows |

`custom_sql` runs its SQL verbatim against the staging database, so it queries the pipeline's own
`staging.<pipeline>` table.

### Where checks are declared

Checks live under the `checks:` key in a pipeline's sidecar config, one entry per check:

```yaml title="pipelines/configs/orders_current.yml"
pipeline: orders_current
checks:
  - not_null: [order_id, status]
  - unique: [order_id]
  - row_count: { min: 1 }
  - freshness: { column: updated_at, max_age: 24h }
  - accepted_values: { column: status, values: [pending, shipped, delivered] }
  - custom_sql:
      name: no_negative_amounts
      sql: SELECT * FROM staging.orders_current WHERE amount < 0
```

Only a non-ephemeral pipeline can carry checks: an ephemeral pipeline produces no node for a
check to depend on. See [Pipelines](/concepts/pipelines/) for what makes a pipeline ephemeral.

### Check node names

Each check compiles to a node named after its pipeline, type, and columns:
`check_<pipeline>_<type>_<columns>` (or `check_<pipeline>_<name>` for `custom_sql`, using its
`name` option). When two distinct checks on one pipeline would land on the same conventional name,
such as two `row_count` checks or `not_null: [a_b]` beside `not_null: [a, b]`, the later ones get a
numeric suffix: `_2`, `_3`, and so on. Two checks that are entirely identical (same type, same
columns, same options) are refused at compile time (`PZ0113`) rather than silently deduplicated.

Since pz 0.30.0 a check also has a canonical name, which console output, `run_results.json` and the
events show: `<pipeline>:<type>(<columns>)`, such as `orders_enriched:not_null(id,email)`, or
`<pipeline>:<name>` for `custom_sql`. Every verb accepts either name. `severity:` and `blocks:` never
change a check's name or id.

### Severity: warn or error

A check is `severity: error` by default: when it finds violations, its node fails and the run
exits `1`. A `severity: warn` check that finds violations succeeds instead and carries what it
found as a warning:

```yaml
checks:
  - accepted_values: { column: status, values: [shipped, returned], severity: warn }
```

The console prints the node as succeeded with a `warning:` line under it, and `run_results.json`
and the `node_completed` event carry it as `warning` (a string, the message a failing check would
carry, masked the same way). A warn check never fails the run.

### Blocking checks

By default a check observes: it depends only on the pipeline it checks, so a failing check fails
the run but does not stop the rows from landing at their destination. Since pz 0.30.0 a check can
gate the writes instead, with `blocks: sink`:

```yaml
checks:
  - not_null: { columns: [id], blocks: sink }
```

A blocking check holds back every sink write downstream of the pipeline it checks, directly or
through other pipelines that `ref()` it. When it fails, those sink writes are skipped: the console
prints `skip <sink> (blocked by <check>)`, and `run_results.json` and the `node_completed` event
carry `status: skipped` with `blockedBy` set to the check's canonical name. Sinks that do not read
the checked pipeline still run.

To make every error check block, set the project default in `project.yml`:

```yaml
engine:
  check_blocks: sink
```

A check's own `blocks: none` opts it out. The default applies to `severity: error` checks only: a
warn check never blocks, and `severity: warn` with `blocks: sink` on the same check is `PZ0113`.

Before 0.30.0 the way to gate a load was to run the checks first, and it still works for a
project that does not set `blocks:`:

```console
$ pz test && pz run --all
```

The chain reads every source twice, once for the checks and once for the load, and a source that
changed in between is loaded unchecked; `blocks: sink` checks the same data the sink writes.

### `check_samples` and per-check overrides

By default, a failing check's report includes a sample of the offending rows. The project-wide
default lives at `engine.check_samples` in `project.yml`, and any check can override it with its
own `sample_values: false`:

```yaml
checks:
  - not_null: { columns: [id], sample_values: false }
```

From pz 0.30.0 a sample shows less while masking is in use. When the project marks any column
`redact: true` or `pii: true`, or `policy.yml` has any `hide_columns` rule (for any environment or
actor), a sample shows a value only for a column the check names directly that is top-level, of a
scalar type (numbers, text, boolean, dates, times, intervals, UUIDs) and not withheld; every other
column reads `•••`. A `custom_sql` check's sample is dropped (`samples withheld`), since its SQL can
rename any column, and a `freshness` check on a withheld column does not print its latest value.

### Exit code

`pz run` and `pz test` exit `1` when any node fails, a failing check included, alongside a
failing pipeline or sink write. `0` means every node succeeded. See the full table in the
[CLI reference](/reference/cli/#exit-codes).

## Example

The `sqlserver` template uses all six check kinds on one pipeline:

```yaml title="pipelines/configs/orders_current.yml"
pipeline: orders_current
checks:
  - not_null: [order_id, status]
  - unique: [order_id]
  - row_count: { min: 1 }
  - freshness: { column: updated_at, max_age: 24h }
  - accepted_values: { column: status, values: [pending, shipped, delivered] }
  - custom_sql:
      name: no_negative_amounts
      sql: SELECT * FROM staging.orders_current WHERE amount < 0
```

Run just these checks, without touching the `mart` sink, with `pz test`.

## Related

- [Key concepts](/concepts/key-concepts/): check and node defined.
- [Pipelines](/concepts/pipelines/): the sidecar config's other keys, and what "ephemeral" rules out.
- [How a run works](/concepts/how-a-run-works/): where check nodes sit in the graph.
- [Pipeline config reference](/reference/pipeline-config/): every sidecar key, including check options.
- [CLI reference](/reference/cli/): `pz test`'s full flag list and the exit code table.
