---
title: "Try a change safely with a sandbox run"
description: "How to run a flow with pz run --sandbox: sources capped at a few rows, sinks redirected to a local DuckDB file, state untouched, and a change report of what a real run would do."
sidebar:
  order: 23
---

This guide shows you how to run a flow after a change without changing anything real. A sandbox run
executes the pipelines and checks you selected, reads every source for real but only up to a row cap,
writes every sink to a DuckDB file under `.pz/sandbox/` instead of its target, and ends with a change
report: what a real run would write, which watermarks it would advance, how the sink schemas differ from
the last recorded ones, and which checks pass.

## Prerequisites

- A project that compiles. Run `pz validate` first.
- Credentials for the sources, because a sandbox reads them. The sinks are never opened.

## Steps

1. **Run the flow in a sandbox.** Name the flow, or pass `--select` or `--all`, exactly as for `pz run`:

   ```console
   $ pz run orders_enriched --sandbox
   ```

   Each source read is capped at 100 rows. Use `--slice` to change the cap, from 1 to 100000:

   ```console
   $ pz run orders_enriched --sandbox --slice 1000
   ```

   A `--slice` outside that range is `PZ0550`.

2. **Read the change report.** After the usual run summary, pz prints four blocks. Counts are of the
   slice, not of the full data:

   ```console
   Effects
     sink    lake.orders_curated  merge on [order_id]  would write 100 rows (sliced)  real target: data/lake/orders_curated/
     source  raw.orders  100 rows landed  full  watermark updated_at  2026-11-02T08:00:00 -> 2026-11-02T09:14:31 (sliced)
   Schema
     schema  lake.orders_curated  +discount_pct, ~total (decimal(10,2) -> double)
   Data
     check   order_ids_unique  passed
     sample  lake.orders_curated  20 rows of [order_id, customer_id, total, discount_pct]
   Plan
     edge    lake.orders_curated  real native_copy, sandbox native_copy
   ```

   - **Effects**: for each sink, the strategy, the merge keys, the row count the slice would write and the real target it did not touch; for each source, the rows landed and the watermark move a real run would make; and any state operation that would apply.
   - **Schema**: the sink's observed columns against the last recorded schema, as added (`+`), removed (`-`) and type-changed (`~`) columns, or the columns alone when there is no baseline yet.
   - **Data**: check results, up to 20 sample rows per sink (a column marked `redact: true` is replaced), and notes.
   - **Plan**: the strategy a real run would use for each edge next to the one the sandbox used, and plan warnings.

   The same report is written as `change_report.json` next to the run's `run_results.json`. With
   `--log-format json` it is printed instead as one NDJSON line after the events. Its shape is the
   `change_report` JSON Schema published with `Pz.Contracts`.

3. **Compare with the real sinks, if you want counts.** `--compare` reads each real sink's row count
   through its own connector and adds a `compare` line with the delta to the sandbox's. It only reads. A
   connector that cannot read the entity natively reports `unreadable`.

   ```console
   $ pz run orders_enriched --sandbox --compare
   ```

   Because the sandbox saw a slice, the row-count delta compares a slice with the full table. Use it to
   see that the real sink exists and is readable, not to judge volume.

4. **Clean up.** Sandbox runs have their own run root, so `pz runs`, `pz retry` and a plain `pz clean`
   never see them. pz keeps the newest 5 and removes older ones when the next sandbox run starts. To remove
   all of them now:

   ```console
   $ pz clean --sandbox --dry-run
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
- **State** is read-only, as in `pz test`: no watermark, sync token or schema baseline is written, no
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
- [Run events](/reference/events/): `run_started` carries `mode` and `slice` for a sandbox run, and `change_report_written` follows `run_completed`.
- [Run checks and retry](/how-to/run-checks-and-retry/): `pz test`, the other run that changes nothing outside itself.
- [Preview data](/how-to/preview-data/): a sample of one node without a run.
