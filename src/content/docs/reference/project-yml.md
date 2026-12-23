---
title: "project.yml"
description: "Every key project.yml accepts, its type, its default, and the error code it raises when malformed."
sidebar:
  order: 2
---

This page lists every key `project.yml` accepts: its type, its default, and what happens when
it is malformed. For what the file is for and how it fits with `connections.yml` and
`pipelines/*.sql`, see [Project layout](/concepts/project-layout/).

## Annotated sample

```yaml title="project.yml"
name: acme_orders
version: 0.4.0

# Engine-version constraint. Reserved; not checked against the running pz build yet.
pz: ">=1.0 <2.0"

# Non-builtin connector packages to restore. Builtin connectors need no entry.
connectors:
  - package: Some.Connector.Package
    version: 1.0.0

# DuckDB extensions pipeline SQL calls, installed and loaded before any SQL runs.
extensions:
  - jev
  - spatial

# Referenced in SQL via {{ var('min_amount') }}. Values may use ${VAR} interpolation.
vars:
  min_amount: 10
  statuses: [shipped, returned]
  # The long form declares a type, for editors and forms (pz 0.30.0).
  region:
    type: string
    default: eu
    description: Sales region the report covers
    options: [eu, us]

engine:
  threads: 4
  batch_bytes: 33554432
  force_universal: false
  check_samples: true
  node_timeout: 45m
  duckdb:
    memory_limit: 4GiB
    threads: 4
    temp_directory: /tmp/pz-duckdb
  breaker:
    failure_threshold: 5
    cool_down: 2m

# After each run, delete staging.duckdb from all but the newest 10 runs.
retention:
  keep_last: 10

state:
  backend: local

on_source_drift: warn
```

## Top-level keys

