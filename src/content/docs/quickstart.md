---
title: "Quickstart"
description: "Install pz, scaffold a runnable project from the sample template, and run it end to end in about ten minutes."
sidebar:
  order: 3
---

This quickstart takes you from an empty machine to a running pipeline in about ten minutes.
Everything happens offline against local CSV files: no Docker, no database, no network calls
after the install. Read this if you have never run `pz` before.

## Prerequisites

- The .NET 11 SDK, and `pz` installed as a global tool. See [Install pz](/install/) if you
  haven't done this yet.

Check it's on your `PATH`:

```console
$ pz --version
0.28.0+c5a1153c6b43e9a11cbcd35a467c39aa2d61599b
```

The part after `+` is the commit the build came from. This page matches pz 0.28.

## 1. Create a project

```console
$ pz init demo --template sample
scaffolded a new pz project 'demo' at /home/you/demo
next steps:
  cd demo && pz run orders_enriched
  (this template ships two independent flows; `pz run --all` runs both)
$ cd demo
```

Every command from here on runs inside `demo/`, the project directory.

`--template sample` scaffolds a runnable worked example instead of the empty `minimal` default:

```text
demo/
├── project.yml
├── connections.yml
├── pipelines/
│   ├── stg_orders.sql
│   ├── orders_enriched.sql
│   ├── configs/orders_enriched.yml
│   ├── order_totals.sql
│   └── product_catalog.sql
├── data/customers.csv
├── data/orders.csv
├── data/products.csv
├── .gitignore
└── README.md
```

