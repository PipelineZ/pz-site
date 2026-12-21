---
title: "Error codes"
description: "The full PZ#### error registry, one table per family, generated from the pz source."
sidebar:
  order: 6
---

Every error `pz` raises carries a stable `PZ####` code, grouped below by the stage of the
system that raises it. In a terminal an error prints as `error PZ####: <message>`, then the
location (`--> <file>:<line>:<col>`), the line with a caret under the problem, `= hint: <hint>`
and the first fix; with `--log-format json` it stays one line, `error PZ####: <message>
(<file>:<line>), hint: <hint>`. Location, hint and fix are each omitted when the error carries
none. See [Errors and warnings](/reference/cli/#errors-and-warnings).
To look a code up from the terminal or from an agent, run [`pz explain <code>`](/reference/cli/#pz-explain)
or call the MCP tool `pz_explain`; both read the same offline catalog (since pz 0.25.0), which
carries a name, an area and a description for every code below, and since pz 0.29.0 how to fix it
and whether running again can help.

Every code has a page of its own at `/errors/pz####/` (for example [PZ0501](/errors/pz0501/)),
generated from that catalog: the description, the fix and the retry verdict. A run failure links
its page in the `docsUrl` of its [diagnostic](/reference/events/#failure-diagnostics), and the
terminal prints it under the failed node.

## 01xx: Loading

Raised while reading `project.yml`, `connections.yml`, and `pipelines/`, before compiling the DAG.

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0101` | YamlShape | A project YAML file is malformed: not valid YAML, not a mapping where one is required, or an unrecognized key. | Loading any project file |
| `PZ0102` | VarsInvalid | `--vars` text failed to parse as JSON, or parsed to something other than a JSON object. | `pz` CLI startup |
| `PZ0103` | UndeclaredEnvVar | An `env()` call or a `${VAR}` reference names an environment variable that is not set. | Rendering pipeline SQL, loading connections.yml |
| `PZ0104` | TemplateError | A pipeline's template failed to parse or render, for a reason other than an unset environment variable. | Rendering pipeline SQL |
| `PZ0110` | DuplicateName | Two `.sql` files define the same pipeline name. | Loading pipelines |
| `PZ0111` | SidecarUnknownPipeline | A sidecar's `pipeline:` key names a pipeline no `.sql` file defines. | Loading `pipelines/configs/*.yml` |
| `PZ0112` | RemovedInputField | A sink declares the removed `input:` field; a pipeline's own `INSERT INTO {{ sink(...) }}` is the load binding. | Loading connections.yml, rendering pipeline SQL |
| `PZ0113` | InvalidCheck | A sidecar check is invalid: unknown type, malformed per-type option, unrecognized option key, or two identical checks declared on one pipeline. | Loading `pipelines/configs/*.yml` |
| `PZ0120` | InvalidEngineConfig | project.yml's `engine:` block is malformed. | Loading project.yml |
| `PZ0121` | RetryConfigInvalid | A `retry:` block, in connections.yml or at a call site, is malformed, out of bounds, or has an unparseable duration. | Loading connections.yml, rendering pipeline SQL |
| `PZ0122` | ConcurrencyConfigInvalid | `max_concurrency:` is not an integer, or is less than 1. | Loading connections.yml |
| `PZ0123` | RetentionConfigInvalid | project.yml's `retention:` block is malformed, or sets `keep_last` below 1. | Loading project.yml |
| `PZ0124` | StateBackendConfigInvalid | project.yml's `state:` block is malformed, names an unknown backend, or sets backend-specific keys under `backend: local`. | Loading project.yml |
| `PZ0125` | StateConnectionInvalid | `state.connection` names a connection connections.yml does not declare, or one whose connector is not sqlserver. | Loading project.yml |
| `PZ0126` | DriftPolicyInvalid | project.yml's `on_source_drift:` is not `ignore`, `warn`, or `fail`. | Loading project.yml |
| `PZ0127` | SchemaAcceptTargetInvalid | `pz schema accept`'s `<connection>.<entity>` argument does not resolve to a dataset with a recorded observed schema. | `pz schema accept` |
| `PZ0130` | InitTargetNotEmpty | `pz init`'s target directory exists and is not empty. | `pz init` |
| `PZ0131` | InitTemplateUnknown | `pz init --template` names a template id that does not exist. | `pz init` |
| `PZ0132` | InitInvocationInvalid | `pz init` was given neither a name nor `--list-templates`, or both. | `pz init` |
| `PZ0133` | EnvRefNotInterpolatedInEntity | A `${VAR}` reference appears inside an `entities: <e>: read:`/`write:` block, which is never interpolated — the connector receives the literal text. A warning, not an error. | Loading connections.yml |
| `PZ0150` | IntentInvalid | An intent key is malformed: a `description:` that is not plain text or is longer than 2000 characters, an empty or non-text `owner:`, a `pii:` that is not `true` or `false`, or a malformed `project.yml` `docs:` block (`title` text, `intro` a project-relative markdown file that exists). | Loading connections.yml, a pipeline sidecar or project.yml |
| `PZ0151` | ColumnIntentMixedTyping | A warning. One `columns:` list mixes entries with a `type:` and entries without. An entry without a type documents a column; a type there is documentation too, never a contract. Declare the contract under `read: columns:`. | Loading connections.yml |
| `PZ0152` | DocsCoverageBelowMinimum | `pz docs --check-coverage` found nodes, or columns of documented nodes, without a description under the `--min` percentage. The message names the coverage and the first undocumented items. | `pz docs --check-coverage` |
| `PZ0134` | MaterializationInvalid | A sidecar's `materialization:` is not `table`, `view`, or `ephemeral`. | Loading `pipelines/configs/*.yml` |
| `PZ0135` | YamlExtensionIgnored | A `*.yaml` file sits where pz only ever looks for `*.yml`, so it is never loaded. A warning, not an error. | Loading a project |
| `PZ0136` | InvalidIdentifierName | A pipeline's file stem, or a connection name, is not a legal unquoted DuckDB identifier, or a connection name contains `__`. | Loading connections.yml, loading pipelines |
| `PZ0137` | UnsupportedOptionValue | A `source()`/`sink()` kwarg, or a YAML read/write option, holds a value that cannot be hashed into a node's content-addressed id. | Compiling the DAG |
| `PZ0138` | VarTypeInvalid | A typed var is wrong: an unknown `type`, a missing `default`, `options` that are not a list or read the environment, or a default or `--vars` value that is not of the declared type or not one of its `options` (pz 0.30.0). A string that spells a value of the type is accepted. | Loading `project.yml`, `--vars` |

## 02xx: Semantic

Raised while compiling the DAG: dependency edges, materialization rules, incremental
declarations, and node selection.

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0201` | UnresolvedRef | A `source()`/`ref()` call is malformed: missing arguments, or extra positional arguments where only keyword options belong. | Rendering pipeline SQL |
| `PZ0202` | Cycle | The pipeline DAG has a dependency cycle. | Compiling the DAG |
| `PZ0204` | EphemeralChain | An ephemeral pipeline `ref()`s another ephemeral pipeline. | Compiling the DAG |
| `PZ0205` | ChecksOnEphemeral | An ephemeral pipeline declares checks, but produces no node for a check to depend on. | Compiling the DAG |
| `PZ0206` | SinkBindingConflict | More than one pipeline's `sink()` call claims the same connection and entity. | Compiling the DAG |
| `PZ0208` | InvalidSinkCall | A `sink()` call is malformed: missing arguments, extra positional arguments, or a duplicated keyword. | Rendering pipeline SQL |
| `PZ0209` | MergeRequiresKeys | A `strategy: merge` write declares no `keys:`. | Compiling the DAG |
| `PZ0210` | SelectorNoMatch | A node selector names nothing: a flow name or `--select` atom matched zero nodes, or `pz preview` was given a node the project does not have. A mistyped option is `PZ0618`. | `pz run`/`pz plan` node selection, `pz preview` |
| `PZ0211` | KeysWithoutMerge | A write declares `keys:` with a strategy other than `merge`. | Compiling the DAG |
| `PZ0212` | CursorInvalid | An incremental cursor column is missing from, or mistyped in, a declared `columns:` contract. | Compiling the DAG |
| `PZ0213` | WindowConfigInvalid | A bounded-window config (`max_window`/`initial`/`until`) violates a semantic rule, such as `until` not exceeding `initial`. | Compiling the DAG |
| `PZ0214` | IncrementalAppendUnacknowledged | An incremental read feeds a `strategy: append` write without `duplicates: accept`. | Compiling the DAG |
| `PZ0215` | MultiFlowNeedsSelection | A bare `pz run` on a project with two or more independent flows must name a flow, or pass `--select`/`--all`. | `pz run`/`pz plan` |
| `PZ0216` | SelectionConflict | Positional flow names, `--select`, and `--all` were combined; they are mutually exclusive. | `pz run`/`pz plan` |
| `PZ0217` | TemplatedPathCursorInvalid | A dataset's `path` uses date tokens, but the dataset has no incremental cursor of a date/timestamp type. | Compiling the DAG |
| `PZ0218` | TemplatedPathTokensInvalid | A `path`'s date-token sequence is malformed: an unknown token, or tokens that are not a contiguous coarse-to-fine run. | Compiling the DAG |
| `PZ0219` | PartitionedOutputConfigInvalid | A partitioned write's `partition_by:` does not name a column or list of columns, or disagrees with `path:`. | Compiling the DAG |
| `PZ0221` | TemplatedPathWindowRequired | A date-templated `path` needs a bounded window (`initial:` and `max_window:`) so every run carries watermark bounds. | Compiling the DAG |
| `PZ0222` | FilesPerPartitionInvalid | `files_per_partition` is not a positive integer. | Compiling the DAG |
| `PZ0223` | DeadLeafPipeline | A non-ephemeral pipeline neither loads to a sink nor is consumed by any `ref()`. A warning, not an error. | Compiling the DAG |
| `PZ0224` | UnrecognizedWatermarkExpression | A `watermark()` comparison does not match the one recognized pattern, or resolves to a table that doesn't trace to the claimed dataset. | Compiling the DAG |
| `PZ0225` | ConflictingIncrementalDeclaration | A dataset declares both a YAML `sync:` (or retired `incremental:`) block and a SQL `watermark()` call. | Compiling the DAG |
| `PZ0227` | WatermarkCursorUndeclared | A `watermark()` call's cursor column is absent from the dataset's declared `columns:` contract, or its type is unsupported. | Compiling the DAG |
| `PZ0229` | DescendingCursorTruncatable | An incremental dataset combines a descending cursor order with a page limit, which could advance the watermark past unfetched rows. | Compiling the DAG |
| `PZ0230` | PipelineNameCollidesWithStaging | A non-ephemeral pipeline's name, case-insensitively, is the same staging relation name a source it reads stages to. | Compiling the DAG |
| `PZ0231` | WatermarkCursorDisagreement | Two `watermark()` comparisons for the same source/dataset name different cursor columns. | Compiling the DAG |
| `PZ0232` | RunIdentityInRenderedSql | A pipeline's rendered SQL embeds `run_id`/`run_started_at`, which changes every run and defeats `pz retry`'s node-id match against a prior run. A warning, not an error. | Compiling the DAG |

## 030x: Connector host

Raised resolving, installing, and running connector packages, including process-hosted ones.

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0301` | ConnectorConfigInvalid | A connection or entity config value fails the connector's own published schema: a missing required key, or an unrecognized option. Also a contract column's `pointer` on a connector that does not read nested fields, raised again when `pz run` opens the source. | Loading connections.yml, validating connector config, running a node |
| `PZ0304` | ConnectorPackageMissing | A project declares a non-builtin connector package not present in the resolved package set. | Resolving connectors |
| `PZ0305` | ConnectorNotInstalled | A declared connector's package is not installed under `.pz/packages`. | Building the connector registry, running a node |
| `PZ0306` | ProtocolMismatch | A process-hosted connector's manifest declares a `runtime` the host does not recognize. | Loading a connector manifest |
| `PZ0307` | NoConnectorEntryPoint | A process-hosted connector's manifest has no entrypoint for the current runtime identifier. | Loading a connector manifest |
| `PZ0345` | ReservedConnectionKey | A connector's own config schema declares a key pz reserves at the connection level. | Validating connector config |
| `PZ0354` | ProcessEntrypointMissing | A process-hosted connector's manifest leaves the host no usable entrypoint to spawn. | Starting a process-hosted connector |
| `PZ0355` | ConnectorSpawnFailed | Launching a process-hosted connector's executable failed, or its control-socket path is too deep. | Starting a process-hosted connector |
| `PZ0356` | ConnectorHandshakeFailed | A process-hosted connector's startup handshake failed: a timeout, a malformed Hello message, or a manifest/capability mismatch. If the connector process had already exited by the time the host detected the failure, the message also names its exit code (and POSIX signal, when the exit code encodes one). | Starting a process-hosted connector |
| `PZ0357` | ProtocolViolation | A process-hosted connector violated the wire protocol while still running: a bad or reused data-plane ticket, or a malformed Arrow IPC reply. | Reading or writing through a process-hosted connector |
| `PZ0358` | ConnectorDiedMidOperation | A process-hosted connector's executable exited unexpectedly during an in-flight operation. The message names its exit code (and POSIX signal, when the exit code encodes one). | Reading or writing through a process-hosted connector |
| `PZ0360` | ExternalConnectorNotOutOfProcess | A non-builtin connector package declares runtime `"dotnet"`, or ships no manifest; external connectors must run out of process. | Building the connector registry |
| `PZ0364` | ConnectorConfigWarning | A non-blocking connector config warning: a connector's own `ValidateAsync` reported one, such as sftp's unpinned `host_key_fingerprint` or http credentials sent to an `http://` `base_url`; or an incremental http dataset whose `watermark_format` has a unit of a day or longer (and whose cursor is not a date) feeds an `append` sink, which lands re-read rows again. Never fails `pz validate`. | Validating connector config, compiling the DAG |

## 031x: Native path

Raised planning a node's execution tier, including capability checks and DuckDB native scans.

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0311` | NativeSetupFailed | A DuckDB native setup statement failed: an extension load, a secret, a session setting, or an attach. Includes the `excel`/`avro` extensions xlsx/avro need, whose first use on a machine and DuckDB version downloads them — with the hint "first use needs network access to install the DuckDB &lt;ext&gt; extension" when that install has no network to reach. The message never includes a credential. | Running a node on the native tier |
| `PZ0312` | NativePathRequired | A dataset option needs the universal read path, but its connector supports only the native path. | Compiling the DAG, planning execution |
| `PZ0313` | WindowCapabilityMissing | A dataset declares `max_window`, but its connector does not declare bounded-window support. | Planning execution |
| `PZ0314` | TemplatingCapabilityMissing | A date-templated `path`, or a write's `partition_by`, needs a capability its connector does not declare. | Planning execution |
| `PZ0315` | SyncStateConflict | Two resume mechanisms are declared for one dataset: a SQL `watermark()` alongside `sync: {mode: auto}`, or an ordered cursor on a connector managing its own change feed. | Compiling the DAG, planning execution |
| `PZ0316` | SyncPartitionedReadConflict | A `sync:` dataset's connector reads in parallel partitions, but one opaque continuation token cannot reconcile across them. | Planning execution |
| `PZ0317` | PacingUnsupported | An instance declares `rate_limit:`, but its connector does not support pacing. | Planning execution |
| `PZ0318` | RateLimitConfigInvalid | A `rate_limit:` block is malformed, out of bounds, or declared under `read:`/`write:` instead of the connection. | Loading connections.yml, rendering pipeline SQL |
| `PZ0319` | PartitionIdentityInvalid | A connector declared stable partition ids but a planned partition lacks one, or declared checkpointable reads without stable partition ids. | Planning execution, running a node |
| `PZ0353` | NativePathContractMismatch | A native-path connector refused the read or write at plan time: a declared `columns:` contract disagrees with what it reads, its file does not exist yet, or its options conflict. Raised only for a node the run executes; on a node outside the run's selection the refusal is recorded in `plan.json` instead. | Planning execution |
| `PZ0359` | UnsignedExtensionRefused | A native scan needs an unsigned DuckDB extension, and the connection does not set `allow_unsigned_extensions: true`. | Planning execution |
| `PZ0361` | FileFormatUnsupported | A file-place connector (localfiles, s3, gcs, azureblob, sftp) was asked for a `format:` it does not support: an unknown name, `format` missing where the connector has no default, a read-only format asked to write (`avro`, always; any format asked to write on sftp or a managed/universal write path), an `xlsx` write asked on s3/gcs/azureblob (localfiles-only, because DuckDB's excel writer aborts the whole process on a failed remote write), or a native-only format/option (json `layout: array`, `xlsx`, `avro`) asked on a connector or tier with no native path — sftp refuses `xlsx`/`avro` outright, and an `xlsx` read matching more than one file (a glob or date-templated `path:`) is refused too, since `read_xlsx` reads exactly one workbook. The "supported:" set in the message is `avro, csv, json, parquet, tsv, xlsx`. | Planning execution |
| `PZ0362` | FileFormatOptionInvalid | A format-scoped option is declared on a format that does not admit it (`delimiter` on tsv or parquet, `layout` on csv or parquet, `sheet`/`header` on any format but xlsx), or carries an invalid value (a multi-character or quote/newline/carriage-return `delimiter`, a `layout` other than `ndjson`/`array`, a `header` that is not a boolean, an empty `sheet` name). | Planning execution |
| `PZ0363` | SyncStateNativeOnly | A token-resumed entity (feed-shaped, or `sync: {mode: cdc}`) sits on a connector whose read path is native-only; a native scan never drains the partition the sync token is captured from, so the entity could never advance. A native-capable connector with a universal path is simply routed to that path instead. Use a connector with a universal read path, or read the entity as full or cursor-incremental. | Planning execution |

## 032x: Restore and lock

Raised installing connector packages and checking them against `pz.lock.json`.

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0320` | RestoreFailed | `pz restore` could not resolve or download a declared connector package. | `pz restore` |
| `PZ0321` | LockDrift | Installed connector packages under `.pz/packages` do not match `pz.lock.json`, or (at `pz restore`, without `--update`) the declared connectors no longer match what the lock pins — a bumped version, or a new or removed connector. | Building the connector registry, `pz restore` |
| `PZ0322` | LockMissing | `pz.lock.json` is missing but the project declares non-builtin connectors. | Building the connector registry |
| `PZ0323` | FloatingVersionRejected | A connector package requirement names a floating version range, which `pz restore` does not accept. | `pz restore` |
| `PZ0324` | WriteModeUnsupported | A write's strategy is not supported by its target connector: `merge` without merge support, or `replace` without replace support. | Planning execution |
| `PZ0325` | PackageAssetCollision | Two resolved connector packages provide a library or native file with the same name. | Restoring packages |
| `PZ0326` | PackageContentMismatch | A file under `.pz/packages` no longer matches the content `pz.lock.json` recorded for it (modified, truncated, or replaced after restore). | Building the connector registry |
| `PZ0327` | LockedPackageChanged | A locked package downloaded during a pinned restore hashes differently from what `pz.lock.json` recorded: the same version was republished, or the feed's copy was tampered with. | `pz restore` |
| `PZ0328` | RestoreFeedUnreachable | `pz restore` could not reach a feed: unreachable (DNS, connection refused, timeout), or the feed refused the request (HTTP 401/403). | `pz restore` |
| `PZ0329` | RestoreDiskFailure | `pz restore` failed reading or writing under `.pz`: permission denied, disk full, or a file locked by another process. | `pz restore` |

## 033x: Connectivity

Raised connecting to declared connections, and validating the connections.yml read/write
surface. See also the [connections.yml reference](/reference/connections-yml/) for the same
codes from the YAML author's side.

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0330` | ConnectionCheckFailed | Could not connect to a declared connection. | `pz connector test`, connectivity validation |
| `PZ0331` | SchemaDrift | A live-fetched schema disagrees with a dataset's declared `columns:` contract or its last observed schema. | Connectivity validation, `pz run` |
| `PZ0332` | RetiredReadSurface | A dataset declares the retired top-level `incremental:` block. | Loading connections.yml |
| `PZ0333` | RetiredWriteSurface | A write declares the retired `mode:`/`keys:`/`accept_duplicates:` surface, or a `sink()` call passes a retired keyword. | Loading connections.yml, rendering pipeline SQL |
| `PZ0334` | SyncModeInvalid | A `sync:` block, or a write's `strategy`/`duplicates`/`on_delete`/`schema_policy`, is malformed or invalid. | Loading connections.yml, rendering pipeline SQL |
| `PZ0335` | IncompatiblePair | A resolved read shape is paired with a write strategy the compiler refuses, such as an incremental read feeding `strategy: replace`. | Compiling the DAG |
| `PZ0336` | CdcConsentMissing | A CDC-fed `strategy: merge` write has not declared `on_delete`. | Compiling the DAG |
| `PZ0337` | CdcDeleteRouteInvalid | `on_delete` is declared on a write that is not CDC-fed, or its delete keys cannot be routed. | Compiling the DAG |
| `PZ0338` | ChangeCaptureUnsupported | A `sync: {mode: cdc}` dataset's connector does not declare change-capture support, or its landed change rows violate the CDC contract. | Planning execution, running a node |
| `PZ0339` | DeleteApplyUnsupported | An `on_delete: delete`/`soft` write's connector does not support applying deletes. | Planning execution |
| `PZ0340` | CdcDeleteKeysUnavailable | At drain time, a CDC-fed merge write's declared merge keys are missing from, or null in, a deletes row. | Running a node |
| `PZ0341` | WriteSurfaceSplit | A read or write option is declared both in connections.yml and at the `source()`/`sink()` call site. | Loading connections.yml, rendering pipeline SQL |
| `PZ0344` | EntityNameInvalid | An entity name is empty, has an empty dotted segment, or contains whitespace. | Loading connections.yml, rendering pipeline SQL |
| `PZ0346` | RetiredConnectionDirectory | A `sources/` or `sinks/` directory is present. | Loading a project |
| `PZ0347` | RetiredOutputsBlock | A top-level `outputs:` block is present. | Loading connections.yml |
| `PZ0348` | RetiredEntityQualifier | `schema:`/`table:` is used under `read:`/`write:`, or as a `source()`/`sink()` keyword, instead of a qualified entity name. | Loading connections.yml, rendering pipeline SQL |
| `PZ0349` | SourceReadByMultiplePipelines | A source entity is read by more than one pipeline. | Compiling the DAG |
| `PZ0351` | WatermarkCeilingWithoutFloor | A `watermark()` comparison declares an upper bound on the cursor with no lower bound anywhere for that dataset. | Compiling the DAG |
| `PZ0352` | FeedsRemoved | project.yml declares the removed `feeds:` block. | Loading project.yml |
| `PZ0365` | RootEscape | A relative `path:`, once resolved against a localfiles/s3/gcs connection's `root:`, lands outside it (a `..` segment escapes). An absolute `path:` is unaffected — it ignores `root:` entirely, by design. | Planning execution, running a node |
| `PZ0366` | OAuth2RefreshTokenRotated | An http connection with `auth.type: oauth2_refresh_token` got a token response carrying a `refresh_token` different from the configured one: the provider rotates refresh tokens. pz has no secret store to keep the new one, and the configured token may now be revoked, so the read fails permanently and the new access token is never used. Configure the provider for non-rotating refresh tokens, authorize again and update `auth.refresh_token`, or set `auth.rotation: ignore` for a provider that keeps old refresh tokens valid. | Running a node |
| `PZ0367` | VariantConfigInvalid | A read's `variant:` is not a list of column names, repeats a name, or names the read's incremental cursor (a watermark compares a typed column, not a `VARIANT`). | Loading connections.yml, compiling a `source()` call |
| `PZ0368` | ColumnContractTypeInvalid | A `columns:` type that does not parse: not a flat type (`int`, `bigint`, `double`, `decimal`, `varchar`, `boolean`, `date`, `timestamp`), `t[]`, `t[n]`, `struct(name type, ...)` or `map(flatKey, type)` built from them. Reported for every bad column at load, before any read. Quote a nested type inside a YAML flow mapping (`{ tags: "varchar[]" }`). | Loading connections.yml |
| `PZ0369` | ProfileConfigInvalid | A `profile:` declaration is malformed: not `true`, `false`, `basic`, `full` or a mapping; an unknown key; a mode other than `basic` or `full`; `columns` or `exclude` that is not a list of names, or both given; or a `top_k`, `top_k_max_distinct`, `sample`, `timeout` or `max_rows` outside its range. Reported at load, before any read. | Loading connections.yml, a pipeline sidecar or project.yml |
| `PZ0370` | ProfileUnavailable | `pz profile` or `pz_profile` has no profile to show: the run, the node, the node's recorded profile (it did not opt in, or the run predates profiles) or the named column does not exist. Declare `profile:` on the node and run again, or recompute with `--recompute`. | `pz profile`, `pz_profile` |

## 04xx: SQL

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0401` | SqlDryCompile | A pipeline's rendered SQL fails a dry compile against DuckDB before any run starts. An unknown function gets a hint to list its DuckDB extension under `extensions:`. | `pz run`/`pz validate` pre-flight |
| `PZ0402` | ExtensionLoadFailed | An extension listed under project.yml's `extensions:` could not be installed or loaded: a wrong name, no network, or a file DuckDB refuses. Reported for every listed extension, naming the folder to copy the file into on a machine without internet access. | `pz run`/`pz validate` pre-flight |
| `PZ0403` | RedactedColumnNotInOutput | A pipeline sidecar's `columns:` list marks `redact: true` a column the pipeline's dry-compiled output does not have, so the mark protects nothing in `pz preview`: usually a typo or a column renamed in the SQL. Checked only for pipelines whose SQL dry-compiles. Fix the name in the sidecar's `columns:` list, or remove the entry. A warning, not an error. | `pz validate` |
| `PZ0404` | ColumnIntentUnknownColumn | A warning. A `columns:` entry of a pipeline sidecar or an entity documents (`description:`, `pii:`) a column the pipeline's dry-compiled output or the entity's declared contract does not have, so the note describes nothing and a `pii: true` on it protects nothing. The message names the nearest column and carries a rename fix. Skipped when no schema is known for the node. | `pz validate`, `pz compile` |

## 05xx: Runtime

Raised while a run executes, outside the checks family.

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0500` | UnexpectedEngineFailure | An unhandled exception reached the top of the engine. | Running a command |
| `PZ0501` | NodeFailed | A node failed during a run for a reason not covered by a more specific code. | Running a node |
| `PZ0502` | NoPriorRun | `pz retry` found no readable prior run to resume from. | `pz retry` |
| `PZ0503` | PriorRunIncomplete | `pz retry`'s prior run snapshot is still marked "running": the process crashed mid-run. | `pz retry` |
| `PZ0504` | PriorRunFatal | `pz retry`'s prior run ended in an orchestrator-level fatal state. | `pz retry` |
| `PZ0505` | UnsupportedCursorType | A source's incremental cursor column landed with a DuckDB type outside int/bigint/decimal/date/timestamp, or the stored watermark's cursor type does not fit the column's declared or landed type (`int` and `bigint` fit each other). The message names the `pz state clear` and `pz state set` commands that fix it. | Running a node (extraction) |
| `PZ0506` | BreakerOpen | A node's connection circuit breaker is open, so the connector was never invoked for this attempt. | Running a node |
| `PZ0507` | CdcTargetInvalid | `pz cdc drop` was not given exactly one `<connection>.<entity>` target argument. | `pz cdc drop` |
| `PZ0508` | CdcTargetNotFound | `pz cdc drop`'s target does not resolve to a declared `sync: {mode: cdc}` dataset. | `pz cdc drop` |

## 051x: Checks

Raised by `pz test`/`pz run` checks, and by `pz state`/`pz clean` state and retention
maintenance.

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0510` | CheckFailed | A data-quality check found violating rows. | `pz test`, `pz run` |
| `PZ0511` | CleanSelectorConflict | `pz clean` was given both `--keep-last` and `--older-than`. | `pz clean` |
| `PZ0512` | CleanSelectorInvalid | `pz clean`'s selector argument is unusable: an unparseable or non-positive `--older-than`, or a negative `--keep-last`. | `pz clean` |
| `PZ0513` | StateKeyNotFound | `pz state`'s key names no stored watermark. `pz state set` creates one when given `--cursor` and `--type`. | `pz state` |
| `PZ0514` | StateRollbackTargetInvalid | `pz state rollback --to-run` names a run that recorded no usable watermark for this key. | `pz state rollback` |
| `PZ0515` | StateValueInvalid | A requested state value cannot be used for this operation: unparseable for the stored cursor type, or a rollback that would move the watermark forward. | `pz state` |
| `PZ0516` | StateArgumentInvalid | A `pz state` subcommand's required argument is missing, `pz state set --type` is not a known cursor type, `--cursor` or `--type` differs from the stored entry, or `--yes` was not passed on a non-interactive terminal. | `pz state` |
| `PZ0517` | StateRunInFlight | A run holds the run-directory lock, so a `pz state` edit would be overwritten by its watermark advancement. | `pz state` |
| `PZ0518` | StateStoreUnavailable | The configured state backend could not be reached at all, or authentication failed — never got a response. Distinct from `PZ0529`, where the store responded but the operation itself failed. | Reading or writing state |
| `PZ0519` | StateSchemaVersionMismatch | The state store's schema version is newer than this build understands, or a forward migration failed partway. | Reading or writing state |
| `PZ0520` | StateConcurrencyConflict | A keyed-state write lost its optimistic-concurrency check because another run advanced the same dataset concurrently. | Writing state |
| `PZ0521` | MergeKeyNull | A `strategy: merge` write's staged input has NULL values in a declared merge key column. | Running a node (write) |
| `PZ0522` | MergeKeyDuplicates | A `strategy: merge` write's staged input holds duplicate merge-key groups, which collapse to one survivor. A warning, not a failure, and never raised when the write declares `duplicates: fail` or `latest`. | Running a node (write) |
| `PZ0523` | LossyIntegerInference | A contract-less csv/json read's auto-detected DOUBLE column holds only whole numbers beyond 2^53, where digits may already be lost. A warning. Integers beyond int64 written without a decimal point are detected as HUGEINT and lose nothing. | Running a node (extraction) |
| `PZ0524` | AmbiguousDateInference | A contract-less csv read's sniffed date format is day-first/month-first and every value was ambiguous. A warning. | Running a node (extraction) |
| `PZ0525` | NodeTimedOut | A node's attempt ran longer than `engine.node_timeout`; the engine cancelled it and the node stopped without an in-run retry. `pz retry` reruns it in a fresh run. | Running a node |
| `PZ0526` | NodeUnresponsive | A node cancelled for exceeding `engine.node_timeout` did not stop within the grace period, so the rest of the run is cancelled too. | Running a node |
| `PZ0527` | StateNotAdvanced | The run's sinks committed, but the watermark or sync state of one or more datasets could not be persisted afterwards. A notice, not a failure — the next run re-extracts those datasets from the previous value. | Finalizing a run |
| `PZ0528` | StateSchemaMigrationLockTimedOut | The SQL Server state backend's exclusive schema-migration lock could not be acquired within its timeout; another process appears to be migrating the same schema. | Reading or writing state |
| `PZ0529` | StateQueryFailed | A keyed-state or run-artifact operation reached the store, but the operation itself failed: a permanent SQL error, an exhausted transient-retry budget, or an unexpected HTTP status. | Reading or writing state |
| `PZ0530` | HttpStateTokenOverInsecureUrl | `backend: http`'s `state.url` is plain `http://` while a bearer token (`PZ_STATE_TOKEN`) is configured, so the token travels in cleartext. A warning, not a failure. | Loading project.yml |
| `PZ0531` | EngineAccessDenied | An unhandled exception during `pz run`/`pz retry`/`pz test`/`pz connector test` was the OS refusing a read or write under the project directory or `.pz`. | Running a command |
| `PZ0532` | EngineDiskFull | An unhandled exception during the same execution paths as `PZ0531` was the OS reporting the disk full. | Running a command |
| `PZ0533` | EngineFileLocked | An unhandled exception during the same execution paths as `PZ0531` was another process holding a file open without sharing it (Windows). | Running a command |
| `PZ0534` | RunsLimitInvalid | `pz runs --limit` was not a positive integer. | `pz runs` |
| `PZ0535` | CompletionShellInvalid | `pz completion` was given a shell name none of the generators recognize. | `pz completion` |
| `PZ0536` | SqlStateValueTooLong | A value bound for the SQL Server state backend exceeds the length its parameter is declared with — a state key past 512 characters, or a watermark cursor/value past 256. Checked client-side and refused before the value ever reaches a command, never silently truncated. | Writing state |
| `PZ0537` | PreviewUnavailable | `pz preview --run`/`--run-dir` found nothing to read: the run directory, its `staging.duckdb`, the preview index (a run written by an older pz) or the node's relation (the node did not run, failed, or was outside the run's selection) is missing, the run is still in progress, or the kept relation no longer evaluates. Preview it with `--fresh`, or pick a run that produced it. | `pz preview` |
| `PZ0538` | PreviewNodeNotPreviewable | `pz preview` was asked for a node with no rows of its own: a sink or a check, or, from a run, an ephemeral pipeline, which is inlined into its readers and never stored. Preview the pipeline that feeds the sink or check, or preview an ephemeral pipeline with `--fresh`. | `pz preview` |
| `PZ0539` | PreviewOptionsInvalid | `pz preview`'s options break a rule: not exactly one of `--run`, `--run-dir`, `--fresh`; `--limit` outside 1-500; `--slice` outside 1-100000 or without `--fresh`; `--vars` without `--fresh`; or a `--run` id that is not a plain run directory name. Fix the option the message names. | `pz preview` |
| `PZ0540` | SkippedReadOnIncremental | A rule of the dataset's own config (an http `on_status` rule with `action: skip`) skipped part or all of a read that would commit a watermark or sync token. The node fails and nothing it read is committed. Narrow the rule, or use `action: permanent` or `transient`. | Running a node (extraction) |
| `PZ0541` | MergeKeyDuplicatesRefused | A `strategy: merge` write with `duplicates: fail` found duplicate merge-key groups in its staged input. The node fails before anything is written; the message gives counts, never row values. Dedup in the pipeline, or use `duplicates: latest` with `order_by`. | Running a node (write) |
| `PZ0542` | MergeLatestAmbiguous | A `strategy: merge` write with `duplicates: latest` could not pick a row: an `order_by` column is not in the staged input, or rows that differ share the highest `order_by` values within one key. Add a column to `order_by` that breaks the tie. | Running a node (write) |
| `PZ0543` | StagingQueryUnavailable | `pz staging query` found nothing to query: the run directory or its `staging.duckdb` is missing (cleaned), or the run is still in progress. | `pz staging query` |
| `PZ0544` | StagingQueryOptionsInvalid | `pz staging query`'s options break a rule: not exactly one of `--run` and `--run-dir`, a `--run` id that is not a plain directory name, an empty `--sql`, or a `--limit` outside 1-500. | `pz staging query` |
| `PZ0545` | StagingQueryFailed | `pz staging query`'s SQL did not run: it is not a single SELECT, names a table or column the run did not stage, or tries a write, a file or network access, which the read-only session forbids. The message carries DuckDB's own first line. | `pz staging query` |
| `PZ0546` | SinkColumnTypeUnsupported | An output's staged input has columns its connector cannot receive over pz's Arrow path: VARIANT, UNION, ENUM, TINYINT, SMALLINT, unsigned integers, FLOAT, BLOB, TIME, INTERVAL, or nanosecond, millisecond or second timestamps — on their own or inside a STRUCT, LIST or MAP — or a STRUCT, LIST, MAP or ARRAY column at all when the sink does not declare `NestedTypes` (`http`, `postgres`, `sqlserver` and the file sinks do). It applies to sinks that receive rows over Arrow (Postgres, SQL Server, MySQL, Http, every out-of-process connector), not to native copies (files, DuckDB-family). The node fails before the connector opens a write; the message names each column with its DuckDB type and the hint gives the cast that fixes it (`rec::JSON::VARCHAR`, `qty::INTEGER`, `f::DOUBLE`). | Writing an output |
| `PZ0547` | VariantConversionFailed | A `variant:` column could not become `VARIANT` after the read landed: the read did not land it (the message lists what it did land), it landed as something other than `VARCHAR`/`JSON`, or some rows hold text that is not JSON. The message counts those rows and never quotes a value; the staged text is left as it was. | Loading a source |
| `PZ0548` | CdcDropWithoutPosition | `pz cdc drop` refused a Postgres replication slot that exists while this state store cannot show it is its own: the store holds no position for the dataset, a position read from another slot, or a position another reader has confirmed the slot past. The slot may be another environment's. `--force` drops it anyway. | `pz cdc drop` |
| `PZ0549` | StateSchemaNotCurrent | `pz test` refused a SQL Server state store whose schema is older than this pz, or not created yet. A test changes nothing outside its own run, so it never creates or migrates the schema; `pz run` once with this pz does. | `pz test` |
| `PZ0550` | SandboxRequestInvalid | A sandbox run was asked for something it cannot do: a `--slice` outside 1 to 100000, a retry (a sandbox is never retried), a comparison without data access, or a project whose engine settings the sandbox sink cannot honour. | `pz run --sandbox`, `pz_run` |
| `PZ0551` | SandboxEscape | A sandbox run reached a sink write that was not redirected to the sandbox database. The node fails before the connector is opened, so nothing real was written. A pz defect, not a project error: report it with the run id. | `pz run --sandbox`, `pz_run` |
| `PZ0552` | RetryRunSuperseded | `pz retry --run <id>` named a run that is not the newest, and a newer run already ran again some of the nodes it would run. Retry the newest run, or run the flow again with `pz run`. | `pz retry --run`, `pz_retry` |

## 06xx: MCP

The `pz mcp` authoring and verification surface, `pz explain`, `pz fmt` and `pz lineage`. Every other error an MCP tool returns is one of
the codes above, unchanged. See the [MCP contract](/reference/mcp-contract/) for the full tool
table.

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0601` | McpLiteralCredential | A connection mutation's proposed value looks like a literal credential typed into YAML instead of a `${VAR}` reference. | `pz mcp` Author tools |
| `PZ0602` | McpMutationTarget | An MCP mutation's target is inconsistent with the operation: the name already exists, or it doesn't. | `pz mcp` Author tools |
| `PZ0603` | McpInitDirNotEmpty | `pz_init_project`'s target directory exists and is not empty. | `pz mcp` Author tools |
| `PZ0604` | McpRunLockHeld | A gated execution tool was called while another run already holds the run-directory lock. | `pz mcp` Execute tools |
| `PZ0605` | McpClientConfigInvalid | `pz mcp init`'s client-setup surface is invalid: an unparseable client config file, or an invocation naming no client and no `--all`. | `pz mcp init` |
| `PZ0606` | McpPathEscapesProject | A localfiles path resolves outside the project directory. | `pz mcp` tools |
| `PZ0607` | McpDocsUnavailable | The documentation tools could not reach the documentation site, or `PZ_DOCS_URL` names a `file:` mirror that is missing or unreadable on disk. | `pz mcp` documentation tools |
| `PZ0608` | McpDocsRequestInvalid | A documentation request the catalog cannot answer: an unknown slug, or an empty search query. | `pz mcp` documentation tools |
| `PZ0609` | McpToolFailed | A tool handler failed with an exception no handler-level catch classified. | Any `pz mcp` tool |
| `PZ0610` | McpDocsResponseTooLarge | A documentation response (the `llms.txt`/`llms-full.txt` fetch, or an individual page, over http or a `file:` mirror) exceeded the 25 MB cap the docs tools refuse to consume. Never a silent truncation. | `pz mcp` documentation tools |
| `PZ0611` | McpClientConfigHasComments | `pz mcp init`'s target client config file legally carries comments or trailing commas (JSONC), which pz cannot round-trip while merging in the `pz` server entry — refused rather than silently stripping the comments. The message pastes in the exact entry to add by hand. | `pz mcp init` |
| `PZ0612` | McpStagingQueryRedacted | `pz_staging_query` was asked about a run in which a node has a `redact: true` column, or about a run with no preview index (written by an older pz), so redaction cannot be ruled out. A query can rename and join columns, so the mark cannot follow the values into the result; the error names the nodes. Use `pz_preview`, which masks the marked columns, or drop `redact: true` if the column is not sensitive. | `pz_staging_query` under `pz mcp --allow-data` |
| `PZ0613` | ExplainCodeUnknown | `pz explain` or `pz_explain` was given a string that is not a known error code, or `pz explain` was given neither a code nor `--all`. The message names the nearest code when one is a single edit away. | `pz explain`, `pz_explain` |
| `PZ0614` | FixNotApplicable | `pz_apply_fix` could not apply a fix: no diagnostic matches what the caller named (or several do), the fix index is out of range, an edit lies outside the project directory, or the files no longer hold what the diagnostic saw. Nothing is written. Run `pz_validate` again and apply the fix of the diagnostic it reports now. | `pz_apply_fix` |
| `PZ0615` | FmtUnsafe | `pz fmt` refused to write: the formatted project would not compile to the same manifest (a changed node id or option), formatting once did not reach a fixed point, or a path it was given is not a file or directory inside the project. Nothing is written. Run `pz fmt --check --explain` to see which edit is involved. | `pz fmt` |
| `PZ0616` | ServeListenRefused | `pz serve --http` was asked to listen on an address that is not loopback with no bearer token configured, so it refused to start (pz 0.27.0). Set `PZ_SERVE_TOKEN` or pass `--token-file`, or listen on `127.0.0.1`. | `pz serve` |
| `PZ0617` | ServeRequestRefused | A request to `pz serve --http` was refused before any tool ran: the bearer token is missing or wrong (HTTP 401), the `Origin` is not allowed, or the `Host` is not a loopback name on a loopback listener (HTTP 403). The body is an envelope with this code and names which check failed, never the token. Send `Authorization: Bearer <token>`, or list the origin with `--allow-origin`. | `pz serve` over HTTP |
| `PZ0618` | UsageInvalid | The command line itself is wrong: an option the verb does not have, a command pz does not know, a missing or extra argument, or an option value outside what it accepts. Every verb reports it the same way and exits `2`. Run `pz <verb> --help` for its arguments and options, or `pz --help` for the commands. | every verb |
| `PZ0619` | OverlayRefused | Unsaved editor buffers (`--overlay`) were refused: malformed JSON, a path outside the project or not a project file, over the size limits, or given to a verb that reads the saved project only (run, test, retry, preview, restore, `validate --fix`/`--connect`) (pz 0.30.0). | `--overlay`, every verb that refuses one |
| `PZ0630` | LineageNodeUnknown | `pz lineage` or `pz_lineage` was given a node that is not in the project. The hint names the nearest node when one is a single edit away. | `pz lineage`, `pz_lineage` |
| `PZ0631` | LineageColumnUnknown | `pz lineage` or `pz_lineage` named a column the node does not produce. The message lists the node's columns. A node whose output schema could not be bound has no column list to check against. | `pz lineage`, `pz_lineage` |
| `PZ0632` | LineageArgumentInvalid | `pz lineage` or `pz_lineage` was given arguments that cannot be combined or read: both `--upstream` and `--downstream`, an unknown `direction`, or a negative `depth`. | `pz lineage`, `pz_lineage` |

## 062x: Policy and approvals

Raised by `policy.yml` and the plan gate (pz 0.27.0), before any source is read unless the row says otherwise. See
[Policy and approvals](/concepts/policy-and-approvals/) and the [`policy.yml` reference](/reference/policy-yml/).

| Code | Name | Meaning | Where it surfaces |
|---|---|---|---|
| `PZ0620` | PolicyInvalid | `policy.yml` is malformed: not YAML, an unknown key at any level, `version` missing or not `1`, an environment or actor block that is not a mapping, a `run` other than `none`, `sandbox` or `real`, a glob list that is not a list of strings, an `approval` entry that names no known strategy, or a budget that is not a non-negative integer (sizes may end in `KiB`, `MiB` or `GiB`). Every problem is reported at once, and a policy file that cannot be read stops every command rather than allowing everything. | Any command that opens the project; `pz_policy` |
| `PZ0621` | PolicyRunScopeDenied | The policy for this environment and actor does not allow this kind of run: `run: none` forbids any run, retry, test, sandbox run or state change, and `run: sandbox` allows only `--sandbox` and `pz test`. Run with `--sandbox`, or ask whoever owns `policy.yml`. | `pz run`, `pz retry`, `pz test`, `pz state`, `pz cdc drop`, `pz_run`, `pz_retry` |
| `PZ0622` | PolicyConnectionDenied | A node reads or writes a connection that `connections.read` or `connections.write` does not permit for this environment and actor, or `--env` names an environment `policy.yml` does not list while `strict_env: true`. The message names the connection and the rule. | `pz run`, `pz retry`, `pz preview --fresh`, `pz_run`, `pz_preview`, `pz_policy` |
| `PZ0623` | PolicyApprovalRequired | The run would do something `policy.yml` lists under `approval` and no approved plan was given. The message names each strategy and the effects hash to approve. Review `pz plan --json`, then run again with `--approved-plan <effectsHash>`. A sandbox run never needs approval. | `pz run`, `pz retry`, `pz state rollback`/`clear`, `pz cdc drop`, `pz_run`, `pz_retry` |
| `PZ0624` | PolicyBudgetExceeded | A run wrote more than `budgets.max_rows_written` or `max_bytes_written`, summed over every sink. A transactional sink is aborted before the batch that crosses the cap; a sink that writes natively or spools is checked after its write, so its node fails but may already have written. Raised while the run executes. | `pz run`, `pz retry`, `pz_run`, `pz_retry` |
| `PZ0625` | PolicyApprovedPlanMismatch | The approved plan hash does not match the effects this run would have, so the run was refused before any source was read or target touched. The message lists the effects added, removed and changed by kind and node id; it never carries SQL or connection text. An approval covers effects, not data. Run `pz plan --json` again, review, and approve the new hash. | `pz run`, `pz retry`, `pz state`, `pz cdc drop`, `pz_run`, `pz_retry` |
| `PZ0626` | PolicyColumnHidden | A staging query touched a column `hide_columns` hides from this actor. A query can rename and join, so a hidden column cannot be tracked through one: the query is refused, not masked. Preview the node instead (hidden columns are masked there). | `pz staging query`, `pz_staging_query` |
| `PZ0627` | PolicyApprovalNotRecorded | An agent supplied an approved plan hash that matches, but no unexpired approval for it was recorded by a person with `pz approve`. An agent can compute a hash itself, so a bare hash proves nothing. Locally this stops an agent with no shell from approving its own plan; it is advisory against anyone who has one. | `pz run`, `pz retry`, `pz state`, `pz cdc drop`, `pz_run`, `pz_retry` |
| `PZ0628` | PolicyApproveRefused | `pz approve` (or `--list`, `--revoke`) was run as the agent actor, outside a project, or with a hash or duration that is not valid. Run it as a human in a shell the agent does not control. | `pz approve` |
| `PZ0629` | LocationInsideProjectState | A source or sink location (`root`, `path`, `base_dir`, `data_path`, or the entity name under a root) of `localfiles`, `sqlite`, `duckdb`, `ducklake` or `iceberg` resolves to the project's `.pz` directory or inside it, where run state, sandboxes and recorded approvals live. Refused for every actor at compile; `..` is folded first. Use another directory, such as `.pzdata/`. | `pz validate`, `pz compile`, `pz run` |

## Retired codes

These numbers are never reallocated. Each was superseded by a broader rule that makes the old
condition unreachable.

| Code | Old name | Superseded by |
|---|---|---|
| `PZ0203` | SinkInputMissing | The YAML `input:` binding was removed; `INSERT INTO {{ sink(...) }}` is the sole load path. |
| `PZ0207` | SinkOutputUnbound | An output now exists only because a `sink()` call declared it, so it cannot be declared unbound. |
| `PZ0226` | InconsistentIncrementalConsumers | `PZ0349` now refuses a dataset read by more than one pipeline outright. |
| `PZ0228` | WriteModeUnknown | Write strategy is a `sink()` keyword now, refused at the call site by `PZ0334`. |
| `PZ0343` | (unnamed) | `PZ0206` already refuses two pipelines claiming one output, whatever write options each passes. |

## Related

- [connections.yml reference](/reference/connections-yml/): the connections.yml keys behind the 01xx and 033x codes above.
- [Pipeline config](/reference/pipeline-config/): the sidecar checks behind the 051x `CheckFailed` codes.
- [Template functions](/reference/template-functions/): the call-site errors in the 02xx and 033x families.
- [Validation and errors](/concepts/validation-and-errors/): when each validation tier runs and how to read a reported error.
- [MCP contract](/reference/mcp-contract/): the 06xx family's tool table.
