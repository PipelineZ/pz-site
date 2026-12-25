---
title: "MCP contract"
description: "The result envelope, full tool table, and PZ06xx error codes for the pz mcp server, the stability contract AI agent clients can rely on."
sidebar:
  order: 9
---

`pz mcp` serves the current project to AI agents over the Model Context Protocol
(stdio only). This page is the stability contract for that surface: the result
envelope every tool returns, the full tool table, and the PZ06xx error codes the
MCP surface adds.

See [Use pz with an AI agent](/how-to/use-with-an-ai-agent/) for how to configure a
client.

## The envelope

Every tool returns one JSON object, serialized with the repo's byte-stable
`Utf8JsonWriter` discipline (fixed field order, no indentation — the example below
is pretty-printed for reading; the wire form is compact):

```json
{
  "ok": false,
  "applied": true,
  "errors": [
    {
      "code": "PZ0341",
      "message": "read option 'columns' is declared both in connections.yml and as a source() argument",
      "file": "pipelines/stg_orders.sql",
      "line": 12,
      "next_step": "declare the option on exactly one surface; remove one of the two declarations"
    }
  ]
}
```

That is a mutation whose edit was written (`applied: true`) but which left the
wider project broken, so self-verify reported errors. A success carries `result`
instead of `errors`:

```json
{"ok":true,"applied":true,"result":{"file":"connections.yml"}}
```

`errors` and `result` appear together in two places. `pz_project_overview` reports a
compile failure over an otherwise-loadable project as `ok: true` with both (see its row
below). The three **connection** mutation tools carry their `result` on the failure path
too (`ok: false`, `applied: true`), because a dropped entity is usually the very reason
self-verify now fails — a pipeline still `source()`s it — and reporting the drop only on
the success path would withhold the explanation exactly when it is needed. The entity and
pipeline mutation tools do not: on self-verify failure they emit `errors` alone.

| Field | Type | Description |
|---|---|---|
| `ok` | bool | Whether the tool call itself succeeded. For a gated execution tool this reflects whether the run *started cleanly* — a run that starts and later ends `completed_with_failures` or `fatal` is still `ok: true`, with that outcome inside `result.status`/`result.exit_code`, exactly like `pz run`'s own exit code is orthogonal to whether the invocation was well-formed. |
| `applied` | bool, optional | Present only on Author-group results — the eight mutation tools, `pz_apply_fix` and `pz_init_project`. `true` once the file edit has been written — including when the edit itself was fine but broke the wider project (self-verify errors ride `errors[]` while `applied` stays `true`). `false` means nothing was written. Omitted on introspect/verify/execute results, which have nothing to "apply". |
| `errors` | array, optional | Omitted when empty. Each entry is the JSON projection of the existing `PzError` aggregate — the same shape console and JSON renderers already use, now with all of `code`/`message`/`next_step` always present and `file`/`line` present only when known. |
| `errors[].code` | string | A `PZ####` code. |
| `errors[].message` | string | Human-readable cause. |
| `errors[].file` | string, optional | Omitted (never `null`) when the error has no associated file. |
| `errors[].line` | number, optional | Omitted (never `null`) when the error has no associated line. |
| `errors[].location`, `errors[].nodeId`, `errors[].related`, `errors[].params`, `errors[].fingerprint`, `errors[].fixes` | optional | The structured members of a diagnostic, each written only when set: a file and range, the node, other locations, the values the message was built from, a stable fingerprint, and fixes (a title and range edits). See [Fixes and structured locations](/concepts/validation-and-errors/#fixes-and-structured-locations). An error without them has the bytes it always had. |
| `errors[].next_step` | string \| null | The error's hint text. Present as a key even when the underlying error carries no hint (some `PZ0201` forms) — in that case the value is JSON `null`, not an omitted key. |
| `result` | object, optional | Per-tool payload; shapes are listed in the tool table below. Present on success, and on the two failure paths described above: `pz_project_overview` carries a best-effort `result` alongside `errors` on a compile failure over an otherwise-loadable project (see that tool's row), and the connection mutation tools carry theirs so a `dropped_entities[]` explanation survives a failed self-verify. |

**Stability promise: fields are append-only; renaming or removing a field, a tool
name, or an error code, is a breaking change.** New fields may be added to any
result without notice; consumers must ignore fields they don't recognize. (Same
promise `docs/events.md` makes for the run-event stream — this is the equivalent
contract for the MCP surface.)

Input-shape violations (a missing argument, the wrong JSON type, an unknown
argument name) are MCP-level invalid-params (-32602) errors, not part of this
envelope — PZ codes are for project-level outcomes, mirroring how the CLI itself
splits argument parsing from validation. The server pre-validates every call
against the tool's own published input schema, so the error message names the
offending argument and the expected
type — `invalid params for 'pz_validate': argument 'connect' expects boolean,
got string` — instead of the protocol SDK's generic "An error occurred invoking
'`<tool>`'." text an agent cannot self-correct from.

The same guarantee holds one layer further in. A tool handler that throws an exception no
handler-level catch classified comes back as a normal `PZ0609` envelope carrying the
exception's type and message, rather than that SDK text with the exception discarded. It
is a backstop, never a diagnosis: a `PZ0609` in the wild means a `pz` handler is missing a
typed catch, and the message names which. Callers should treat it as a bug report to file,
not an argument to fix.

### Structured content and output schemas

From pz 0.27.0 every `tools/call` result carries the envelope twice: as the text block it always had, and as
`structuredContent`, the same JSON parsed. The two are the same bytes, so a client that ignores `structuredContent`
sees exactly what it saw before, and one that reads typed results needs no second parse. A call the SDK itself
fails (an invalid-params error, for example) has no envelope and so no `structuredContent`.

`tools/list` advertises an `outputSchema` for every tool. It is the published `envelope` JSON Schema
(`https://pipelinez.dev/schemas/envelope/v1.json`) with the tool's `result` narrowed where the result has stable keys:

| Tool | Narrowed `result` |
|---|---|
| `pz_lineage` | The whole published `lineage` schema. |
| `pz_compile` | `nodes[]` of `{id, name, kind}`, with `notices[]` and `warnings[]`. |
| `pz_plan` | `nodes[]` of `{node, strategy, reason}`, `memory_budget_bytes`, and `effects_hash` and `effects[]` when present. |
| `pz_validate` | `pipelines`, `connections_checked` and `undeclared_datasets[]`, all required. |

Every other tool's `result` stays a plain object in its schema. Narrowing a tool later only adds constraints a
client can rely on; it never removes a key this contract already promises.

## Tool table

Every tool is prefixed `pz_`. "Gated" tools exist in the listing **only** when the
server was started with the flag that gates them — `pz mcp --allow-run` for the execute
tools, `pz mcp --allow-data` for the data tools — absent, not present-but-refusing, so an
agent connected without the flag never plans around a tool it cannot call. The two flags are
independent. Without either the server lists 24 tools. `--allow-run` adds `pz_run`, `pz_retry` and
`pz_run_results` (27). `--allow-data` adds `pz_run`, which then runs only in sandbox mode, plus
`pz_preview`, `pz_staging_query` and `pz_profile` (28). With both the server lists 30 (pz 0.27.0 added `pz_policy`; 0.26.0 listed 29, 0.25.0 listed 26, earlier versions fewer).

**Input names are snake_case**, exactly as spelled in the tables below and in each
tool's published JSON input schema (`flow_names`, `full_refresh`, `checks_yaml`,
`run_id`, ...) — the same style the envelope's own `next_step`/`run_id` fields use.
An input marked `?` (or given a default) is optional: it is absent from the schema's
`required` list and may be omitted entirely. Everything else is required. Input names
and their required-ness are part of the stability promise above.

