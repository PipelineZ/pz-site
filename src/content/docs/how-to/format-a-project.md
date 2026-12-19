---
title: "Format a project (pz fmt)"
description: "How to put connections.yml and pipeline sidecars into the house key order with pz fmt, move constant source() and sink() options into connections.yml, and check formatting in CI."
sidebar:
  order: 26
---

This guide shows you how to format a project with `pz fmt` (pz 0.26.0). It puts `connections.yml` and the pipeline
sidecars into one key order and moves constant options out of `source()`/`sink()` calls into
`connections.yml`. It edits the files as text, so comments, quoting, blank lines and line endings (CRLF,
byte-order mark, no final newline) are kept.

## Prerequisites

- A project that compiles. To format one that does not, see `--force` below.
- The project under version control, so you can review what changed.

## Steps

1. **See what would change.** `--check` writes nothing, prints the unified diff, and exits `1` when any
   file would change. On a project whose sinks and one source carry their options in the SQL (the
   `sample` template did before pz 0.29; every template now ships formatted, so a fresh scaffold prints
   `already formatted`):

   ```console
   $ pz fmt --check --diff --explain
   --- a/connections.yml
   +++ b/connections.yml
   @@ -24,6 +24,14 @@
              customer_id: bigint
              amount: double
              status: varchar
   +    products:
   +      read:
   +        path: data/products.csv
   +        format: csv
   +        columns:
   +          id: bigint
   +          name: varchar
   +          price: double

    lake:
      connector: localfiles
   @@ -31,3 +39,16 @@
      # `order_totals` becomes out/order_totals/. A `path:` kwarg on a sink() call overrides that for
      # one entity; an absolute path ignores `root:` entirely.
      root: out
   +  entities:
   +    order_totals:
   +      write:
   +        strategy: replace
   +        format: csv
   +    orders_curated:
   +      write:
   +        strategy: replace
   +        format: parquet
   +    product_catalog:
   +      write:
   +        strategy: replace
   +        format: csv
   --- a/pipelines/order_totals.sql
   +++ b/pipelines/order_totals.sql
   @@ -1,4 +1,4 @@
   -INSERT INTO {{ sink('lake', 'order_totals', strategy: 'replace', format: 'csv') }}
   +INSERT INTO {{ sink('lake', 'order_totals') }}
    select customer_id, sum(amount) as total
    from {{ ref('stg_orders') }}
    group by customer_id
   ...
   moved: sink('lake', 'order_totals') in pipelines/order_totals.sql: moved strategy, format to connections.yml (lake.entities.order_totals.write)
   moved: sink('lake', 'orders_curated') in pipelines/orders_enriched.sql: moved strategy, format to connections.yml (lake.entities.orders_curated.write)
   moved: sink('lake', 'product_catalog') in pipelines/product_catalog.sql: moved strategy, format to connections.yml (lake.entities.product_catalog.write)
   moved: source('raw', 'products') in pipelines/product_catalog.sql: moved path, format, columns to connections.yml (raw.entities.products.read)
   4 file(s) would be reformatted: connections.yml, pipelines/order_totals.sql, pipelines/orders_enriched.sql, pipelines/product_catalog.sql
   ```

   The command exited `1`. The `...` line stands for the diffs of the other two pipelines, which follow
   the same pattern.

2. **Format in place.**

   ```console
   $ pz fmt
   formatted 4 file(s): connections.yml, pipelines/order_totals.sql, pipelines/orders_enriched.sql, pipelines/product_catalog.sql
   $ pz fmt --check
   already formatted
   $ pz validate
   validation passed (4 pipelines, 2 connections checked)
   ```

   Pass paths to limit it to files or directories: `pz fmt connections.yml`.

3. **Ask why something moved or stayed.** `--explain`, as above, lists what was moved and what was left
   alone, and why.

4. **Check formatting in CI.** `pz fmt --check` exits `1` when a file would change and `0` when none would.
   Add `--diff` to print the change in the CI log.

## The house form

**Key order.** Keys in these places are ordered as follows. Keys not listed keep their relative order
after the listed ones.

| Where | Order |
|---|---|
| A connection in `connections.yml` | `connector`, `description`, `owner`, `root`, `path`; then the connector's own options, alphabetically; then `allow_unsigned_extensions`, `max_concurrency`, `rate_limit`, `retry`, `entities`. |
| An entity | `description`, `owner`, `path`, `columns`, `read`, `write`. |
| A pipeline sidecar | `pipeline`, `description`, `owner`, `materialization`, `strategy`, `tags`, `columns`, `profile`, `checks`. |

The order inside lists, column contracts and `read:`/`write:` blocks is never touched. A mapping with an
anchor, alias, merge key or flow style is left alone and reported by `--explain`.

**Option moves.** The options of a `source()` or `sink()` call move into `entities: <e>: read:` or `write:`
in `connections.yml` when the move is a pure relocation: every option is a constant, none looks like a
credential, the entity is reached by one call, the options come after the positional arguments, and
`connections.yml` has a block-style place to put them. Options that stay in the call are the ones that are
local to the SQL. Declaring an option on both surfaces stays an error (`PZ0341`).

## What makes it safe

Before it writes, `pz fmt` compiles the result in a scratch copy and requires the same manifest (node ids
and options) and a second pass with nothing left to do. A move that fails that check is retried as key
order only, and one that still fails is refused with `PZ0615` and nothing written. A format applies whole or
not at all.

`--force` formats a project that does not compile: key order only, no moves and no equivalence check.

## JSON output

`pz fmt --json` prints one MCP envelope line: the whole format as one fix in `result.fix.edits` (the shape
of a diagnostic's fix) and `applied`. There is no MCP tool for `pz fmt`.

## Verify

`pz fmt --check` prints `already formatted` and exits `0`, and `pz validate` still passes.

## Related

- [CLI reference: `pz fmt`](/reference/cli/#pz-fmt).
- [connections.yml reference](/reference/connections-yml/): the keys the formatter orders.
- [Run in CI](/how-to/run-in-ci/): where a `pz fmt --check` step fits.
