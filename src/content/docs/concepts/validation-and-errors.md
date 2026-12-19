---
title: "Validation and errors"
description: "The five validation tiers pz runs before it moves data, which command runs which tier, and how to read a PzError's code, message, file, and hint."
sidebar:
  order: 10
---

This page explains how `pz` checks a project before it runs anything, and how to read the errors
it reports. Read it when a command rejects your project and you want to know which check failed
and why.

## What it is

Validation is organized into five tiers, cheapest first. Each tier reports every problem it
finds before the next tier runs, so a broken project never reaches a network probe only to
report one error at a time.

| Tier | Checks |
|---|---|
| 1. Load | `project.yml` and `connections.yml` parse, env vars resolve, `--vars` overrides apply. |
| 2. Compile | Templates render, the dependency graph builds, semantic rules hold: no cycles, no duplicate names, every `ref()`/`sink()` resolves. |
| 3. Connector config | Every connection and entity's options validate against its connector's own JSON Schema, plus cross-field rules. |
| 4. SQL dry-compile | Every pipeline's SQL compiles against empty tables shaped by its known columns, in a throwaway DuckDB session. |
| 5. Connectivity | Live connections are probed and schema drift is detected. Only runs with `--connect`. |

## Why it matters

A project can be wrong in different ways, and each tier catches a different one. Tiers 1 through
4 need no network access, so they run in CI or a pre-commit hook without touching a real
database. Tier 5 needs live credentials and a network, so it is opt-in.

## How it works

### Which command runs which tier

- `pz compile` and `pz ls` run tiers 1 and 2 only: load and compile.
- `pz plan` runs tiers 1 and 2, plus starting each connector to know its capabilities.
- `pz validate` runs tiers 1 through 4 by default. Add `--connect` to also run tier 5.
- `pz run`, `pz test`, and `pz retry` run tiers 1 and 2 up front, then an implicit tier-4
  SQL dry-compile immediately before dispatching any node. They never run tier 5; a `SourceLoad`
  node that can't reach its connector fails at that node instead.

```console
$ pz validate
validation passed (3 pipelines, 2 connections checked)

$ pz validate --connect
validation passed (3 pipelines, 2 connections checked)
```

Tier 5 is also the one tier that writes anything: it caches every fetched schema for a
contract-less entity to `.pz/target/schemas.json`, so later tooling can read it without
reconnecting. An entity with no `columns:` contract anywhere also prints a tier-4 note
naming how many downstream pipelines could not be dry-compiled against it, since tier 4 has no
column shape to build an empty table from:

```
note: dataset 'raw.orders' has no columns: contract — 2 pipeline(s) not dry-compiled
```

### How errors are printed

Every validation failure is a `PzError` with five fields: a code, a message, an optional file, an
optional line, and an optional hint. In a terminal `pz` prints each error the way a compiler does:

```
error PZ0120: engine: unknown key 'thread' -- did you mean 'threads'.
  --> project.yml:13:3
   |
13 |   thread: 2
   |   ^^^^^^
   = hint: engine: accepts: batch_bytes, breaker, check_samples, duckdb, force_universal, node_timeout, threads
   = fix: rename `thread` to `threads` (pz validate --fix applies it)
```

The code and message always appear. The location appears when the error traces to a specific
place: `file:line:col` with the line and a caret under the range when pz knows the range, else
`file:line` or `file`. The hint, when present, suggests the next step, and the first fix the error
offers follows it. With `--log-format json`, where a program reads stderr line by line, each error
stays on one line: `error PZ0120: engine: unknown key 'thread' -- did you mean 'threads'.
(project.yml), hint: engine: accepts: ...`.

### Fixes and structured locations

In `--json` output, in an MCP result and in the library's `HostResult.Errors`, an error or warning
can carry more than the console shows. Each member is optional and written only when set, so an
error without them has the bytes it always had:

| Member | What it holds |
|---|---|
| `location` | The file and a range (`start` and `end`, each a `line` and `col`) the error points at. |
| `nodeId` | The node the error belongs to, when it has one. |
| `related` | Other places the error refers to. |
| `params` | The values the message was built from, as data. |
| `fingerprint` | A stable identifier for the diagnostic, which `pz_apply_fix` accepts to name it. |
| `fixes` | Zero or more fixes: a title and the range edits that apply it. |

A fix is offered only when its edit is total: pz does not offer a partial one. Fixes exist for a
`source()`/`sink()` call split across lines, a key or keyword argument one edit away from a name pz owns,
an entity side declared on both surfaces (`PZ0341`, in either direction), an incremental dataset feeding
`strategy: append` (`PZ0214`: accept duplicates, or switch to merge when the output declares its keys), and
a source read by several pipelines (`PZ0349`: read it once in a new `pipelines/stg_*.sql` and `ref()` it).
A terminal shows each error's first fix; `pz validate --show-fixes` and `pz compile --show-fixes` list
them all, and `pz validate --fix` applies every fix that needs no choice (one fix, one edit). The
[LSP server](/how-to/set-up-your-editor/) offers them as quick fixes and the MCP tool `pz_apply_fix`
applies one. See [Apply a fix from a diagnostic](/how-to/apply-a-fix-from-a-diagnostic/).

### Aggregate reporting

A tier that finds three problems reports all three, not just the first. This holds within
DagCompiler's semantic checks, tier 3's connector config validation, and tier 4's dry-compile
alike. Fix everything a tier reports, then rerun: a tier only lets you through once it has
nothing left to say.

### Code families

Every code follows the pattern `PZ####`. The first one or two digits group codes by what they
guard:

| Range | Family |
|---|---|
| `01xx` | Load: project and connection file shape. |
| `02xx` | Semantic: dependency graph rules, checked at compile time. |
| `030x` | Connector host and registry. |
| `031x` | Native connector path selection. |
| `032x` | Restore and lock-file consistency. |
| `033x` | Connectivity. |
| `04xx` | SQL dry-compile. |
| `05xx` | Runtime: node execution, retry, state, and `pz clean`. |
| `051x` | Data checks. |
| `055x` | Sandbox runs. |
| `06xx` | MCP server: the tools `pz mcp` exposes to AI agents, plus `pz explain`, `pz fmt` (`PZ0615`) and `pz lineage` (`PZ063x`). |

## Example

A project with a typo'd `ref()` fails at tier 2, before any SQL runs:

```console
$ pz validate
error PZ0201: pipeline 'orders_enriched' calls ref('stg_orderz') but no pipeline named 'stg_orderz' exists
 --> pipelines/orders_enriched.sql
  = hint: did you mean 'stg_orders'?
```

The same project with a valid graph but a connector option typo'd fails one tier later, at tier
3, once the graph itself is confirmed sound:

```console
$ pz validate
error PZ0301: connection 'lake': unknown option 'roots'
 --> connections.yml
  = hint: remove or rename it -- accepted options: root -- did you mean 'root'
```

## Related

- [How a run works](/concepts/how-a-run-works/): where validation fits among the phases of a run.
- [Selecting nodes](/concepts/selecting-nodes/): the selector errors `PZ0210`, `PZ0215`, and `PZ0216`.
- [Inspect and validate a project](/how-to/inspect-and-validate/): running `pz validate` and `pz plan` in practice.
- [Error codes](/reference/error-codes/): the full registry, every code, message, and fix.
- [Apply a fix from a diagnostic](/how-to/apply-a-fix-from-a-diagnostic/): `--show-fixes`, quick fixes in an editor, and `pz_apply_fix`.