### Introspect (read-only, always registered)

| Tool | Inputs | Result fields |
|---|---|---|
| `pz_project_overview` | — | `name`, `flows[]` (flow labels), `connections[]` (`name`, `connector`, `entities[]` of `{name, has_read, has_write}` — never a connection's config values), `pipelines[]` (`name`, `refs[]`, `sources[]` of `"<connection>.<entity>"`, `sinks[]` of `"<connection>.<entity>"`), `dag.nodes[]` (`id`, `name`, `kind`, `dependsOn[]`). On a compile failure over an otherwise-loadable project: `ok: true` with both a top-level `errors[]` and a best-effort `result` (flows/dag empty, connections/pipelines still list names). Only a load failure (e.g. malformed `project.yml`) falls back to a plain `ok: false` envelope. |
| `pz_connector_reference` | — | `connectors[]` of `{name, source, sink, capabilities, error?, dataset_schema?, connection_schema?, output_schema?}`. `capabilities` is the `ConnectorCapabilities` flags enum's own `.ToString()` (e.g. `"ColumnPruning, PredicatePushdown, NativeScan, NativeCopy"`) — verbatim, not a machine vocabulary. `dataset_schema` (read options), `connection_schema` and `output_schema` (write options) are the connector's own published JSON Schemas, re-emitted verbatim; one the connector does not publish is left out. An external connector publishes them from its own process, so the tool starts it once, without any value from `connections.yml`, and stops it. One that cannot start has `error` (`{code, message}`) and no schemas, and the other connectors are still returned. Up to pz 0.31.0 the tool failed with `PZ0609` in a project that uses an external connector. |
| `pz_policy` (pz 0.27.0) | — | `present` (bool: false when the project has no `policy.yml`), `environment`, `actor` (always `"agent"`), and, when rules apply to the agent: `run` (`none`, `sandbox` or `real`), `connections` (`read` and `write`, each a list of globs or `null` for no restriction), `approval[]` (strategies that need an approved plan), `hide_columns[]`, `budgets` (`preview_rows`, `max_rows_written`, `max_bytes_written`, each a number or `null`), and a `note`. The rules `policy.yml` gives the agent in the server's environment (`PZ_ENV`, else `default`), read-only. Call it before planning: it exposes nothing a flag withheld, and policy only narrows what the server's flags allow. A malformed `policy.yml` is `PZ0620`, and `strict_env` with an unlisted environment `PZ0622`. See [Policy and approvals](/concepts/policy-and-approvals/). |
| `pz_entity_schema` | `connection` (string), `entity` (string), `read?` (object) | `columns[]` of `{name, type}`, `source`: `"fetched"` when the columns came from a live connectivity probe (a contract-less entity), or `"declared_contract"` when they came from the entity's own YAML `columns:` contract (`ConnectivityValidator` never populates a live fetch for an entity that already declares one). Type vocabularies differ between the two: `"fetched"` types are Arrow-derived (`ContractTypes.Describe` strings, e.g. `Decimal128(10,2)`); `"declared_contract"` types are the literal YAML contract strings (e.g. `bigint`, `double`). `entity` need not already be declared: an undeclared entity of a declared connection is probed too, using `read` for whatever schema discovery needs beyond the bare name (e.g. `format: parquet` on localfiles, which otherwise defaults an undeclared entity to csv). `read` passed for an entity that *is* already declared is ignored — its own declared read applies instead — and the result carries a `note` saying so. `source: "declared_contract"` additionally carries `differs_from_contract` (bool) and, when true, `extra_columns[]` (string names): a clean probe already proves every declared column matches the live schema, so the one way a contract-bearing entity's live shape can still differ is a connector whose fetch discovers MORE columns than the contract declares (contracts prune on read, never widen). Unknown connection/entity, or a csv/json entity with neither a live fetch nor a declared contract (see [Detect schema drift at run time](/how-to/schema-drift/)), comes back as `PZ0330`. Opens a real connection; still read-only — never writes `.pz/target/schemas.json`. |
| `pz_state` | — | `watermarks`/`sync_state`/`schema_baselines`, each `{corrupt: bool, entries[]}` (a corrupt state file reports `corrupt: true` with empty `entries` rather than failing the tool). `watermarks.entries[]`: `{key, cursor, type, value, run_id}`. `sync_state.entries[]`: `{key, token, run_id}`. `schema_baselines.entries[]`: `{key, hints_hash, run_id, columns[]}` of `{name, type}`. `latest_run`: `{run_id, status, node_counts}` or JSON `null` when no run exists yet. `node_counts` is `{"<status>": <count>, ...}`, grouped from the latest run's nodes. **Deliberately has no `started_at`** on `latest_run` — the underlying run-artifact read model (`PriorRun`) carries no such field; omitted rather than fabricated. |
| `pz_runs` | `limit?` (int, default 20) | `runs[]`, newest first, of `{run_id, command, status, started_at, finished_at, duration_ms, succeeded, failed, skipped, reused, carried_forward}`. The facts `pz runs --json` prints: metadata only, no rows and no error messages. `command` is `run` or `test`; `command`, `started_at`, `finished_at` and `duration_ms` are JSON `null` for a run whose store did not record them. |
| `pz_lineage` (pz 0.26.0) | `node` (string), `column?` (string), `direction?` (`upstream`, `downstream` or `both`), `depth?` (int) | `node`, `name`, `column?`, `direction`, `edges[]` of `{fromNode, fromColumn, toNode, toColumn?, role, class?, via?, opaqueReason?, depth}`, `nodes[]` of `{id, name, kind}`, `notices[]`. Column-level lineage, the same as [`pz lineage --json`](/reference/cli/#pz-lineage): `node` is a pipeline name, or `connection.entity` for a source or sink; with a `column` the default direction is `both`, without one `upstream`. `role` is `output`, or `filter`/`join` for columns that only shape which rows come out; `class` is `direct`, `derived`, `aggregated` or `opaque`, and an opaque edge is a flagged superset carrying an `opaqueReason`, never a guess. Metadata only: no rows, so it needs no data flag. Needs the project to compile; a source with no `columns:` contract and no prior run has unbound columns. An unknown node is `PZ0630`, an unknown column `PZ0631`, a bad `direction` or `depth` `PZ0632`. |
| `pz_explain` | `code?` (string) | With a `code` (`PZ0214`, `pz0214` or `0214`): `{code, name, area, description, fix, retryable, docsUrl}`, where `description` says what raises the code, `fix` how to fix it, `retryable` whether running again unchanged can help (`yes`, `no` or `depends`) and `docsUrl` its page on this site (the last three since pz 0.29.0). With no `code`: `{codes[]}`, the whole catalog, each entry the same fields. Offline and takes no project, like the documentation tools. A string that is not a known code is `PZ0613`, with the nearest code in the `next_step`. The same lookup as [`pz explain`](/reference/cli/#pz-explain). |

### Documentation (read-only, always registered, network-backed)

The only tools that reach the network, and the only ones that take no project —
documentation is worth consulting before a project exists. They read the published
site (`https://pipelinez.dev` by default; set `PZ_DOCS_URL` to a mirror) via its
`/llms.txt` index and `/llms-full.txt` corpus. Unreachable is `PZ0607`, a real
error naming the URL, never an empty result.

| Tool | Inputs | Result fields |
|---|---|---|
| `pz_docs_list` | — | `docs[]` of `{slug, title, description?, group?, url}`. `slug` is the stable identifier `pz_docs_get` takes (e.g. `concepts/data-plane`); `description` and `group` are omitted when the page has none. Index order is the site's own grouping. |
| `pz_docs_search` | `query` (string), `limit` (int, default 10, clamped to 1..50) | `query` echoed, plus `hits[]` of `{slug, title, url, score, excerpts[]}`, best first. Lexical, not semantic — an exact token like `PZ0214` or `force_universal` is the case it is built for. Fields are weighted title > description > headings > code > prose; `score` is that weighted count and is comparable only within one response. Ties break by `slug`, so a repeated query returns a stable order. `excerpts[]` holds at most three matching lines, each truncated at 200 characters. An empty `query` is `PZ0608`. |
| `pz_docs_get` | `slug` (string) | `doc`: `{slug, title, description?, group?, url, markdown}` — the page's full markdown. Leading/trailing slashes on `slug` are tolerated. An unknown slug is `PZ0608`. |

### Verify (read-only, always registered)

| Tool | Inputs | Result fields |
|---|---|---|
| `pz_compile` | — | `nodes[]` of `{id, name, kind, dependsOn[]}`, `notices[]` (strings), `warnings[]` of `{code, message, file?, line?, hint?}`. Never writes `.pz/target/manifest.json`. |
| `pz_validate` | `connect?` (bool, default false) | `pipelines` (count), `connections_checked` (count), `undeclared_datasets[]` (`"<connection>.<entity>"` strings — contract-less entities `SqlDryCompiler` skipped). Tiers run cheapest-first (3 → 4 → 5) and stop at the first non-empty error list, exactly like `pz validate`; `connect: true` adds tier 5 (live connectivity + schema drift) but — unlike `pz validate --connect` — never writes `.pz/target/schemas.json`. |
| `pz_plan` | `full_refresh?` (bool, default false; pz 0.27.0) | `nodes[]` of `{node, strategy, reason, pushdown?}`, `memory_budget_bytes`. `strategy` is one of `native_scan`, `native_copy`, `arrow_stream`, `duck_sql` — the same names `plan.json` and `pz plan`'s console table use. `pushdown` (when present): `{columns_pushed?, predicate_pushed}`. `reason` is the planner's own template-only text — never SQL or connection config. Never writes `.pz/target/plan.json`. From pz 0.27.0 the result also carries `effects[]` of `{kind, node_id, target, strategy?, merge_keys?, duplicates?}` (sink writes, and the watermark and sync state an incremental or cdc source would advance), `effects_hash` (`sha256:` and 64 hex digits, the value `approved_plan` takes), and, only for a project with a `policy.yml`, `policy[]` of `{verdict, code, subject, rule, next_step}` where `verdict` is `deny` or `needs_approval`. `full_refresh` plans the effects of a full refresh. |

All three verify tools are **policy-documented read-only**: they never write a
`.pz/target` artifact, unlike their CLI counterparts. A caller that wants an
artifact written (e.g. to warm the schema-drift cache) runs the actual `pz` CLI
verb.

### Author (mutating, always registered)

Every mutation tool shares one contract: (1) validate the proposed
input before writing anything — invalid input leaves the project untouched,
`applied: false`; (2) apply the edit as a surgical, comment-preserving text splice
— untouched regions of the file stay byte-identical; (3) self-verify
(compile + offline validate) and report the result. Once step 2 has run, `applied`
is always `true` from there on — a mutation that broke the wider project (e.g.
removing a connection a pipeline still reads from) **stays applied** and reports
the resulting errors, matching how a hand edit behaves.

Inputs written as `(object)` below — `connection`, `read`, `write` — are **option maps**:
YAML keys and values for that block, nested exactly as they appear in `connections.yml`.
They publish as `{"type": "object"}` with a description in the tool's input schema, not as
an untyped "anything" schema, so a client that generates arguments from the schema knows to
send an object. Key names are the connector's own YAML key names at every nesting level
(`pz_connector_reference` returns each connector's published schema), which is what makes
moving an option between `connections.yml` and a `source()`/`sink()` kwarg cut-and-paste.

| Tool | Inputs | Result fields (success) |
|---|---|---|
| `pz_init_project` | `template?` (string, default `"minimal"`) | `created: true`, `dir`, `template` (the id that was scaffolded), `files[]` — every file the scaffold wrote, project-relative, forward-slashed and ordinal-sorted, read back off disk rather than predicted from the template. Scaffolds into the server's own project directory; the tool takes no target-directory argument. `template` is a built-in template id, the same catalog `pz init --template` uses: `"minimal"` (the default, matching a bare `pz init` — `project.yml` + `connections.yml` + README + `.gitignore`, ready to author against, nothing to run yet), `"sample"` (runnable four-pipeline demo over local CSVs, runs offline), `"incremental"` (watermark-bounded reads over local CSVs, runs offline, and running it twice lands nothing the second time), `"http"` (GitHub REST API to a parquet delta log; needs internet, no credentials), `"sqlserver"` (incremental merge with data-quality checks; needs a live SQL Server — do not pick it unless the user has one reachable). Pick `"minimal"` unless the user actually asked to see a worked example: every other template's pipelines compile and would run under `pz_run(all: true)`. `PZ0603` when the directory exists and is not empty. |
| `pz_add_connection` | `name`, `connector`, `connection` (object) | `file`, `dropped_comment?`. `PZ0601` (refused, `applied: false`) when `connection` carries what looks like a literal credential — see [Secrets](/how-to/use-with-an-ai-agent/#secrets). `PZ0602` when `name` already exists (hint points at `pz_update_connection`). |
| `pz_update_connection` | `name`, `connector`, `connection` (object) | `file`, `dropped_comment?`, plus `dropped_entities[]` and `warnings[]` when the replaced block declared entities. Replaces the connection block **wholesale** — anything else that lived under the old block (an `entities:` block, `retry:`, ...) is not carried forward, so pass every option the connection should keep, not just the changed one. `dropped_entities[]` names each entity that went with the old block, ordinal-sorted; `warnings[]` says so in prose and points at `pz_add_entity` to re-add them. Both are omitted when nothing was dropped, and both ride the failure envelope too (see [The envelope](#the-envelope)). `PZ0602` when `name` does not exist (hint points at `pz_add_connection`). |
| `pz_remove_connection` | `name` | `file`. `PZ0602` when `name` does not exist. Removing a connection a pipeline still reads from stays `applied: true` and reports the resulting compile/validate errors. |
| `pz_add_entity` | `connection`, `entity`, `read?` (object), `write?` (object) | `file`, `connection`, `entity`, `dropped_comment?`. `PZ0602` (`McpMutationTarget`) when `connection` doesn't exist yet, or `entity` already exists under it (hint points at `pz_set_entity_options`). |
| `pz_set_entity_options` | `connection`, `entity`, `read?` (object), `write?` (object) | Same shape as `pz_add_entity`. Replaces the entity's `read:`/`write:` block wholesale. `PZ0602` when `entity` does not exist under `connection` (hint points at `pz_add_entity`). |
| `pz_remove_entity` | `connection`, `entity` | `file`, `connection`, `entity`. `PZ0602` when `entity` doesn't exist under `connection`. Removing an entity a pipeline still reads/writes stays `applied: true` and reports the resulting errors. |
| `pz_write_pipeline` | `name`, `sql`, `checks_yaml?` | `sql_file`, `checks_file?`. Creates or replaces `pipelines/<name>.sql` (normalized to LF + trailing newline) and, when `checks_yaml` is given, `pipelines/configs/<name>.yml` verbatim. `name` must be a safe file stem (no path separators, no `..`) or `PZ0602`. |
| `pz_apply_fix` (pz 0.26.0) | `fingerprint?` (string), `code?` (string), `file?` (string), `line?` (int), `fix_index?` (int, default 0) | `fix` (the fix's title), `code`, `files[]` (the files changed). Applies one fix of a diagnostic `pz_validate` or `pz_compile` reports now. Name the diagnostic by `fingerprint`, or by `code` with the `file` and `line` it was reported at; `fix_index` picks among its `fixes[]`. The edits are range edits applied to every file or none, so comments and layout stay. The project is loaded and compiled again for each call, and the result self-verifies like the other mutations. `PZ0614` and nothing written (`applied: false`) when no diagnostic with a fix matches, several do, `fix_index` is out of range, or the files no longer hold what the diagnostic saw. See [Apply a fix from a diagnostic](/how-to/apply-a-fix-from-a-diagnostic/). |
| `pz_remove_pipeline` | `name` | `sql_file`, `checks_file_removed` (bool). `PZ0602` when no `.sql` file exists for `name`. Removing a pipeline another pipeline still `ref()`s stays `applied: true` and reports the resulting compile errors. |

Every add/update/set/write result above also carries `errors[]` with `applied:
true` when self-verify (step 3) found something — a well-formed edit that still
leaves the project broken is not itself a tool failure.

### Execute (registered under --allow-run or --allow-data)

`pz_run` is listed under `--allow-run`, or under `--allow-data` alone, where only `sandbox: true` runs: a real run needs `--allow-run`. `pz_retry` and `pz_run_results` need `--allow-run`.

| Tool | Inputs | Result fields (success) |
|---|---|---|
| `pz_run` | `flow_names?[]` (strings), `all?` (bool, default false), `full_refresh?` (bool, default false), `select?` (string), `vars?` (object), `sandbox?` (bool, default false), `slice?` (int, 1 to 100000, default 100), `compare?` (bool, default false), `approved_plan?` (string; pz 0.27.0) | `run_id`, `status`, `nodes[]` of `{id, name, status, kind, rows, error?}`, `exit_code`, `notices[]`, `warnings[]` (same shapes as `pz_compile`'s). `run_id` is always the run this call just started — never another run standing in for it, including under a non-local state backend, which is found by id the same way a local one is (`IRunArtifactStore.ReadAllNewestFirst` is lazy on every backend). `nodes[].error` is `{code, message, class, fingerprint}` from `run_results.json`, present only on a failed node — an MCP caller learns WHY a node failed without shell access to the artifact file. `class` and `fingerprint` (pz 0.25.0) identify the kind of failure without reading `message`: `class` is `<kind>` or `<kind>:<detail>` from a closed vocabulary (`config`, `connector:<code>`, `connector_host`, `duckdb:<type>`, `io`, `network`, `timeout`, `cancelled`, `check`, `breaker_open`, `engine`), and `fingerprint` is `fp1:` plus 16 hex characters that stay the same for the same failure in any node or project; both are defined under [`node_completed`](/reference/events/). `select` is a node selector in the `pz run --select` grammar, used instead of `flow_names`; `vars` is a JSON object of var overrides, the counterpart of `--vars`. `warnings[]` carries run-TIME warnings too: schema drift under `on_source_drift: warn` (`PZ0331`), duplicate merge keys collapsing in a staged batch (`PZ0522`), an auto-detected DOUBLE column holding only whole numbers beyond 2^53 — a >int64 integer column whose digits may have been silently lost (`PZ0523`), and a csv date column parsed with an assumed day/month order because every value was ambiguous (`PZ0524`) — the same facts the CLI prints as `warning:` lines. `notices[]` likewise carries compile notices **and** notices the run itself raised — a corrupt watermark file (which silently re-extracts the whole source), a watermark or sync-state write that failed, a retention sweep that could not reclaim disk, the resolved state backend — which the CLI prints as `note:` lines. `pz mcp` has no console, so a silently-degraded run would otherwise envelope identically to a clean one: **check `notices[]` and `warnings[]` even when `status` is `success` and `exit_code` is `0`.** Neither `flow_names` nor `all` (in a 2+-flow project) is `PZ0215` — name a flow or pass `all: true`, exactly like the CLI. With `sandbox: true` the run changes nothing real: sources are read for real but capped at `slice` rows each, sinks write to a DuckDB file under `.pz/sandbox/` instead of their target, cdc is read as a snapshot, state is untouched, and the result adds `change_report` (`summary` first, as of pz 0.28.0: a headline and one line per output; then effects, schemas, checks and plan; counts are of the slice; the shape of `change_report.json`). The report is information: only node or check failures make `exit_code` non-zero. Sample rows in the report, and `compare: true` (each real sink's row count, read through its own connector), need `--allow-data`; a sandbox run needs either flag, a real run `--allow-run`. A bad `slice` is `PZ0550`. See [Try a change safely with a sandbox run](/how-to/try-a-change-in-a-sandbox/). A broken pipeline is refused by the same `SqlDryCompiler` pre-flight `pz run` itself runs, before any run directory or staging DB is created. `approved_plan` is the `effects_hash` a person approved: the run is refused (`PZ0625`) before any source is read unless its effects hash to exactly that, and a `policy.yml` `approval` rule (`PZ0623`) is satisfied only by it. The server is always the agent actor, so the hash also needs a record a person made with `pz approve` (`PZ0627`); no tool approves. |
| `pz_retry` | `full_refresh?` (bool, default false), `approved_plan?` (string; pz 0.27.0, as for `pz_run`), `run_id?` (string; pz 0.29.0, the run to retry, as `pz retry --run`; refused with `PZ0552` when a newer run already re-ran its nodes) | Same shape as `pz_run`, plus `note` when there was nothing to retry (the prior run already succeeded, or the project changed) — that case is `ok: true`, `exit_code: 0`, with no new run. |
| `pz_run_results` | `run_id?` (string) | `run_id`, `status`, `nodes[]` (same shape as above, including `error.class` and `error.fingerprint`; no `exit_code` — there is no fresh exit code for a historical read), `note?`. Defaults to the latest run. An explicit `run_id` is looked up by id on any state backend, local or remote; one no run carries is `PZ0502` (`NoPriorRun`) — never a different run silently standing in for it. |

### Data (registered only under `pz mcp --allow-data`)

These tools put rows or values of the project's data into the agent's context, and so into its model
provider. A run does not, which is why the capability is its own flag rather than part of
`--allow-run`: an operator can let an agent author or run a project without letting it read the
data. Both read from a finished run's staging or, for `pz_preview`, compute a sample fresh; neither
writes a sink or advances state. Both go through the same path guard as the other tools (`PZ0606`),
including paths a `source()`/`sink()` keyword argument or a `vars` override feeds in.

| Tool | Inputs | Result fields (success) |
|---|---|---|
| `pz_preview` | `node` (string), `run_id?` (string), `fresh?` (bool, default false), `limit?` (int, 1 to 500, default 50), `slice?` (int, 1 to 100000, default 1000), `vars?` (object) | `node`, `mode` (`run` or `fresh`), `run_id` (`null` when fresh), `columns[]` of `{name, type, redacted}`, `rows[]`, `total_rows` (`null` when fresh), `limit`, `sliced`. The same as [`pz preview`](/reference/cli/#pz-preview) with the same defaults, bounds and cell formatting; a column marked `redact: true` comes back as `"•••"` in every row. By default reads the latest run (or `run_id`); `fresh: true` computes the node now from `slice` rows of each source. `slice` and `vars` apply only to a fresh sample. |
| `pz_profile` (pz 0.26.0) | `node` (string), `run_id?` (string), `column?` (string), `history?` (int, 0 to 50) | The same as [`pz profile`](/reference/cli/#pz-profile): the node's recorded profile (`mode`, `status`, `rowCount`, `columns[]` of the per-column statistics), `history[]` and the row-count change against the run before. `run_id` defaults to the latest run. Only a node that opted in with `profile:` has one; none is `PZ0370`. Min, max, median and frequent values are cell values, so a column marked `redact: true` has them withheld, and a run with any withheld column is answered with counts only. Since pz 0.30.0 an agent reads no cell value while the project marks any column (`redact` or `pii`, on any node), the run marked any, or the policy hides any: the answer is counts only, since a renamed copy of a marked column carries no mark. |
| `pz_staging_query` | `sql` (string), `run_id?` (string), `limit?` (int, 1 to 500, default 50) | `run_id`, `columns[]` of `{name, type}`, `rows[]`, `limit`, `truncated` (whether more rows existed). The same as [`pz staging query`](/reference/cli/#pz-staging-query): one read-only `SELECT` over the run's tables, named `staging.<name>`; anything else is refused. Refused with `PZ0612` when any node of the run has a `redact: true` column (see below). |

`pz_staging_query` is stricter than its CLI twin because a query can rename, join and compute
columns, so a node's `redact: true` mark cannot follow the values into the result. Under
`--allow-data` the tool therefore refuses the whole run and names the nodes in the error, and
`pz_preview` is the way to read those nodes, since it masks the marked columns. A run written by a
pz that kept no preview index is refused the same way, because redaction cannot be ruled out.
`pz staging query` on the CLI does not refuse.

A column marked `pii: true` (pz 0.26.0) is masked by `pz_preview` and refuses the run for `pz_staging_query` the same way: both treat the caller as an AI actor, and `pz preview` and `pz staging query` on the CLI are unchanged. The limit is stated plainly: run-time masking covers the columns marked `pii`, not columns derived from them; the analysed manifest marks those `inheritedPii`, and nothing masks them at run time.

`nodes[].rows` comes straight off the run-artifact read model, which carries no
duration field either — no `duration_ms` is emitted anywhere in this tool group.

All three execute tools acquire the same `RunDirLock` the CLI does; a run already
in progress (CLI or another MCP call) is refused with `PZ0604`, never blocked on
— an agent-driven caller has no interactive operator to arbitrate a lock conflict.

## Resources

The server publishes no MCP resources. Documentation is served through the
`pz_docs_*` tools above, which read the published documentation from the site
rather than an embedded copy — fetching live means the answer reflects the
current site rather than whatever was true when a given build of `pz` was cut.

The documentation was never load-bearing and still isn't: every rule it states is
also surfaced through tool `next_step` texts and `pz_project_overview`, so a
client that cannot reach the site loses nothing correctness-critical.

## PZ06xx error codes

The MCP/authoring surface's own code block. All other errors an MCP tool returns
are the project's existing codes (`PZ01xx`–`PZ05xx`), unchanged.

| Code | Meaning |
|---|---|
| `PZ0601` | A connection mutation's proposed value looks like a literal credential — a key whose name contains `password`/`secret`/`token`/`key`/`connection_string` — typed directly into YAML rather than a `${VAR}` env reference. Refused before any file is touched. (The check is that key-name heuristic alone; a connector schema marking a property `writeOnly`/`format: password` is not consulted in v1.) |
| `PZ0602` | A mutation's target is inconsistent with the requested operation: `pz_add_*`'s name already exists, or `pz_update_connection`/`pz_set_entity_options`/`pz_remove_*`'s name does not. Every such error's `next_step` names the correct sibling tool. |
| `PZ0603` | `pz_init_project`'s target directory exists and is not empty. |
| `PZ0604` | A gated execution tool was called while another run already holds `RunDirLock`. |
| `PZ0605` | The MCP client-setup surface (`pz mcp init`) is invalid: an existing client config file (`.vscode/mcp.json`, `.mcp.json`, `~/.copilot/mcp-config.json`, `opencode.json`) failed to parse as JSON even tolerant of comments and trailing commas (left byte-untouched), or the invocation named no client and no `--all`, or named a client outside `vscode`/`claude-code`/`copilot-cli`/`opencode`, or `--skill-locations` named a token outside `standard`/`claudecode`/`github`/`opencode`/`all`/`none`. A file that parses only tolerantly is `PZ0611` instead. |
| `PZ0606` | A localfiles `path:`/`root:`/`base_dir:` — in the existing config or in a proposed authoring block — resolves outside the project directory. `pz mcp` operates only on files inside the project (the same posture PZ0602 takes for `../` in mutation targets), so every tool that touches the project refuses uniformly; the plain CLI remains paths-are-trusted. The containment check is lexical, a guard for steering agents, not a symlink-proof security boundary. |
| `PZ0607` | The documentation tools could not reach the documentation site, or `PZ_DOCS_URL` names a `file:` mirror (a local directory tree, root-confined) that is missing or unreadable on disk — treated the same as an unreachable http one, not as a `pz` defect. The message names the URL that failed; the `next_step` points at `PZ_DOCS_URL` for a mirror. Only `pz_docs_*` can raise this — every other tool works offline. |
| `PZ0608` | A documentation request the catalog cannot answer as asked: `pz_docs_get` with a slug no published page carries, or `pz_docs_search` with an empty query. Distinct from `PZ0607` on purpose — "the site is unreachable" and "that page does not exist" need different fixes. |
| `PZ0609` | A tool handler failed with an exception no handler-level catch classified. The backstop that keeps "no silent failures" true across the MCP boundary: without it the SDK answers its own "An error occurred invoking '`<tool>`'." with the exception text discarded, leaving an agent nothing to act on and `pz mcp` — which wires no logger — no server-side trace either. The message carries the exception's type and text; the `next_step` says to report it. **A `PZ0609` is a `pz` defect, not a bad argument.** |
| `PZ0610` | A documentation response — the `llms.txt`/`llms-full.txt` fetch, or an individual page, over either http or a `file:` mirror — exceeded the 25 MB cap the docs tools refuse to consume. Distinct from `PZ0607`: the source WAS reached. Never a silent truncation. |
| `PZ0611` | `pz mcp init`'s target client config file (`.vscode/mcp.json` and similar) legally carries comments or trailing commas (JSONC), which a merge-and-rewrite through `JsonNode` cannot preserve — so the file is left untouched and the `next_step` pastes in the exact entry to add by hand. Distinct from `PZ0605`: the file is recognized, not broken. |
| `PZ0612` | `pz_staging_query` was asked about a run in which a node has a `redact: true` column, or about a run with no preview index (written by an older pz), so redaction cannot be ruled out. Refused before the SQL runs; the error names the nodes. Use `pz_preview` for those nodes, which masks the marked columns, or drop `redact: true` if the column is not sensitive. |
| `PZ0613` | `pz explain` or `pz_explain` was given a string that is not a known error code, or `pz explain` was given neither a code nor `--all`. The message echoes the input and the `next_step` names the nearest code when one is a single edit away; `pz explain --all` lists every code. |
| `PZ0614` | `pz_apply_fix` could not apply a fix: no diagnostic matches what the caller named (or several do), the fix index is out of range, an edit lies outside the project directory, or the files no longer hold what the diagnostic saw (an edit's range is outside the text, two edits overlap, a file to create exists, a file changed while the fix was being applied). Nothing is written. Run `pz_validate` again and apply the fix of the diagnostic it reports now. |
| `PZ0615` | `pz fmt` refused to write (not an MCP tool, listed here with the other 06xx codes): the formatted project would not compile to the same manifest, formatting did not reach a fixed point, or a path was not a file or directory inside the project. |
| `PZ0616`–`PZ0617` | `pz serve` (pz 0.27.0), not an MCP tool: a refusal to listen on a non-loopback address without a token, and a request refused for its token, `Origin` or `Host`. |
| `PZ0620`–`PZ0629` | `policy.yml` and the plan gate (pz 0.27.0): a malformed policy, a refused run scope, connection or environment, an approval that is required, missing, not recorded or for different effects, a spent write budget, a hidden column, `pz approve` run as an agent, and a location inside `.pz`. Each is described in the [error codes](/reference/error-codes/#062x-policy-and-approvals). |
| `PZ0630`–`PZ0632` | `pz_lineage` (and `pz lineage`): an unknown node, an unknown column, or arguments that cannot be combined or read (an unknown `direction`, a negative `depth`, or both directions on the CLI). |

## Related

- [Use pz with an AI agent](/how-to/use-with-an-ai-agent/): how to configure a client to connect to `pz mcp`.
- [Error codes](/reference/error-codes/): the full `PZ01xx`–`PZ05xx` registry every non-MCP error in this envelope draws from.
- [connections.yml reference](/reference/connections-yml/): the option maps the Author tools' `connection`/`read`/`write` inputs mirror.
- [Template functions](/reference/template-functions/): the `source()`/`sink()` call-site spelling `pz_write_pipeline`-authored SQL uses.
