---
title: "Trace a column with lineage"
description: "How to find which upstream columns an output column is computed from, and what depends on a column, with pz lineage and the pz_lineage MCP tool."
sidebar:
  order: 24
---

This guide shows you how to answer two questions about a project without running it: where does this
column come from, and what depends on it? `pz lineage` reads each pipeline's SQL through DuckDB's own
parser and reports the column-level edges between nodes. It is read-only: no run, no connector I/O,
nothing written.

## Prerequisites

- A project that compiles.
- Known columns for each source. A source without a `columns:` contract has no known column list until a
  run has observed it, and lineage through it is unbound.

## Steps

1. **See where a node's columns come from.** Name a pipeline, or `connection.entity` for a source or sink:

   ```console
   $ pz lineage orders_enriched
   orders_enriched  (Pipeline)
   upstream:
     orders_enriched.customer_id <- [direct] stg_orders.customer_id
     orders_enriched.total <- [derived] stg_orders.amount, stg_orders.tax
     orders_enriched.order_count <- [aggregated] stg_orders.order_id
   ```

   Each line is an output column and the upstream columns it reads. The tag is its class:

   | Class | Meaning |
   |---|---|
   | `direct` | A bare reference to one input column. |
   | `derived` | An expression, `CASE`, function, cast or window function (`via window` for a window function). |
   | `aggregated` | An aggregate. |
   | `opaque` | A construct pz does not classify. The line starts with `?` and gives the reason, for example `? tree.depth <- [opaque: recursive_cte] ...`. |

   An opaque column lists every column in scope as a flagged superset, never a guess. Opaque
   constructs are recursive CTEs, `PIVOT`/`UNPIVOT`, table functions, lateral references, `COLUMNS()`,
   lambdas, positional references, functions pz cannot look up (macros, extensions), ambiguous or
   unresolved names, and a star over a relation whose columns are not known.

   Columns used only to filter, join, group or order are tagged `filter` or `join` instead of a class.

2. **Trace one column.** Add `.column` to the node. For a column the default is both directions:

   ```console
   $ pz lineage stg_orders.amount
   ```

   `--upstream` shows only what the column is computed from, `--downstream` only what is computed from
   it, and `--depth N` stops after N hops. Passing both `--upstream` and `--downstream` is `PZ0632`.

3. **Check what depends on a source column.** A source or sink is addressed as `connection.entity`:

   ```console
   $ pz lineage raw.orders --downstream
   ```

   Run this before renaming or dropping a column to see every pipeline column that reads it.

4. **Read it as JSON.** `--json` prints one MCP envelope line whose `result` carries `edges[]` (each with
   `fromNode`, `fromColumn`, `toNode`, `toColumn`, `role`, `class`, `opaqueReason` and `depth`) and
   `nodes[]`. The `lineage` JSON Schema published with `Pz.Contracts` describes it.

   ```console
   $ pz lineage orders_enriched.total --json
   ```

## With an AI agent

`pz_lineage` is always registered, with the arguments `node`, `column`, `direction` (`upstream`,
`downstream` or `both`) and `depth`. It returns metadata only: names of columns and nodes, never rows.

## Errors

| Code | Cause |
|---|---|
| `PZ0630` | The node is not in the project. The hint names the nearest node. `pz ls` lists them. |
| `PZ0631` | The node does not produce that column. The message lists the node's columns. |
| `PZ0632` | Both directions, an unknown direction, or a negative depth. |

## Related

- [CLI reference: `pz lineage`](/reference/cli/#pz-lineage).
- [MCP contract](/reference/mcp-contract/): the `pz_lineage` tool.
- [Schema contracts](/concepts/schema-contracts/): declare a source's `columns:` so lineage can bind it.
