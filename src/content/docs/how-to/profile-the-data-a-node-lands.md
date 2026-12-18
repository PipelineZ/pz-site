---
title: "Profile the data a node lands"
description: "How to opt a source or pipeline in to a data profile (row count, null counts, column statistics), read it with pz profile or pz_profile, and keep redacted columns out of it."
sidebar:
  order: 28
---

This guide shows you how to record a profile of the table a node lands, and read it back. A profile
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

   ```sql title="pipelines/stg_customers.sql"
   select * from {{ source('raw', 'customers', profile='basic') }}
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

3. **Read it.** `pz profile` takes a run id or `latest`, and a node, optionally with `.column`. It reads
   the recorded profile without opening DuckDB:

   ```console
   $ pz profile latest raw.orders --history 3
   raw.orders in run 20261201T081500Z-3f9a: full profile, computed, 1840 rows, 42ms
   COLUMN       TYPE      NULL%  DISTINCT  RANGE / TOP VALUES
   id           BIGINT        0      1840  1 .. 1840
   status       VARCHAR     0.4         3  top: shipped (1200), open (500), cancelled (140)
   history (newest first):
     20261130T081500Z-a1c4  2026-11-30T08:15:00Z  1795 rows, null 0.4%
   rows vs the previous run: x1.025
   ```

   `--history N` (0 to 50) lists the node in earlier runs. `--recompute` computes a fresh `full` profile
   from the run's retained `staging.duckdb`, which scans the table again and needs the staging to still
   exist. `--json` prints one JSON object. A node that did not opt in, or a run that predates profiles, is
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

## Verify

`run_results.json` has a `profile` block on the node, and `pz profile latest <node>` prints it.

## Related

- [CLI reference: `pz profile`](/reference/cli/#pz-profile).
- [project.yml reference: `profile:`](/reference/project-yml/#profile).
- [Run events](/reference/events/#profile_computed).
- [Preview data](/how-to/preview-data/): a sample of rows rather than statistics.