`project.yml` holds the project's name, its declared connectors, and engine settings.
`connections.yml` declares every place the project talks to. `pipelines/*.sql` are the
transformations, one file per pipeline, named after its own file: `stg_orders.sql` is the
pipeline `stg_orders`. `data/` is the sample CSV data those pipelines read, and
`pipelines/configs/orders_enriched.yml` is a sidecar attaching two checks to one pipeline.
`pz init --list-templates` shows every starting point; see the [CLI reference](/reference/cli/#pz-init).

## 2. Look at a connection and a pipeline

`connections.yml` declares two [connections](/concepts/key-concepts/#connection): `raw`, a
folder of CSVs, and `lake`, where results land. Each [entity](/concepts/key-concepts/#entity)
under `raw` names a CSV and its column types, since CSV doesn't describe its own schema, and each
entity under `lake` says how its result is written:

```yaml title="connections.yml"
raw:
  connector: localfiles
  entities:
    customers:
      read:
        path: data/customers.csv
        format: csv
        columns:
          id: bigint
          email: varchar
    orders:
      read:
        path: data/orders.csv
        format: csv
        columns:
          id: bigint
          customer_id: bigint
          amount: double
          status: varchar
    products:
      read:
        path: data/products.csv
        format: csv
        columns:
          id: bigint
          name: varchar
          price: double

lake:
  connector: localfiles
  root: out
  entities:
    order_totals:
      write:
        strategy: replace
        format: csv
    orders_curated:
      write:
        strategy: replace
        format: parquet
    product_catalog:
      write:
        strategy: replace
        format: csv
```

`pipelines/orders_enriched.sql` uses all three template calls a pipeline needs:

```sql title="pipelines/orders_enriched.sql"
INSERT INTO {{ sink('lake', 'orders_curated') }}
SELECT
    o.id,
    o.amount,
    c.email
FROM {{ ref('stg_orders') }} AS o
JOIN {{ source('raw', 'customers') }} AS c
  ON c.id = o.customer_id
```

`source('raw', 'customers')` reads the `customers` entity from the `raw` connection. It resolves
to a staging table name and declares one read edge of the dependency graph.

`ref('stg_orders')` names another pipeline's result, here the `stg_orders` pipeline's filtered
orders. `pz` runs `stg_orders` first and wires the edge automatically, no separate registration.

`sink('lake', 'orders_curated')` writes the query's result to the `orders_curated` entity in
`lake`. Its `write:` block in `connections.yml` says how: `strategy: replace` overwrites the
destination on each run instead of appending to it, and `format: parquet` picks the file format.

Every read and write option of this project lives in `connections.yml`, under the entity, so the
SQL only names what it reads and writes. That is the layout `pz fmt` keeps, and
`pz fmt --check` passes on the project as scaffolded. The same options can also be keyword
arguments on the `source()`/`sink()` call, never both for one entity. See
[Connections and entities](/concepts/connections-and-entities/) for the full rule.

## 3. Validate before running anything

```console
$ pz validate
validation passed (4 pipelines, 2 connections checked)
```

`pz validate` checks config shape, semantics, and SQL without touching any data. Run it after
every edit; it catches most mistakes before a run ever starts.

## 4. Run it

This template ships two independent flows, the orders chain and the products chain, so bare
`pz run` refuses and asks you to name one or pass `--all`:

```console
$ pz run --all
ok src_raw__customers 3 rows 9ms
ok src_raw__orders 3 rows 10ms
ok src_raw__products 3 rows 6ms
ok stg_orders 3 rows 6ms
ok product_catalog 3 rows 6ms
ok order_totals 2 rows 5ms
ok orders_enriched 3 rows 6ms
ok lake.product_catalog 3 rows 9ms
ok check_orders_enriched_not_null_id_email 0 rows 2ms
ok lake.order_totals 2 rows 8ms
ok check_orders_enriched_unique_id 0 rows 3ms
ok lake.orders_curated 3 rows 4ms
run 20261219T212931113Z-f283: 12 succeeded, 0 failed, 0 skipped (/home/you/demo/.pz/runs/20261219T212931113Z-f283/run_results.json)
```

`src_raw__orders` loads 3 of the 5 rows in `data/orders.csv`: `stg_orders` keeps only the
statuses in `vars.statuses`, and pz pushes that filter down into the read. Independent nodes run
at the same time, so the order of the lines can differ from run to run.

Every source loaded, every pipeline ran in dependency order, both data-quality
[checks](/concepts/checks/) ran inline, and all three sinks wrote.

:::tip
A failing check fails the run but does not stop its pipeline's sink write: checks do not block
sink writes yet. See [Run checks and retry](/how-to/run-checks-and-retry/) for running the checks
first, so a check failure stops the load.
:::

## 5. Look at the result

```console
$ cat out/order_totals/*.csv
customer_id,total
1,67.5
2,15.75
```

Each write lands under `out/`, in a directory named after its entity, because `lake` declares
`root: out` and no entity sets its own `path:`. `orders_curated` is Parquet under
`out/orders_curated/`, `product_catalog` is CSV under `out/product_catalog/`, and the totals
you just read are CSV under `out/order_totals/`. A `path:` under an entity's `write:` would
override this for one entity, and an absolute path would ignore `root:` entirely.

## 6. See every node

```console
$ pz ls
kind       name                                     tags
source_load src_raw__customers                       -
source_load src_raw__orders                          -
source_load src_raw__products                        -
pipeline   product_catalog                          -
pipeline   stg_orders                               -
pipeline   order_totals                             -
pipeline   orders_enriched                          daily
check      check_orders_enriched_not_null_id_email  -
check      check_orders_enriched_unique_id          -
sink_write lake.order_totals                        -
sink_write lake.orders_curated                      -
sink_write lake.product_catalog                     -
```

`pz ls` prints the compiled graph in topological order. It's the lookup table for a node name
before you run `pz run <name>` or write a `--select` expression.

## Related

- [Install pz](/install/): the install step this quickstart assumes you've done.
- [Tutorial](/tutorial/): a longer walkthrough that adds a join, a check, and an incremental
  read, and fixes a broken `ref()`.
- [Key concepts](/concepts/key-concepts/): the vocabulary behind connection, entity, pipeline,
  and node.
- [Checks](/concepts/checks/): the six check types, warn checks, and checks that block a sink write.
- [CLI reference](/reference/cli/): every flag and the exit code table for the commands above.
