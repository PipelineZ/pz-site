---
title: "Try a change safely with a sandbox run"
description: "How to run a flow with pz run --sandbox: sources capped at a few rows, sinks redirected to a local DuckDB file, state untouched, and a change report of what a real run would do."
sidebar:
  order: 23
---

This guide shows you how to run a flow after a change without changing anything real (pz 0.26.0). A sandbox run
executes the pipelines and checks you selected, reads every source for real but only up to a row cap,
writes every sink to a DuckDB file under `.pz/sandbox/` instead of its target, and ends with a change
report: what a real run would write, which watermarks it would advance, how each output's columns differ from
the real target's or the last real run's, and which checks pass.

## Prerequisites

- A project that compiles. Run `pz validate` first.
- Credentials for the sources, because a sandbox reads them. The sinks are never opened.

## Steps

1. **Run the flow in a sandbox.** Name the flow, or pass `--select` or `--all`, exactly as for `pz run`.
   Each source read is capped at 100 rows; `--slice` changes the cap, from 1 to 100000 (a value outside
   that range is `PZ0550`). Add `--compare` to read the real sinks too (step 3). This example runs the
   `sample` template after a real `pz run --all`, with `count(*) as order_count, max(amount) as largest_order`
   added to the select list of `pipelines/order_totals.sql` (pz 0.28.0):

   ```console
   $ pz run --all --sandbox --compare
   ok src_raw__customers 3 rows 17ms
   ok src_raw__orders 3 rows 18ms
   ok src_raw__products 3 rows 14ms
   ok stg_orders 3 rows 14ms
   ok product_catalog 3 rows 14ms
   ok order_totals 2 rows 14ms
   ok orders_enriched 3 rows 9ms
   ok lake.product_catalog 3 rows 20ms
   ok lake.order_totals 2 rows 17ms
   ok check_orders_enriched_not_null_id_email 0 rows 6ms
   ok check_orders_enriched_unique_id 0 rows 2ms
   ok lake.orders_curated 3 rows 7ms
   run <run-id>: 12 succeeded, 0 failed, 0 skipped (.pz/sandbox/<run-id>/run_results.json)
   change report: .pz/sandbox/<run-id>/change_report.json
   1 of 3 outputs changes shape; 2 keep the same columns
     order_totals: adds largest_order (DOUBLE), order_count (BIGINT); 2 rows (real 2)
     orders_curated: same 3 columns; 3 rows (real 3)
     product_catalog: same 3 columns; 3 rows (real 3)
   Effects
   ...
   ```

2. **Read the summary first.** The lines after `change report:` are the report's `summary`: a headline,
   then one line per output. A line names the columns the output gains, loses or changes type (`adds`,
   `removes`, `changes ... (BIGINT to DOUBLE)`), or says `same N columns`, followed by the rows the sandbox would write and, when
   `--compare` read the real target, the rows it has now (`real 2`). If every line says what you meant
   the change to do, the rest of the report is detail. Counts are of the slice, not of the full data.

   What the columns are compared with (`baseline` in `change_report.json`) is, in order:

   - `real_target`: the real sink's own columns, read by `--compare`.
   - `last_run`: the columns the last real run wrote to that output, recorded in `.pz/state/sink_schemas.json`
     (pz 0.28.0). A sandbox run only reads this file.
   - `none`: neither exists, as before the first real run. The line then says `no recorded schema to compare with` and gives the column count.

   Below the summary pz prints four blocks:

   ```console
   Effects
     sink    lake.order_totals  replace  would write 2 rows (sliced)  real target: localfiles:lake/order_totals
     sink    lake.orders_curated  replace  would write 3 rows (sliced)  real target: localfiles:lake/orders_curated
     sink    lake.product_catalog  replace  would write 3 rows (sliced)  real target: localfiles:lake/product_catalog
     source  raw.customers  3 rows landed  full
     source  raw.orders  3 rows landed  full
     source  raw.products  3 rows landed  full
   Schema
     schema  order_totals  +largest_order, +order_count
     schema  orders_curated  unchanged
     schema  product_catalog  unchanged
   Data
     check   check_orders_enriched_not_null_id_email  passed
     check   check_orders_enriched_unique_id  passed
     sample  order_totals  2 rows of [customer_id, total, order_count, largest_order]
     sample  orders_curated  3 rows of [id, amount, email]
     sample  product_catalog  3 rows of [id, name, price]
     note    Counts, samples and schemas describe a slice of at most 100 row(s) per source; a join or aggregation over sliced inputs can return fewer rows than a full run would.
     note    Sources are read for real (egress, source load and API quota included); only writes and state are sandboxed.
     note    The sandbox sink is DuckDB: a real sink's own type mapping is not applied to the columns shown.
     compare order_totals  real 2 rows, sandbox 2 rows, delta 0
     compare orders_curated  real 3 rows, sandbox 3 rows, delta 0
     compare product_catalog  real 3 rows, sandbox 3 rows, delta 0
   Plan
     edge    lake.order_totals  real native_copy, sandbox native_copy
     edge    lake.orders_curated  real native_copy, sandbox native_copy
     edge    lake.product_catalog  real native_copy, sandbox native_copy
     edge    raw.customers  real native_scan, sandbox native_scan
     edge    raw.orders  real native_scan, sandbox native_scan
     edge    raw.products  real native_scan, sandbox native_scan
   ```

   - **Effects**: for each sink, the strategy, the merge keys when it merges, the row count the slice would write and the real target it did not touch; for each source, the rows landed, its read shape and, for an incremental source, the watermark move a real run would make; and any state operation that would apply.
   - **Schema**: the sink's observed columns against the baseline above, as added (`+`), removed (`-`) and type-changed (`~`) columns, or the columns alone when there is no baseline.
   - **Data**: check results, up to 20 sample rows per sink in the JSON report (a column marked `redact: true` is replaced), notes and, with `--compare`, the real row counts.
   - **Plan**: the strategy a real run would use for each edge next to the one the sandbox used, and plan warnings.

   The same report is written as `change_report.json` next to the run's `run_results.json`. With
   `--log-format json`, stdout carries run events only (pz 0.28.0); the last one, `change_report_written`,
   names the file to read. Its shape is the `change_report` JSON Schema published with `Pz.Contracts`.