An unrecognized top-level key is `PZ0101`, except a leftover dbt-style `outputs:` block, which
gets the targeted `PZ0347`.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `name` | string | required (`PZ0101`) | The project's identity. Appears in the `run_started` event's `projectName` field. |
| `version` | string | required (`PZ0101`) | The project's own version string. Free text; nothing checks it. |
| `pz` | string | none | Engine version constraint, e.g. `">=1.0 <2.0"`. Reserved and accepted; not enforced against the running build yet. |
| `connectors` | list of `{package, version}` | empty | Non-builtin connector packages `pz restore` resolves. Builtin connectors ([localfiles](/connectors/localfiles/), [postgres](/connectors/postgres/), [s3](/connectors/s3/), [sqlserver](/connectors/sqlserver/), [azureblob](/connectors/azureblob/), [gcs](/connectors/gcs/), [http](/connectors/http/), [mysql](/connectors/mysql/), [sqlite](/connectors/sqlite/), [duckdb](/connectors/duckdb/), [ducklake](/connectors/ducklake/), [motherduck](/connectors/motherduck/), [quack](/connectors/quack/), [iceberg](/connectors/iceberg/), [sftp](/connectors/sftp/)) need no entry. Quote `version:`, e.g. `version: "1.10"` — a bare decimal like `1.10` is the YAML number `1.1`, a different package, and is refused rather than silently restored wrong. |
| `extensions` | list of extension names | empty | DuckDB extensions, core or community, that pipeline SQL calls. See [`extensions:`](#extensions) below. |
| `vars` | map of name to value | empty | Project variables, read in SQL via `{{ var('name') }}`. Overridable per invocation with `pz run --vars '{...}'`. Values may reference `${VAR}`. A var may declare a type: see [`vars:`](#vars). |
| `engine` | map | see below | Concurrency, batching, and DuckDB settings. |
| `retention` | map, or `off`/`false`/`no` | `keep_last: 10` | Automatic disk reclamation at the end of every run. |
| `state` | map | `backend: local` | Where watermarks, run results, and the run-event stream live. |
| `on_source_drift` | `ignore`\|`warn`\|`fail` | `ignore` | Run-time schema drift policy for contract-less source entities. |
| `docs` | map: `title`, `intro` | none | The catalog index `pz docs` writes (pz 0.26.0). See [`docs:`](#docs) below. |
| `profile` | map | none (no profiling) | Opts every source and table pipeline in to a data profile. See [`profile:`](#profile) below. |
| `feeds` | — | retired | Removed. Declaring it is `PZ0352`: feeds are host configuration (`PZ_FEEDS` or `pz restore --feeds`), not project authoring. |

## `extensions:`

A list of DuckDB extension names, core (`spatial`, …) or community (`jev`, `h3`, …).
Before any SQL runs, in every session that runs or validates the project, pz installs and loads
each one the way DuckDB does: `INSTALL <name>` for a core extension, `INSTALL <name> FROM community`
for any other name, then `LOAD <name>`. Every pipeline sees the same extensions, whatever order the
pipelines run in.

```yaml
extensions:
  - jev
```

- **Names** are lowercase letters, digits and underscores, listed once each. Anything else
  (`Jev`, ` jev`, a number, a duplicate) is `PZ0101`.
- **List only what pipeline SQL calls directly.** The extensions connectors and file formats need
  (`httpfs`, `azure`, `iceberg`, `excel`, …) are loaded by those connectors.
- **Write no `INSTALL`/`LOAD` in pipeline files.** A pipeline is one query.
- **Offline:** an extension file already in DuckDB's extensions folder is used without a download.
  See [Use a DuckDB extension](/how-to/use-a-duckdb-extension/).
- **Failure:** a listed extension that cannot be installed or loaded is `PZ0402`, reported for
  every such extension before any node runs. A pipeline calling a function from an extension that
  is not listed fails the pre-run SQL check (`PZ0401`) with a hint to list it.
- **Run record:** the terminal `run_results.json` lists each loaded extension with the build DuckDB
  reports for it, so a behaviour change can be traced to a new extension build.
- **Security:** an extension is native code that runs inside pz with the run's data and
  credentials. A community extension can be published by anyone; list one only if you trust it.

## `vars:`

A var is a name and a value. The short form is the value itself (`min_amount: 10`). The long form
(pz 0.30.0) declares a type, so an editor or a form can offer the right input and pz can check every
value given:

```yaml
vars:
  since:
    type: date
    default: 2026-01-01
    description: First order date the backfill reads
  region:
    type: string
    default: eu
    options: [eu, us]
```

| Key | Meaning |
|---|---|
| `type` | `string`, `integer`, `number`, `boolean` or `date` (`yyyy-MM-dd`). |
| `default` | Required. The value used when `--vars` does not set the var. May use `${VAR}`. |
| `description` | Plain text shown next to the var. Cannot use `${VAR}`. |
| `options` | A non-empty list: the only values the var accepts. Cannot use `${VAR}`. |

A mapping is the long form only when `type` is one of the five types and its keys are only these
four; any other mapping stays a plain var, as before. The default and every `--vars` value are
coerced to the type, and a string that spells a value of the type is accepted (`"10"` for an
integer, `"true"` for a boolean), since environment values and form fields are text. A value that
is not of the type, or not one of `options`, is `PZ0138`. The error never prints a `--vars` value,
a value read from the environment, or the value of a var whose name looks like a credential.

The compiled manifest lists every var under `vars[]` (`name`, `type`, `default`, `description`,
`options`). A var whose default reads the environment, or whose name looks like a credential, is
listed with `withheld: true` and only its name and type: its value is this machine's and may be a
secret.

## `engine:`

Every sub-key below is malformed-value errors as `PZ0120`, aggregated: a typo'd `threads:
banana` is refused, never silently defaulted.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `threads` | integer, >= 1 | `4` | How many nodes the dispatcher runs concurrently. |
| `batch_bytes` | integer, 1MiB–512MiB | `33554432` (32MiB) | Target size of one Arrow batch on the universal (non-native) execution path. |
| `force_universal` | bool | `false` | Force every entity through the universal batch path, skipping native scan/copy tiers. |
| `check_samples` | bool | `true` | Project-wide default for whether a failing check reports sample violating rows. |
| `check_blocks` | `sink`\|`none` | `none` | Project-wide default for whether a failing check holds back the sink writes downstream of it (pz 0.30.0). Applies to `severity: error` checks only; a check's own `blocks:` overrides it. See [Checks](/concepts/checks/#blocking-checks). |
| `node_timeout` | duration | unbounded | The longest one attempt of one node may run before it is cancelled. Applies per attempt, per node — a node retried after a transient failure gets the full duration again. |
| `duckdb.memory_limit` | string | DuckDB's own default | DuckDB's `memory_limit` setting, e.g. `4GiB`. |
| `duckdb.threads` | integer | DuckDB's own default | DuckDB's own thread pool size, independent of `engine.threads`. |
| `duckdb.temp_directory` | string | DuckDB's own default | Where DuckDB spills to disk under memory pressure. |
| `breaker.failure_threshold` | integer, 1–2147483647 | breaker disabled | Consecutive failures against one connection before its circuit breaker opens (`PZ0506`). Required if `breaker:` is present at all. |
| `breaker.cool_down` | duration | breaker disabled | How long the breaker stays open before allowing another attempt. Required if `breaker:` is present at all. |

`breaker:` is absent by default, meaning no circuit breaker runs. Declaring it requires both
`failure_threshold` and `cool_down` together; either one alone is `PZ0120`. The same
`failure_threshold`/`cool_down` pair applies to every connection's own breaker instance; there is
no per-connection override.

`node_timeout:` is absent by default, meaning no node is ever cancelled for running long. When set,
an attempt that exceeds it is cancelled: if the node stops in time the attempt fails with `PZ0525`
and is not retried in the same run (a cancelled attempt can leave half-built staging a second
attempt would collide with) — `pz retry` reruns it in a fresh run. If the node does not stop within
a grace period after cancellation, the run raises `PZ0526` and cancels everything else still
pending, since the unresponsive work may still be holding the run's one DuckDB connection.

## `retention:`

```yaml
retention:
  keep_last: 10             # after each run, sweep older than the newest 10 runs
```

| Key | Type | Default | Meaning |
|---|---|---|---|
| `keep_last` | integer, >= 1 | `10` | Runs to keep after each automatic sweep. `0` is rejected (`PZ0123`): the run that just finished is never a candidate for deletion. |

Writing `retention: off` (also `false` or `no`, any case) disables the automatic sweep entirely;
manage disk with `pz clean` by hand instead. A scalar outside that off-set, or a map with a
missing or invalid `keep_last`, is `PZ0123`. Under a SQL-backed `state.artifacts`, the sweep
deletes whole runs from the store rather than only `staging.duckdb`. See
[Move state off the local disk](/how-to/remote-state/).

## `state:`

```yaml
state:
  backend: sqlserver        # local (default) | sqlserver | http
  connection: ops           # a connection name from connections.yml, connector: sqlserver
  schema: pz                # SQL schema name (default: pz)
  artifacts: true           # persist run results (default: true when backend is not local)
  events: false              # persist the run-event stream (default: false)
```

| Key | Type | Default | `PZ_STATE_*` counterpart | Meaning |
|---|---|---|---|---|
| `backend` | `local`\|`sqlserver`\|`http` | `local` | `PZ_STATE_BACKEND` | Which store watermarks, sync state, and (per the other keys) run artifacts/events live in. |
| `connection` | connection name | none | — | Names a `connections.yml` entry whose `connector:` is `sqlserver`. Its credential bag is reused verbatim. |
| — | connection string | none | `PZ_STATE_CONNECTION_STRING` | A full SQL Server connection string from the environment. No `project.yml` spelling: it is a credential. |
| `schema` | string | `pz` | `PZ_STATE_SCHEMA` | The SQL schema `pz` creates its tables in. |
| `artifacts` | bool | `true` when `backend` is not `local` | `PZ_STATE_ARTIFACTS` | Persist run results to the backend instead of `run_results.json`. |
| `events` | bool | `false` | `PZ_STATE_EVENTS` | Persist the NDJSON event stream to the backend, in addition to stdout. Requires `artifacts: true` (`PZ0124`). |
| `url` | URL | none | `PZ_STATE_URL` | `backend: http` only. The run-scoped state endpoint a server issued for this run. Must be an absolute `http`/`https` URL (`PZ0125`). |
| — | bearer token | none | `PZ_STATE_TOKEN` | `backend: http` only. Sent as `Authorization: Bearer …` when set. No `project.yml` spelling: it is a credential. |
| `timeout_seconds` | integer, 1–3600 | `100` | `PZ_STATE_TIMEOUT_SECONDS` | `backend: http` only. How long one state request may take; past it the request fails with `PZ0518`. |

Each backend accepts only its own keys; a key from a different backend is `PZ0124`.
`backend: local` accepts `backend` alone; `backend: sqlserver` adds `connection`/`schema`/
`artifacts`/`events`; `backend: http` adds `url`/`timeout_seconds` (plus `artifacts`/`events`,
which may only be `false`). An explicit `project.yml` key always wins over its `PZ_STATE_*` counterpart: the
environment supplies defaults for a project that expresses no opinion, never an override. Full
detail is in [Move state off the local disk](/how-to/remote-state/).

## `docs:`

```yaml
docs:
  title: Shop pipelines
  intro: docs/intro.md
```

Frames the catalog `pz docs` writes (pz 0.26.0). `title` is the index heading; `intro` is a project-relative
path to a markdown file whose text opens the index. A `title` that is not text, or an `intro` that is not an
existing project-relative `.md` file, is `PZ0150`. The block changes nothing a run does. See
[Document a project and generate a catalog](/how-to/document-a-project/).

## `profile:`

```yaml
profile:
  default: basic        # basic | full
  timeout: 30s          # per node
  max_rows: 100000000   # a table with more rows is skipped unless the node sets sample:
```

Opts every SourceLoad and table pipeline in to a data profile after it lands, as if each declared
`profile: <default>`. A node's own `profile:` (on its entity `read:`, `source()` call or sidecar) wins
over the default, and `profile: false` on a node opts it out. Without a `profile:` block, and
without a node-level declaration, nothing is profiled and nothing changes. `PZ_PROFILE=off` in the
environment turns every profile off. A malformed block is `PZ0369`. See
[Profile the data a node lands](/how-to/profile-the-data-a-node-lands/).

## `on_source_drift:`

```yaml
on_source_drift: warn        # ignore (default) | warn | fail
```

Run-time policy for contract-less source entities, those with no `columns:` under
`entities: <e>: read:`. `ignore` (the default) does nothing. `warn` and `fail` describe the
staged entity, seed a baseline on first sighting, and diff later runs against it: `warn`
publishes a `source_drift_detected` event and continues; `fail` fails the load node with
`PZ0331`. Any other value is `PZ0126`. See
[Detect schema drift at run time](/how-to/handle-schema-drift/), including `pz schema accept`.

## Errors

| Code | Meaning |
|---|---|
| [`PZ0101`](/reference/error-codes/) | Missing `name`/`version`, a malformed `connectors`/`vars`/`engine` shape, or an unrecognized top-level key. |
| [`PZ0102`](/reference/error-codes/) | `vars:` is not a mapping of name to value (also raised for a malformed `--vars` flag). |
| [`PZ0103`](/reference/error-codes/) | A `${VAR}` reference in `vars:` names a variable that is not set in the environment. |
| [`PZ0120`](/reference/error-codes/) | `engine:` or one of its sub-keys is malformed or out of bounds. |
| [`PZ0123`](/reference/error-codes/) | `retention:` is malformed: not `off` and not a map with a valid `keep_last`. |
| [`PZ0124`](/reference/error-codes/) | `state:` is malformed, names an unknown backend, or sets a key that backend does not accept. |
| [`PZ0125`](/reference/error-codes/) | `state.connection` names an entity that does not resolve to usable credentials. |
| [`PZ0126`](/reference/error-codes/) | `on_source_drift:` is not `ignore`, `warn`, or `fail`. |
| [`PZ0138`](/reference/error-codes/) | A typed var is wrong: an unknown `type`, a missing `default`, `options` that are not a list, `${VAR}` in `options` or `description`, or a default or `--vars` value that is not of the type or not one of its options. |
| [`PZ0331`](/reference/error-codes/) | A source's observed schema drifted from its baseline under `on_source_drift: fail`. |
| [`PZ0347`](/reference/error-codes/) | A top-level `outputs:` block is present. That block is retired; declare each place as a connection in `connections.yml`. |
| [`PZ0352`](/reference/error-codes/) | A top-level `feeds:` key is present. Feeds are host configuration now, set via `PZ_FEEDS` or `pz restore --feeds`. |
| [`PZ0402`](/reference/error-codes/) | An extension listed under `extensions:` could not be installed or loaded. |
| [`PZ0525`](/reference/error-codes/) | A node's attempt ran longer than `engine.node_timeout` and was cancelled. |
| [`PZ0526`](/reference/error-codes/) | A node cancelled for exceeding `engine.node_timeout` did not stop within the grace period. |

## Related

- [Project layout](/concepts/project-layout/): where `project.yml` sits among the rest of the project's files.
- [connections.yml reference](/reference/connections-yml/): the file `project.yml`'s `connectors:` and `state.connection` point into.
- [Move state off the local disk](/how-to/remote-state/): the operator's guide to the `state:` block.
- [Detect schema drift at run time](/how-to/handle-schema-drift/): the operator's guide to `on_source_drift:`.
- [CLI reference](/reference/cli/): the verbs and flags that read `project.yml`.
