---
title: "Profile the data a node lands"
description: "How to opt a source or pipeline in to a data profile (row count, null counts, column statistics), read it with pz profile or pz_profile, and keep redacted columns out of it."
sidebar:
  order: 28
---

This guide shows you how to record a profile of the table a node lands, and read it back (pz 0.26.0). A profile
is a run fact: the row count and each column's null count, and optionally more statistics, computed from
the node's staged table after it lands. It is off unless you opt in. With no opt-in, a run does no extra
scan and its `run_results.json` and event stream are unchanged.

## Prerequisites

- A project that runs. Profiles apply to a succeeded SourceLoad or a pipeline materialized as a table.

## Steps

1. **Opt a node in.** The declaration is `profile:`. Put it in one of three places, never in two for the
   same node (`PZ0341`):

   ```yaml title="connections.yml"
   raw:
     connector: localfiles
     entities:
       orders:
         read:
           path: data/orders.csv
           format: csv
           profile: full
   ```

   ```sql title="pipelines/product_catalog.sql"
   select id, name, price from {{ source('raw', 'products', profile: 'basic') }}
   ```

   ```yaml title="pipelines/configs/stg_orders.yml"
   pipeline: stg_orders
   profile: true
   ```

   The value is `true` or `basic`, `full`, `false`, or a mapping:

   | Key | Meaning |
   |---|---|
   | `mode` | `basic` or `full`. |
   | `columns` or `exclude` | Profile only these columns, or all but these. Not both. |
   | `top_k` | How many frequent values a low-cardinality column reports. Default 10, at most 20. |
   | `top_k_max_distinct` | Report frequent values only for columns whose approximate distinct count is at most this. Default 50. |
   | `sample` | Profile this many rows instead of the whole table. |

   A malformed declaration is `PZ0369`, reported at load.

   To opt every source and table pipeline in, set a default in `project.yml`. A node's own declaration wins,
   and `profile: false` on a node opts it out:

   ```yaml title="project.yml"
   profile:
     default: basic
     timeout: 30s
     max_rows: 100000000
   ```

   `PZ_PROFILE=off` in the environment turns every profile off.

2. **Run.**

   ```console
   $ pz run --all
   ```

   Each profiled node publishes a `profile_computed` event right before its `node_completed`, and its
   `profile` block is written to `run_results.json`.

3. **Read it.** `pz profile` takes a run id or `latest`, and a node name as `pz ls` or the run summary shows it
   (a source is `src_<connection>__<entity>`), optionally with `.column`. It reads the recorded profile
   without opening DuckDB. After two runs of the `sample` template with `profile: full` on `raw.orders`:

   ```console
   $ pz profile latest src_raw__orders.amount --history 3
   src_raw__orders in run <run-id>: full profile, computed, 3 rows, 99ms
   COLUMN                   TYPE                 NULL%  DISTINCT  RANGE / TOP VALUES
   amount                   DOUBLE                   0         3  15.75 .. 42.0  top: 15.75 (1), 25.5 (1), 42.0 (1)
   history (newest first):
     <earlier-run-id>  2026-12-18T10:37:52.240Z  3 rows, null 0%
   rows vs the previous run: x1
   ```

   Without a column, every profiled column prints:

   ```console
   $ pz profile latest src_raw__orders
   src_raw__orders in run <run-id>: full profile, computed, 3 rows, 113ms
   COLUMN                   TYPE                 NULL%  DISTINCT  RANGE / TOP VALUES
   amount                   DOUBLE                   0         3  15.75 .. 42.0  top: 15.75 (1), 25.5 (1), 42.0 (1)
   customer_id              BIGINT                   0         2  1 .. 2  top: 1 (2), 2 (1)
   id                       BIGINT                   0         3  1 .. 5  top: 1 (1), 3 (1), 5 (1)
   status                   VARCHAR                  0         2  returned .. shipped  top: shipped (2), returned (1)
   ```

   `--json` prints one JSON object:

   ```console
   $ pz profile latest src_raw__orders.status --json
   {"run_id":"<run-id>","node":"src_raw__orders","column":"status","recomputed":false,"profile":{"status":"computed","mode":"full","rowCount":3,"columns":[{"name":"status","type":"VARCHAR","nullCount":0,"nullPct":0,"approxDistinct":2,"min":"returned","max":"shipped","topK":[{"value":"shipped","count":2},{"value":"returned","count":1}]}],"durationMs":113},"history":[]}
   ```

   `--history N` (0 to 50) lists the node in earlier runs. `--recompute` computes a fresh `full` profile
   from the run's retained `staging.duckdb`, which scans the table again and needs the staging to still
   exist. A node that did not opt in, a node name the run does not have, or a run that predates profiles is
   `PZ0370`.

## What each mode records

- **`basic`**: one aggregate over the staged table: the row count and each column's null count and percentage.
- **`full`**: adds minimum, maximum, approximate distinct count, mean and median (DuckDB `SUMMARIZE`), and the most frequent values of columns with few distinct values (a second, grouped statement). Values are cut to 64 characters.

## Limits

A profile never fails a node or a run. It is bounded: 30 seconds per node, 200 columns, and 100 million
rows unless the node sets `sample:` (`timeout` and `max_rows` in `project.yml` change the first and last). When
it cannot be taken, the profile is recorded with status `skipped` and a `reason`: `timeout`, `row_cap` or
`error`. A profile that stopped at the column limit is `computed` with reason `column_cap`.

## Redacted columns

Minimum, maximum, median and frequent values are cell values, so they are withheld for a column marked
`redact: true`: the column's entry shows `withheld: redacted` with its counts only. See
[Preview data](/how-to/preview-data/) for marking columns. A mark is per node, so mark the column on every
node that outputs it.

## With an AI agent

`pz_profile` is registered under `pz mcp --allow-data`, with `node`, `run_id`, `column` and `history`.
When any column in the run has its values withheld, the tool answers with counts only.

From pz 0.30.0 the tool also withholds every `pii: true` column, including one marked at a `source()` call
site, and every column a `policy.yml` `hide_columns` rule hides. A profile records the columns its node marked
when the run compiled (`marked` in `run_results.json`), and the tool withholds those as well as what is
marked now. It answers with counts only when it cannot tell: the profile was written before pz 0.30.0, the
node is no longer in the project, or the project does not compile at the moment. A column marked anywhere in
the project is withheld on every node, since it can pass through a pipeline that does not mark it again.

`pz profile` applies `hide_columns` and withholds a column marked `redact: true` since the run, with the same
counts-only answer when it cannot tell. A column any `hide_columns` rule hides keeps its counts only in
`run_results.json`.

## Verify

`run_results.json` has a `profile` block on the node, and `pz profile latest <node>` prints it.

## Related

- [CLI reference: `pz profile`](/reference/cli/#pz-profile).
- [project.yml reference: `profile:`](/reference/project-yml/#profile).
- [Run events](/reference/events/#profile_computed).
- [Preview data](/how-to/preview-data/): a sample of rows rather than statistics.
