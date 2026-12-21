---
title: "Document a project and generate a catalog (pz docs)"
description: "How to say what a project's pipelines, connections and columns are with description, owner and pii, check documentation coverage, and write a markdown catalog with pz docs."
sidebar:
  order: 29
---

This guide shows you how to record what your pipelines, connections and columns are, in the project
files, and how to turn that into a markdown catalog with `pz docs` (pz 0.26.0). The notes are
documentation: they are never evaluated as templates, and editing one changes no node id, so it
invalidates no retry reuse and no watermark. A project with none declared behaves as before.

## Prerequisites

- A project that validates. The examples use the `sample` template.

## Steps

1. **Describe a pipeline and its columns** in its sidecar. `description` is plain text of at most 2000
   characters; `owner` is free text and not empty. A `columns:` entry takes `name`, `description` and
   `pii`:

   ```yaml title="pipelines/configs/orders_enriched.yml"
   pipeline: orders_enriched
   description: Orders joined to the customer's email, one row per order.
   owner: data-platform
   columns:
     - name: id
       description: Order id.
     - name: email
       description: The customer's email.
       pii: true
   ```

2. **Describe a connection, an entity and a source's columns** in `connections.yml`. A contract column's
   long form takes `description` and `pii` as well:

   ```yaml title="connections.yml"
   raw:
     connector: localfiles
     description: CSV exports from the shop.
     owner: shop-team
     entities:
       customers:
         read:
           path: data/customers.csv
           format: csv
           columns:
             id: bigint
             email: { type: varchar, pii: true, description: The customer's email. }
   ```

   An entity may also carry `description`, `owner` and a `columns:` list of `{ name, description, pii }`
   with no `read:` or `write:`. An entry without a `type` documents a column. A `type` there is
   documentation too, never a contract, and a list that mixes typed and untyped entries warns (`PZ0151`).

3. **Frame the catalog** in `project.yml`. `intro` is a project-relative markdown file:

   ```yaml title="project.yml"
   docs:
     title: Shop pipelines
     intro: docs/intro.md
   ```

   A `description` that is too long or not text, an empty `owner`, a non-boolean `pii`, or a `docs:` block
   whose `intro` is not an existing `.md` file inside the project is `PZ0150`:

   ```console
   $ pz validate
   error PZ0150: project.yml: docs: 'intro' must name an existing markdown file inside the project (a project-relative .md path). (project.yml) — hint: docs:
     title: Orders warehouse
     intro: docs/intro.md
   ```

4. **Catch notes that describe nothing.** A documented column that the pipeline's output or the entity's
   contract does not have is warning `PZ0404`, with the nearest column named. `pii: true` on it would
   protect nothing, which is why it warns. Here `email` is misspelt `emial` in the sidecar:

   ```console
   $ pz validate --show-fixes
   warning: PZ0404 pipeline 'orders_enriched': columns: documents and marks pii: true on 'emial', which is not a column there -- did you mean 'email', so the pii mark protects nothing. (pipelines/orders_enriched.sql) — rename the entry to 'email'
   validation passed (4 pipelines, 2 connections checked)
   ```

5. **Write the catalog.**

   ```console
   $ pz docs --out docs/catalog --runs
   wrote 14 files to <project>/docs/catalog
   ```

   Without `--out` it writes to `.pz/docs`, which is generated. Commit a directory such as `docs/catalog` if
   you want the catalog in version control. The files are:

   ```text
   index.md
   lineage.md
   connections/lake.md
   connections/raw.md
   nodes/orders_enriched.md
   nodes/raw.customers.md
   ...
   ```

   The output has no timestamps and is byte-stable, so a committed catalog changes only when the project
   does. `--runs` adds the latest run's status and row count to each node page, which is the one thing that
   does come from a run. Text the project did not write reads `_undocumented_`. A node page for a pipeline:

   ```markdown
   # orders_enriched

   - Kind: pipeline
   - Owner: data-platform
   - File: `pipelines/orders_enriched.sql`
   - Latest run: success, 3 rows (run `<run-id>`)

   Orders joined to the customer's email, one row per order.

   ## Upstream

   - [raw.customers](raw.customers.md)
   - [stg_orders](stg_orders.md)

   ## Downstream

   - [lake.orders_curated](lake.orders_curated.md)

   ## Columns

   | Column | Type | Description | PII | Derived from |
   | --- | --- | --- | --- | --- |
   | amount | DOUBLE | _undocumented_ |  | stg_orders.amount |
   | email | VARCHAR | The customer's email. | yes | raw.customers.email |
   | id | BIGINT | Order id. |  | stg_orders.id |
   ```

   `lineage.md` holds a mermaid diagram of how the nodes depend on each other. The index lists sources,
   pipelines, sinks and connections with their owners and descriptions.

6. **Check coverage, for example in CI.** `--check-coverage` writes nothing. It reports the share of nodes
   with a description and of their known columns, and exits `2` with `PZ0152` when either is under `--min`
   (default 100):

   ```console
   $ pz docs --check-coverage --min 80
   nodes: 1/10 documented (10%)
   columns: 3/21 documented (14.3%)
   error PZ0152: documentation coverage is below 80%: nodes 1/10 (10%), columns 3/21 (14.3%). Undocumented: node lake.order_totals, node lake.orders_curated, node lake.product_catalog, node order_totals, node product_catalog, node raw.customers, node raw.orders, node raw.products, node stg_orders, column order_totals.customer_id and 17 more. — hint: add description: to the pipeline sidecars and entities named, or lower --min
   ```

## What `pii` does

`pii: true` hides a column from AI actors only. Through the MCP server, `pz_preview` shows it as `•••` and
`pz_staging_query` refuses a run that has such a column (`PZ0612`). A person at the CLI is unchanged:
`pz preview` and `pz staging query` show the values. `redact: true` stays absolute and hides the column from
everyone.

Since pz 0.30.0 a mark applies across the project by column name: marking `raw.customers.email` also masks
an `email` column that passes through `orders_enriched` unmarked. The limit: masking follows names, not
lineage. If `orders_enriched.contact` computes from `raw.customers.email`, marking the source does not mask the
renamed column. The analysed manifest, which the library's `PzHost.Analyze` returns, lists such columns as
`inheritedPii` so you can find them, but nothing masks them at run time. Mark every column that holds
personal data under a new name, in the node that renames it.

## Where intent shows

The analysed manifest carries `description` and `owner` on nodes, connections and entities, `description`,
`pii` and `inheritedPii` on columns, and the `docs:` block. With no intent declared, `manifest.json`, `plan.json`, `run_results.json` and the events are byte-identical to
what they were.

## Verify

`pz docs` exits `0` and the catalog's index lists your descriptions; `pz docs --check-coverage` prints the
coverage you expect.

## Related

- [CLI reference: `pz docs`](/reference/cli/#pz-docs).
- [pipeline-config reference](/reference/pipeline-config/#columns) and [connections.yml reference](/reference/connections-yml/).
- [project.yml: `docs:`](/reference/project-yml/#docs).
- [Use pz with an AI agent](/how-to/use-with-an-ai-agent/): what `pii` hides from an agent.
- [Trace a column with lineage](/how-to/trace-a-column-with-lineage/).
