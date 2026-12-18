---
title: "Trace a column with lineage"
description: "How to find which upstream columns an output column is computed from, and what depends on a column, with pz lineage and the pz_lineage MCP tool."
sidebar:
  order: 24
---

This guide shows you how to answer two questions about a project without running it (pz 0.26.0): where does this
column come from, and what depends on it? `pz lineage` reads each pipeline's SQL through DuckDB's own
parser and reports the column-level edges between nodes. It is read-only: no run, no connector I/O,
nothing written.

## Prerequisites

- A project that compiles.
- Known columns for each source. A source without a `columns:` contract has no known column list until a
  run has observed it, and lineage through it is unbound.

## Steps

1. **See where a node's columns come from.** Name a pipeline, or `connection.entity` for a source or sink.
   This is `pz lineage` on the `sample` template:

   ```console
   $ pz lineage orders_enriched
   orders_enriched  (pipeline)
   upstream:
     orders_enriched.id <- [direct] stg_orders.id
     orders_enriched.amount <- [direct] stg_orders.amount
     orders_enriched.email <- [direct] raw.customers.email
     orders_enriched <- [join] raw.customers.id, stg_orders.customer_id
       stg_orders.id <- [direct] raw.orders.id
       stg_orders.customer_id <- [direct] raw.orders.customer_id
       stg_orders.amount <- [direct] raw.orders.amount
       stg_orders.status <- [direct] raw.orders.status
   ```

   Each line is an output column and the upstream columns it reads, indented one step further for each
   hop. The tag is its class:

   | Class | Meaning |
   |---|---|
   | `direct` | A bare reference to one input column. |
   | `derived` | An expression, `CASE`, function, cast or window function. A window function prints as `derived via window`. |
   | `aggregated` | An aggregate. |
   | `opaque` | A construct pz does not classify. The line starts with `?` and gives the reason. |

   ```console
   $ pz lineage order_totals
   order_totals  (pipeline)
   upstream:
     order_totals.customer_id <- [direct] stg_orders.customer_id
     order_totals.total <- [aggregated] stg_orders.amount
       stg_orders.id <- [direct] raw.orders.id
       ...
   ```

   Columns used only to join (or, in JSON, to filter) are tagged with a role instead of a class: the
   `[join]` line above.

   **Opaque columns.** An opaque column lists every column in scope as a flagged superset, never a guess.
   For a pipeline that calls a function DuckDB does not know:

   ```console
   $ pz lineage ranked
   note: PZ0401: Catalog Error: Scalar Function with name my_macro does not exist!
   ranked  (pipeline)
   upstream:
     ranked.id <- [direct] stg_orders.id
     ranked.doubled <- [derived] stg_orders.amount
     ranked.rn <- [derived via window] stg_orders.amount
     ? ranked.flag <- [opaque: unknown_function] stg_orders.status, stg_orders.id, stg_orders.customer_id, stg_orders.amount
       ...
   ```

   The reasons pz reports, as `opaqueReason` in JSON and after `opaque:` in the text:

   | Reason | Meaning |
   |---|---|
   | `recursive_cte` | The column comes from a recursive CTE. |
   | `unsupported_query_node` | The column comes from a query form pz does not read (a relation that is neither a plain select nor a recursive CTE). |
   | `table_function` | The column comes from a table function in `FROM`. |
   | `pivot` | The column comes from a `PIVOT`. |
   | `unbound_natural_join` | A star over a `NATURAL JOIN`, whose columns cannot be told. |
   | `unbound_using` | A star over a join with `USING`, whose columns cannot be told. |
   | `set_operation_arity` | The sides of a `UNION`/`INTERSECT`/`EXCEPT` have different column counts. |
   | `columns_expression` | A `COLUMNS()` expression. |
   | `unresolved_relation` | A `relation.*` star whose relation is not in scope. |
   | `star_form` | A star form pz does not handle. |
   | `unbound_star` | A star over a relation whose column list is not known, such as a source with no `columns:` contract and no run to observe. |
   | `positional_reference` | A positional reference such as `#1`. |
   | `lambda_expression` | A lambda expression. |
   | `unknown_function` | A function the catalog does not know: a macro or an extension function. |
   | `unresolved_column` | A column name that matches nothing in scope. |
   | `lateral_reference` | A reference to a lateral relation. |
   | `ambiguous_column` | An unqualified name that more than one relation could own. |

2. **Trace one column.** Add `.column` to the node. For a column the default is both directions:

   ```console
   $ pz lineage orders_enriched.email --downstream
   orders_enriched.email  (pipeline)
   downstream:
     orders_enriched.email -> [direct] lake.orders_curated.email
   ```

   `--upstream` shows only what the column is computed from, `--downstream` only what is computed from
   it, and `--depth N` stops after N hops. Passing both `--upstream` and `--downstream` is `PZ0632`.

3. **Check what depends on a source column.** A source or sink is addressed as `connection.entity`:

   ```console
   $ pz lineage raw.customers --downstream
   raw.customers  (source_load)
   downstream:
     raw.customers.email -> [direct] orders_enriched.email
     raw.customers.id -> [join] orders_enriched
       orders_enriched.id -> [direct] lake.orders_curated.id
       orders_enriched.amount -> [direct] lake.orders_curated.amount
       orders_enriched.email -> [direct] lake.orders_curated.email
   ```

   Run this before renaming or dropping a column to see every pipeline column that reads it.

4. **Read it as JSON.** `--json` prints one MCP envelope line whose `result` carries `edges[]` (each with
   `fromNode`, `fromColumn`, `toNode`, `toColumn`, `role`, `class`, `opaqueReason` and `depth`) and
   `nodes[]`. The `lineage` JSON Schema published with `Pz.Contracts` describes it.

   ```console
   $ pz lineage orders_enriched.email --json
   {"ok":true,"result":{"node":"<node-id>","name":"orders_enriched","column":"email","direction":"both","edges":[{"fromNode":"<id>","fromColumn":"email","toNode":"<node-id>","toColumn":"email","role":"output","class":"direct","depth":1},{"fromNode":"<node-id>","fromColumn":"email","toNode":"<id>","toColumn":"email","role":"output","class":"direct","depth":1}],"nodes":[{"id":"<id>","name":"raw.customers","kind":"source_load"},{"id":"<node-id>","name":"orders_enriched","kind":"pipeline"},{"id":"<id>","name":"lake.orders_curated","kind":"sink_write"}],"notices":[]}}
   ```

   Node ids are shortened to placeholders here. A source is printed as `source_load` and a sink as `sink_write`.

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
