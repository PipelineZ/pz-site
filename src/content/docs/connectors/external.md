---
title: "External connectors"
description: "First-party connectors the PipelineZ org publishes outside the pz binary, at a secondary support tier: what that tier means, and the bigquery, clickhouse, cosmosdb, databricks, deltalake, elasticsearch, eventhubs, github, kafka, mongodb, and snowflake connectors it covers today."
sidebar:
  order: 17
---

pz connectors come in three tiers, the same shape DuckDB gives its extensions:

| Tier | Who maintains it | Where it ships | Support |
|---|---|---|---|
| **Builtin** | PipelineZ | inside the `pz` binary | primary: released with `pz`, gated by `pz`'s own CI |
| **External** (this page) | PipelineZ | a `Pz.Connector.*` NuGet package from a `pz-connector-*` repo under the [PipelineZ org](https://github.com/PipelineZ) | secondary: first-party code, own release cadence, coverage as its README states |
| **Third-party** | anyone | any NuGet package | none from PipelineZ |

The connectors below are **first-party, not third-party**. They are written, tested, and released
by the same people who build `pz`, and held to the same bar as a builtin: the same
[`Pz.Connectors.Abstractions`](/how-to/author-a-connector/) ABI, the same
[`Pz.Connectors.TestKit`](/how-to/author-a-connector/) acceptance suite every builtin runs
against, the same error-code and redaction rules. They live outside the binary because their
dependencies (a Rust runtime, a proprietary driver, a 35 MB client stack) don't belong in it, and
that is the whole of what makes their support **secondary** rather than primary:

- **Own versions, own cadence.** Each repo tags and publishes on its own schedule, pinned to a
  `Pz.Connectors.Sdk` version rather than to a `pz` release. A `pz` release does not wait for them.
- **Coverage is what the README says.** Each connector states which backends and platforms its
  own test suite has actually talked to, and which are merely shipped. Read that before depending
  on an untested path.
- **Fixes land there, not in `pz`.** Issues go to the connector's own repo; an SDK-level fix in
  `pz` reaches you when the connector re-releases against it.

Everything on this page is built on [`Pz.Connectors.Sdk`](/how-to/author-a-connector/) and
ships a `runtime: "process"` manifest: pz spawns the self-contained binary the package carries
for your platform and talks to it over PCP, so each needs **pz 0.5.1 or newer**. Releases of
deltalake and snowflake before 0.2.0 were in-process packages, which `PZ0360` refuses; pin 0.2.0
or later.

The versions pinned below are built on `Pz.Connectors.Sdk` 0.31.1 and carry
[nested columns](#nested-columns), which need pz 0.22.0; on an older pz they run without them.
Earlier releases of the
bigquery, cosmosdb, databricks, deltalake, elasticsearch, mongodb and snowflake connectors fail
every column-pruned read on pz 0.6.1 with `PZ0501`, and can crash pz 0.6.0 on a projection that is
not a leading prefix of the source's columns; pin these or later.

These releases report what they ask of their remote service (see [Telemetry](#telemetry)); earlier
releases keep working on pz 0.11.0, they just report nothing.

A third-party connector that is not on this page may be perfectly good; it just isn't something
PipelineZ has tested or will support. To get a connector onto this page, open an issue in
[`pz`](https://github.com/PipelineZ/pz) proposing it move under the org.

## Capability matrix

Same columns as the [builtin matrix](/connectors/#capability-matrix): "Native DuckDB tier" means at
least one direction hands DuckDB a native scan or copy instead of streaming through Arrow.

| Connector | Package | Read | Write | Native DuckDB tier | Incremental | CDC | Merge |
|---|---|---|---|---|---|---|---|
| [bigquery](https://github.com/PipelineZ/pz-connector-bigquery) | `Pz.Connector.BigQuery` | ✓ | ✓ | – | ✓ | – | ✓ |
| [clickhouse](https://github.com/PipelineZ/pz-connector-clickhouse) | `Pz.Connector.ClickHouse` | ✓ | ✓ | – | ✓ | – | ✓ |
| [cosmosdb](https://github.com/PipelineZ/pz-connector-cosmosdb) | `Pz.Connector.CosmosDb` | ✓ | ✓ | – | ✓ | – | ✓ |
| [databricks](https://github.com/PipelineZ/pz-connector-databricks) | `Pz.Connector.Databricks` | ✓ | ✓ | – | ✓ | – | ✓ |
| [deltalake](https://github.com/PipelineZ/pz-connector-deltalake) | `Pz.Connector.DeltaLake` | ✓ | ✓ | ✓ (read only) | ✓ | – | ✓ |
| [elasticsearch](https://github.com/PipelineZ/pz-connector-elasticsearch) | `Pz.Connector.Elasticsearch` | ✓ | ✓ | – | ✓ | – | ✓ |
| [eventhubs](https://github.com/PipelineZ/pz-connector-eventhubs) | `Pz.Connector.EventHubs` | ✓ | ✓ | – | ✓ | – | – |
| [github](https://github.com/PipelineZ/pz-connector-github) | `Pz.Connector.Github` | ✓ | – | – | ✓ | – | – |
| [kafka](https://github.com/PipelineZ/pz-connector-kafka) | `Pz.Connector.Kafka` | ✓ | ✓ | – | ✓ | – | – |
| [mongodb](https://github.com/PipelineZ/pz-connector-mongodb) | `Pz.Connector.MongoDb` | ✓ | ✓ | – | ✓ | – | ✓ |
| [snowflake](https://github.com/PipelineZ/pz-connector-snowflake) | `Pz.Connector.Snowflake` | ✓ | ✓ | – | ✓ | – | ✓ |

## bigquery

A table reads through the Storage Read API as Arrow: column pruning and predicate pushdown become
`selected_fields` and `row_restriction`, an incremental cursor (`cursor > watermark`) and a bounded
window are pushed the same way, and `streams:` splits one read into parallel partitions. `query:`
reads any GoogleSQL statement by materializing it into a short-lived table in `staging_dataset`
first, since the Storage API serves tables, not queries. The sink is BigQuery's own load path: rows
spool to NDJSON, load jobs land them in an expiring staging table, and one statement on the target
finishes the commit — `append` (insert), `replace` (`WRITE_TRUNCATE`), or `merge` (a `MERGE` with
last-write-wins on the session's own sequence and null-safe keys). Auth is a service-account key
(`key_file`/`key_json`) or Application Default Credentials.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.BigQuery
    version: 0.6.0
```

**Before you install it:** views are refused on read — point `query:` at them instead. `BYTES`,
`TIME` and a `BIGNUMERIC` wider than 38 digits arrive as text; to use such a `BIGNUMERIC` as an
incremental cursor, cast it to `numeric` in a `query:` read. Writes need `bigquery.dataEditor` and
`bigquery.jobUser`; reads need `bigquery.dataViewer` and `bigquery.readSessionUser`.
[`schema_policy: evolve`](#schema-evolution) adds missing columns to the target; it has been tested
against a fake server, not yet real BigQuery. Merge and replace,
multi-stream reads, and view refusal are exercised against real BigQuery only by an
env-gated live suite (the emulator its CI runs cannot do them), so
watch those paths on your first run. The package is Native AOT and ships `linux-x64`, `linux-arm64`,
`osx-arm64`, and `win-x64`, but only `linux-x64` has actually been exercised by its own CI. See its
[README](https://github.com/PipelineZ/pz-connector-bigquery#readme) for the type tables, the error
codes, and the emulator setup.

## clickhouse

Reads and writes both go through ClickHouse's HTTP interface as Arrow (`FORMAT ArrowStream`), so
no driver is involved and the binary is Native AOT. A read is one streamed query. Column pruning, a
predicate and a limit become the `SELECT`, and a predicate ClickHouse cannot parse is dropped with a
warning in pz's log while DuckDB still filters locally. Incremental cursor bounds travel as typed
query parameters; `DateTime`/`DateTime64` bounds are compared as instants, so neither the column's
nor the server's timezone can shift them. `query:` runs any ClickHouse SQL as written and still
applies the cursor bounds. Types pz cannot load are converted on the server to the nearest one that
keeps the value: narrow integers widen, `UInt64` becomes `decimal(20, 0)`, `DateTime` a timestamp in
microseconds, and Enum, UUID, IP, `FixedString` and 128/256-bit integers become strings. A query that
fails partway through its result fails the read rather than
landing a short one. The sink streams batches into a `_pz_stg_<tag>` staging table and finishes
with one step on the target: `append` (`INSERT … SELECT`), `replace` (a shadow table swapped in
with `EXCHANGE TABLES`, which keeps the target's own engine, `ORDER BY` and partitioning), or
`merge`. Merge defaults to a `ReplacingMergeTree` versioned by the commit time; `merge_strategy:
delete_insert` deletes the staged keys and re-inserts instead. Single servers, ClickHouse Cloud and
self-managed clusters (`cluster:`, with `ON CLUSTER` DDL, `Replicated*` engines and `Distributed`
targets) are supported. A private CA is set with `tls_ca_file`.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.ClickHouse
    version: 0.5.0
```

**Before you install it:** pin 0.4.2 or later. Earlier releases fail with `PZ0501` on many column
types, `DateTime`, `Float32` and unsigned integers among them. The tests run
against ClickHouse 25.8 (a single server and a 2 shard × 2 replica cluster).
[`schema_policy: evolve`](#schema-evolution) adds missing columns to the target. ClickHouse Cloud is
supported by design but has not been tested against a live service. With `replacing`, rows are
deduplicated by background merges, so read the target with `FINAL` (or `argMax`) to see exactly
one row per key. `delete_insert` is exact without `FINAL` but not atomic: for a moment, readers can
see the merged keys missing. On a cluster, every node's `{replica}` macro must be unique, and the
staging data is copied to every node before the commit. Append is at-least-once. The binary is
about 17 MB per platform. See the
[README](https://github.com/PipelineZ/pz-connector-clickhouse#readme) for the type tables, the error
codes, and the cluster notes.

## cosmosdb

An Azure Cosmos DB container (NoSQL API) reads as a table: the columns are either declared under
`fields:` (JSON path → type) or inferred from the first `sample_size` documents in `_ts` order —
numbers as `int64` when every sampled value is integral, nested objects flattened into dotted
columns, arrays and mixed-type fields landed as raw `json` text, system properties left out, `id`
trailing. An incremental cursor and a bounded window wrap your own `query:` as a subquery with
typed parameters (`_ts`, the server's epoch-seconds write time, is the natural cursor), each
physical partition becomes a pz partition, and column pruning becomes a top-level projection. With
`change_feed: true`, the first run reads every document and each later run only those created or
changed since; load it with `strategy: merge`. The
sink writes documents in bulk mode: `append` (create per row, a conflict on an explicit `id` is
fatal) and `merge` (upsert on the container's own `(partition key, id)` identity, so `keys` must be
the id-forming columns). `replace` is refused: Cosmos has no container rename and no atomic
truncate.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.CosmosDb
    version: 0.6.1
```

**Before you install it:** the container must already exist — partition key and throughput are
yours to provision. The change feed does not carry deletes, and it cannot be combined with `query:`,
`partitions:` or a watermark; it has been tested against the emulator only. Cosmos stores every number as a double, so the sink refuses an integer beyond
2^53 rather than round it, writes decimals as strings, and a `json` column read as text is written
back as a string. An inferred schema follows the head of the container in `_ts` order; declare
`fields:` for a pipeline that must not change shape. `consistency` may only lower the account's
default. The package is self-contained rather than Native AOT, since the SDK's query path binds
through reflection; it ships `linux-x64`, `linux-arm64`, `osx-arm64`, and `win-x64` at roughly
50 MB each, of which only your platform's is materialized, and only `linux-x64` has been exercised
end to end — against the emulator, which has one physical partition, so multi-partition reads,
direct mode and hierarchical partition keys are covered by a live suite the maintainers run by
hand. See its [README](https://github.com/PipelineZ/pz-connector-cosmosdb#readme) for the type
tables, the five `auth` shapes, and what's proven.

## databricks

Reads run on a SQL warehouse through the Statement Execution API and come back as Arrow over
presigned links: every result chunk is one partition, column pruning and a predicate become the
statement's `select` list and `where` clause, and an incremental cursor's bounds travel as typed
statement parameters rather than literals. `query:` runs any Databricks SQL statement as written.
Types pz has no equivalent for are cast in the statement: `TINYINT` and `SMALLINT` to int, `FLOAT` to
double, `BINARY` to base64 text, `INTERVAL` to a string. The sink spools rows to Parquet,
uploads the files to a Unity Catalog volume with the Files API, and finishes with one statement on
the target — `append` (`INSERT … SELECT FROM parquet.`…``), `replace` (`CREATE OR REPLACE TABLE … AS
select`), or `merge` (null-safe keys, last write wins on the session's own sequence). Decimals and
timezone-less timestamps are staged as strings and cast back, so nothing is rounded on the way in.
Auth is a personal access token or a service principal's OAuth client credentials.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.Databricks
    version: 0.5.0
```

**Before you install it:** every read and every commit runs statements on the warehouse, billed as
warehouse time, and a stopped serverless warehouse starts on the first one. Writes need
`staging_volume` (a 3-part Unity Catalog volume name) with `READ VOLUME`/`WRITE VOLUME`, plus
`CREATE TABLE`/`MODIFY` on the target schema; reads need `USE CATALOG`/`USE SCHEMA`/`SELECT`, and
everything needs `CAN USE` on the warehouse. [`schema_policy: evolve`](#schema-evolution) adds missing
columns to the target; it has been tested against a fake server, not yet a real workspace. A `query:`
read is never pushed down or watermarked; declare the cursor in the SQL itself. See the
[README](https://github.com/PipelineZ/pz-connector-databricks#readme) for the type tables, the error
codes, and the live test setup.

## deltalake

Reads through DuckDB's `delta` extension, so rows never enter .NET on the read side. Writes —
`append`, `replace`, `merge` — go through `delta-rs` instead, on the universal Arrow tier, since
DuckDB has no native Delta write path. `compact_every` and `checkpoint_every` on an output compact
small files and write a log checkpoint each time the table's version passes a multiple of them. Both
are off by default, and a checkpoint can end `version:` reads older than the table's log retention
(30 days by default).

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.DeltaLake
    version: 0.7.0
```

**Before you install it:** it's a 200 MB download — the package ships a Native AOT binary plus
delta-rs's two Rust libraries for each of four platforms, and `pz restore` fetches the whole nupkg
(printing nothing while it does) before materializing only your platform's 150 MB, 138 MB of which
is the Rust pair. And only
`linux-x64` has actually been run against; `linux-arm64`, `osx-arm64`, and `win-x64` are shipped
but never exercised by this connector's own suite, and `osx-x64` is not shipped. An
`account_name`-only Azure root or a keyless S3 root uses the host's
[ambient cloud identity](#ambient-cloud-identity). Its tests talk to MinIO and Azurite, never to
Amazon S3 or Azure Storage itself. See its
[README](https://github.com/PipelineZ/pz-connector-deltalake#readme) for the full platform table,
merge-cost numbers on a partitioned table, and what's proven per backend.

## elasticsearch

An index (alias, or pattern) reads as a table: the mapping is the schema — numerics, booleans and
standard-format dates typed, objects flattened into dotted columns, a `nested` field whose leaves
all type as a list of structs, everything else (`flattened`, geo, vectors, custom date formats, a
`nested` field with an untyped leaf) landed as JSON or text — plus a trailing `_id`.
Reads page through a point in time, so a run sees one consistent version of the index; an
incremental cursor (`cursor > watermark`) and a bounded window become a `range` clause alongside
your own `query:` (Query DSL). `partitions:` reads that snapshot in up to 32 slices side by side: four
slices read 200,000 documents 60% faster. The sink is `_bulk`: `append`, `merge` (`_id` from the keys, a
full-document upsert), and `replace` — a fresh index swapped in behind the output's alias in one
atomic aliases request.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.Elasticsearch
    version: 0.5.0
```

**Before you install it:** it targets Elasticsearch 9.x through the official 9.x client — nothing
older is exercised. A field that holds an array where the mapping says scalar fails the read rather
than stringifying silently; list it under `json_fields:` and decode it in SQL. `replace` needs the
output name to be an alias (or absent) — a concrete index of that name is refused, not deleted.
There is no SQL predicate pushdown; `query:` is the explicit lever. The package is Native AOT and
ships `linux-x64`, `linux-arm64`, `osx-arm64`, and `win-x64`, but only `linux-x64` has actually
been exercised by its own CI. See its
[README](https://github.com/PipelineZ/pz-connector-elasticsearch#readme) for the type table,
connection keys, and what's proven.

## eventhubs

Reads as a sequence-number-resumed feed source: each partition is bounded at its last enqueued
sequence number as of the run's start, and the per-partition sequence numbers stored from the
previous run pick up from there. Rows land in a fixed envelope — `event_hub, partition,
sequence_number, offset, enqueued_time, partition_key, body, properties, content_type` — with
`body` as text or base64 of the raw bytes and `properties` as a JSON object of the application
properties. With `fields:`, a JSON body is read into typed columns instead, and the envelope's names
get a leading underscore; a body that does not fit fails the read, or with `on_invalid: keep` lands in
an `_invalid` column. The sink is append-only send: whole-row JSON by default, or a verbatim `body:` column,
with optional `partition_key:`/`properties:` columns; rows sharing a partition key travel in the
same batch and land on the same partition, so a low-cardinality key packs many rows per send while
a near-unique one costs one send per row, and delivery is at-least-once — a sent event cannot be
unsent by a failed run. Auth is a connection string (the local emulator included), the ambient
Entra credential chain, a service principal, or managed identity.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.EventHubs
    version: 0.6.0
```

**Before you install it:** there's no checkpoint store / Event Processor and no Schema Registry: JSON
is the only payload it decodes, and anything else arrives as text (or base64). One
event hub is one pz partition — there is no fan-out below the entity. A feed source paired with an
`append` output needs `duplicates: accept` (incremental → append is otherwise a compile error,
PZ0214); `replace` is refused outright. A stored sequence number that retention has already dropped
fails the run rather than silently skipping ahead — recover with `--full-refresh` or by editing the
dataset's state through `pz state`. The package is Native AOT and ships `linux-x64`,
`linux-arm64`, `osx-arm64`, and `win-x64`; its own CI runs the full suite against the Event Hubs
emulator, but the live namespace suite has not been run yet. See its
[README](https://github.com/PipelineZ/pz-connector-eventhubs#readme) for the column types, the
error codes, and what's proven.

## github

Source only — reading GitHub's write APIs' side effects and abuse-detection limits into pz's
append/merge/replace vocabulary would be its own design, not a same-repo add-on. Nine entities read
as `{owner}/{repo}/{kind}` — `issues`, `issues/comments`, `pulls`, `pulls/reviews`, `pulls/comments`,
`commits`, `releases`, `actions/runs`, `actions/jobs` — and `{owner}/repos` lists an owner's
repositories, each a fixed schema (these are API resources, not user tables). Incremental reads
use whichever filter GitHub's own API actually supports per entity: `since=` server-side
where available, otherwise a client-side early stop once a page's row falls at
or before the watermark. Sign in with a personal access token or as a GitHub App. No third-party
GitHub client — a plain `HttpClient` plus source-generated
JSON, kept off the same AOT-compatibility bet the elasticsearch connector above had to route around.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.Github
    version: 0.4.0
```

**Before you install it:** an incremental `actions/runs` or `actions/jobs` read looks back
`lookback_days` (7 by default) before the watermark for runs that finished late; one that takes longer
than that keeps its old `status` until a `pz run --full-refresh`. Load runs with
`strategy: merge` on `id`, since a changed run is read again. `pulls/reviews` and `actions/jobs` cost at least one request per changed pull
request or run, so a first read of a large repository can use up an hour's rate limit. GitHub App
sign-in has only been tested against a fake server. The package is Native AOT and
ships `linux-x64`, `linux-arm64`, `osx-arm64`, and `win-x64`; its own CI runs the full suite against
a fake GitHub server on both Linux and Windows (no docker dependency), but only `linux-x64`'s
packaged binary is smoke-tested end to end. See its
[README](https://github.com/PipelineZ/pz-connector-github#readme) for the full per-entity schema
tables, rate-limit handling, and the enterprise-server (`url:`) connection shape.

## kafka

Reads as an offset-resumed feed source: each partition is bounded at its high watermark as of the
run's start, and the stored offset token picks up from there on the next run. Rows land in a fixed
text envelope — `topic, partition, offset, timestamp, key, value, headers` — with `key` and `value`
as text and `headers` as a JSON object. `format:` reads the value into typed columns instead: `json`
with declared `fields:`, or `avro` and `json_schema` with the schema taken from the connection's
`schema_registry:`. The envelope's names then get a leading underscore; a value that does not fit fails
the read, or with `on_invalid: keep` lands in an `_invalid` column. The sink is append-only produce: whole-row JSON by default,
or a verbatim `value:` column, with optional `key:`/`headers:` columns; the producer is idempotent,
giving at-least-once delivery across runs.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.Kafka
    version: 0.5.0
```

**Before you install it:** Protobuf is not decoded. A feed source paired with an
`append` output needs `duplicates: accept` (incremental → append is otherwise a compile error,
PZ0214). A stored offset that retention has already dropped fails the run rather than silently
skipping ahead — recover with `--full-refresh` or by clearing the offset through `pz state`. The
package is self-contained rather than Native AOT, since the Kafka client library has no AOT
support; it ships `linux-x64`, `linux-arm64`, `osx-arm64`, and `win-x64`, but only `linux-x64` has
actually been exercised by its own CI. See its
[README](https://github.com/PipelineZ/pz-connector-kafka#readme) for the full platform table and
what's proven per backend.

## mongodb

A collection reads as a table: the columns are either declared under `fields:` (path → type) or
inferred from the first `sample_size` documents in `_id` order — scalars typed, nested documents
flattened into dotted columns, arrays and anything without a scalar spelling landed as canonical
extended JSON, `_id` trailing as its 24-hex ObjectId. An incremental cursor and a bounded window
become a typed `$gt`/`$lte` range on the cursor field, `$and`-ed with your own `filter:` (a MongoDB
query in YAML or extended JSON). `partitions:` splits a full read into up to 32 `_id` ranges read side
by side, which helps when the server is across a network: four were 40% faster with a 10 ms delay,
and made no real difference on the same machine. The sink is the driver's write path: `append` (ordered
`insertMany`), `merge` (upserting `replaceOne` per row, filter from the keys), and `replace` — a
fresh collection carrying the output's indexes, renamed over the output with `dropTarget` in one
server-side rename.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.MongoDb
    version: 0.5.0
```

**Before you install it:** an inferred schema is only as stable as the head of the collection —
declare `fields:` for a pipeline that must not change shape when the data does. A document value
the column cannot hold losslessly (a fraction in an integer column, a decimal with more than nine
fraction digits) fails the read naming the field and the `_id` rather than landing truncated; `string`
and `json` are the escapes. There is no SQL predicate pushdown (`filter:` is the lever) and no change
streams. An incremental read that already has a watermark uses one partition whatever `partitions:`
says. The package is Native AOT — the driver's own reflective
serializer lookup is registered up front, and the native binary is run against a live server in CI —
and ships `linux-x64`, `linux-arm64`, `osx-arm64`, and `win-x64`, but only `linux-x64` has actually
been exercised by its own CI. See its
[README](https://github.com/PipelineZ/pz-connector-mongodb#readme) for the type tables, connection
keys, and what's proven.

## snowflake

Runs entirely on the universal Arrow-stream tier, both directions — a typed reader on the read
side, a spool → PUT → COPY load on the write side. `auth:` signs in with a key pair (the default, from
a file or inline), a programmatic access token, an OAuth token, or OAuth client credentials; there is
no password-auth surface.

```yaml title="project.yml"
connectors:
  - package: Pz.Connector.Snowflake
    version: 0.6.0
```

**Before you install it:** the token and OAuth sign-ins and
[`schema_policy: evolve`](#schema-evolution) have not been run against a real account yet. Prefer a glibc Linux host over Alpine — the driver's documented Linux
support is glibc-based, and the self-contained binary is glibc-linked. There's no regional-endpoint
option for GCP-hosted accounts, either. The package is self-contained rather than Native AOT, since
`Snowflake.Data` binds through reflection; it ships `linux-x64`, `linux-arm64`, `osx-arm64`, and
`win-x64` as a 203 MB download of which only your platform's ~55 MB is materialized, and only
`linux-x64` has been exercised through pz end to end. A relative `private_key_path` resolves
against the project directory (the manifest declares a project-directory anchor). See its
[README](https://github.com/PipelineZ/pz-connector-snowflake#readme) for connection keys, schema
policy, and type mapping.

## Schema evolution

bigquery, clickhouse, databricks and snowflake implement `schema_policy: evolve` on a write: a column
the pipeline produces and an existing target lacks is added before the rows land.

```yaml title="connections.yml"
entities:
  analytics.orders:
    write:
      strategy: merge
      keys: [order_id]
      schema_policy: evolve
```

The rules are the same in all four:

- The new column accepts nulls, and rows already in the target read null in it (empty for a clickhouse
  list, map or struct and a bigquery repeated column).
- A column's type is never changed and no column is dropped.
- A missing merge key is refused: every existing row would hold a null key, so the merge would insert
  them all again.
- If the write fails after the column was added, the empty column stays, and the next run carries on from there.

It needs bigquery 0.6.0, clickhouse 0.5.0, databricks 0.5.0 or snowflake 0.6.0, and a login that may
alter the table. With the default, `fail_on_change`, a missing column fails the write.

## Nested columns

Every connector here except github declares `NestedTypes`, so a STRUCT, LIST, MAP or fixed-size
ARRAY column reaches the sink as itself instead of being refused (`PZ0546`). What it becomes is the
destination's own shape:

| Connector | Writes a nested column as | Reads nested data as |
|---|---|---|
| bigquery | RECORD, REPEATED, a map as REPEATED RECORD (`key`, `value`). A null list element is refused (`PZBQ0308`): filter it with `list_filter(col, x -> x is not null)`. A list of lists or of maps is refused. | RECORD and REPEATED, typed |
| clickhouse | `Tuple`, `Array` (a fixed-size array too), `Map`. ClickHouse forbids a nullable container, so a null list or map lands as `[]` or `{}`, a null struct as a tuple of nulls or defaults. | `Tuple`, `Array`, `Map`, typed; a container whose elements need a cast (`Array(Date)`, a UUID in a tuple) as text |
| cosmosdb | Objects and arrays in the document | Declared under `fields:` with a nested type; inference unchanged |
| databricks | `STRUCT`, `ARRAY`, `MAP<STRING, T>`, rebuilt with `from_json` | `STRUCT`, `ARRAY`, `MAP`, typed; one with a leaf pz cannot type (BINARY, VARIANT) as JSON text |
| deltalake | Delta struct, list (a fixed-size array too) and map, nulls at every level | Typed, through `delta_scan` |
| elasticsearch | Objects and arrays; the index's mapping decides (the sink creates no `nested` mapping) | A `nested` field with typed leaves as a list of structs |
| eventhubs | Objects and arrays in the JSON body | Declared under `fields:` with a nested type; otherwise text |
| kafka | Objects and arrays in the JSON value; a nested key or header column is refused | Declared under `fields:` with a nested type, or typed from the registry's schema; otherwise text |
| mongodb | Sub-documents and arrays | Declared under `fields:` with a nested type; inference unchanged |
| snowflake | `VARIANT`, through `parse_json` | `ARRAY`, `OBJECT`, `MAP`, `VARIANT` as JSON text; type them with a `columns:` contract |

Wherever a column picks a document, a key or a partition (a merge key, cosmosdb's `id`/`id_from` and
partition key, deltalake's partition columns, a kafka or eventhubs key), a nested column is refused by
name: compare a flat value instead. A sink writing JSON refuses a map whose keys share the same text.

Two reads changed shape in these releases: elasticsearch's typed `nested` fields (0.4.0) and
databricks' `STRUCT`/`ARRAY`/`MAP` columns (0.4.0) used to land as JSON text. To keep the text, list
the field under elasticsearch's `json_fields:`, read `to_json(col)` through databricks' `query:`, or
cast in the pipeline (`col::JSON::VARCHAR`).

## Ambient cloud identity

pz starts a packaged connector with a cleared environment, so a cloud SDK inside it only finds an
ambient identity that needs no variable: a VM's metadata endpoint or a login file under `HOME`. From
pz 0.14.0, a connector that declares a cloud group also receives that cloud's identity variables,
which is what managed identity on Container Apps and App Service, AKS workload identity, IRSA, ECS
task roles and GCP federation need. The full variable lists, and what they include, are in
[the environment variables reference](/reference/environment-variables/#ambient-identity-groups).

| Connector | Declares | From | Modes it unlocks |
|---|---|---|---|
| bigquery | `gcp` | 0.3.0 | `auth: adc` through `GOOGLE_APPLICATION_CREDENTIALS` (workload identity federation) |
| cosmosdb | `azure` | 0.3.0 | `auth: credential_chain` and `managed_identity` off a VM, and a service principal set through `AZURE_CLIENT_SECRET` |
| deltalake | `aws`, `azure` | 0.4.0 | An S3 root with no keys, and an Azure root with only `account_name`, off a VM. Azure reads need 0.6.1. |
| eventhubs | `azure` | 0.3.0 | `auth: credential_chain` and `managed_identity` off a VM, and a service principal set through `AZURE_CLIENT_SECRET` |

Both sides need the new version: a declaring connector on an older pz, or an older connector on pz
0.14.0, gets the cleared environment as before. `pz restore` shows the grant as
`receives host identity: <groups>` under the package. The other connectors here take their
credentials as connection options and declare nothing.

## Telemetry

From pz 0.11.0, a connector can report what it asked of its remote service: requests, wire bytes,
remote time, throttles, a cost in the service's own unit, and connector-specific extras. They land
on the node in `run_results.json`, in the NDJSON events and, with OpenTelemetry on, in `remote.*`
spans. The contract is described in
[Author a connector](/how-to/author-a-connector/#reporting-remote-stats), and the run-level view in
[Observe runs with Azure Monitor](/how-to/observe-runs-with-azure-monitor/). Telemetry ships from
BigQuery, ClickHouse, Cosmos DB, Databricks, Elasticsearch, Event Hubs, GitHub, Kafka and MongoDB
0.2.0, and from Delta Lake and Snowflake 0.3.0.

| Connector | Reports |
|---|---|
| bigquery | Requests, wire bytes and 429/503 throttles from the REST handler; each Storage Read stream counts as a request. Job statistics give remote time, cost in `bytes_billed`, and extras `bigquery.slot_ms`/`bigquery.bytes_processed`. |
| clickhouse | HTTP requests, wire bytes and 429/503 throttles. `X-ClickHouse-Summary` gives remote time, cost in `bytes_scanned`, and extras `clickhouse.read_rows`/`clickhouse.written_rows` (data statements only). |
| cosmosdb | Cost in `ru` (RequestCharge), remote time from `x-ms-request-duration-ms`, and document extras. Exports `Azure.Cosmos.Operation` spans. |
| databricks | Requests, wire bytes and 429/503 throttles for every statement, poll and file call; extras `databricks.statements`/`databricks.chunks`. No remote time or cost. |
| deltalake | Writes only: one request per delta-rs call, wire bytes are the Arrow payload, extra `deltalake.commits`. Reads report nothing. |
| elasticsearch | Requests, wire bytes and 429/503 throttles; remote time from search and bulk `took`; extras `elasticsearch.shards_failed`/`elasticsearch.bulk_items_failed`. Exports `Elastic.Transport` spans. No cost. |
| eventhubs | One request per receive or send batch, wire bytes, `ServiceBusy` as throttled; extras `eventhubs.events`/`eventhubs.batches`. No remote time or cost. |
| github | Requests and wire bytes from the HTTP handler; cost is 1 `requests` unit per successful call. A primary rate-limit 403 counts as throttled. No remote time. |
| kafka | librdkafka statistics deltas: requests from `tx`, plus wire bytes. No throttles: librdkafka's throttle is a rolling-window histogram. |
| mongodb | Requests counted at the connector's call sites; extras `mongodb.documents`/`mongodb.get_mores`; error 16500 counts as throttled. Exports `MongoDB.Driver` spans. No remote time. |
| snowflake | One request per statement and extra `snowflake.statements`. No throttles, remote time or cost. |

Read the numbers as lower bounds: retries inside a connector's client library are invisible to
the counters, so a count can be lower than the traffic on the wire.

- **Snowflake** telemetry is validated by unit tests only; no account or emulator was available
  to run it end to end.
- **Delta Lake** reads run as a native `delta_scan` inside DuckDB, so no read bytes pass
  through the connector and none are reported.

## Related

- [Connector matrix](/connectors/): every builtin connector's capabilities, and how a packaged
  connector gets restored.
- [Connectors](/concepts/connectors/): what a connector is, the three tiers, isolation.
- [Author a connector](/how-to/author-a-connector/): the ABI and test suite every connector here
  implements.