3. **Compare with the real sinks.** `--compare` reads each real sink through its own connector, only
   reading, for two things: its row count, shown with the delta to the sandbox's, and its columns, which
   become the schema baseline (`real_target`). A `localfiles` sink with no `path:` is read where it
   writes, `<root>/<entity>/`. When a connector cannot read the entity, the `compare` line says
   `unreadable` and why, and the schema diff falls back to the recorded last run. Sinks on S3, Azure
   Blob and GCS name no final file, so they are read as before: row count only.

   Because the sandbox saw a slice, a row-count delta compares a slice with the full table. Use it to see
   that the real sink exists and is readable, not to judge volume.

4. **Clean up.** Sandbox runs have their own run root, so `pz runs`, `pz retry` and a plain `pz clean`
   never see them. pz keeps the newest 5 and removes older ones when the next sandbox run starts. To remove
   all of them now:

   ```console
   $ pz clean --sandbox --dry-run
   would remove 2 sandbox run(s), freeing 7.1 MB
   $ pz clean --sandbox
   ```

   `pz clean --sandbox` takes no `--keep-last`, `--older-than` or `--purge` (`PZ0511`), and it skips any
   sandbox run a live run still holds.

## What a sandbox changes and what it does not

- **Sinks** are retargeted before the connector registry and the planner exist, so no real sink connector is
  opened. A write that would still reach a real sink is refused with `PZ0551`; that is a pz defect, not a
  project error.
- **Sources** are read for real, capped at `--slice` rows, and cdc datasets are read as snapshots, so no
  replication slot is touched.
- **State** is read-only, as in `pz test`: no watermark, sync token, schema baseline or sink schema is written, no
  retention sweep runs, and no `plan.json` is written.
- **The exit code** follows node and check failures alone. A difference in the report is information, not an
  error.
- Nodes that opted in to [profiling](/how-to/profile-the-data-a-node-lands/) record their profile in a sandbox run too.
- A sandbox cannot be combined with `--until-caught-up`, and it is never retried.

## With an AI agent

The MCP tool `pz_run` takes `sandbox`, `slice` and `compare`, and its result carries `change_report`.
Under `pz mcp --allow-run` or `--allow-data` the tool is listed and `sandbox: true` works; a real run
still needs `--allow-run`. Sample rows in the report and `compare: true` need `--allow-data`. See the
[MCP contract](/reference/mcp-contract/#execute-registered-under-allow-run-or-allow-data).

## Verify

`.pz/sandbox/<run-id>/change_report.json` exists, your real sinks and `.pz/state/` are unchanged, and
`pz runs` does not list the sandbox run.

## Related

- [CLI reference: `pz run`](/reference/cli/#pz-run) and [`pz clean`](/reference/cli/#pz-clean).
- [Run events](/reference/events/): `run_started` carries `mode` and `slice` for a sandbox run, and `change_report_written` follows `run_completed` and is the only trace of the report on stdout.
- [Run checks and retry](/how-to/run-checks-and-retry/): `pz test`, the other run that changes nothing outside itself.
- [Preview data](/how-to/preview-data/): a sample of one node without a run.
