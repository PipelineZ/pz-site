---
title: "Format a project (pz fmt)"
description: "How to put connections.yml and pipeline sidecars into the house key order with pz fmt, move constant source() and sink() options into connections.yml, and check formatting in CI."
sidebar:
  order: 26
---

This guide shows you how to format a project with `pz fmt`. It puts `connections.yml` and the pipeline
sidecars into one key order and moves constant options out of `source()`/`sink()` calls into
`connections.yml`. It edits the files as text, so comments, quoting, blank lines and line endings (CRLF,
byte-order mark, no final newline) are kept.

## Prerequisites

- A project that compiles. To format one that does not, see `--force` below.
- The project under version control, so you can review what changed.

## Steps

1. **See what would change.** `--check` writes nothing, prints the unified diff, and exits `1` when any
   file would change:

   ```console
   $ pz fmt --check
   ```

2. **Format in place.**

   ```console
   $ pz fmt
   formatted 2 file(s): connections.yml, pipelines/configs/stg_orders.yml
   ```

   Pass paths to limit it to files or directories: `pz fmt connections.yml`. With nothing to change it
   prints `already formatted`.

3. **Ask why something moved or stayed.** `--explain` lists what was moved and what was left alone:

   ```console
   $ pz fmt --check --explain
   ```

4. **Check formatting in CI.** `pz fmt --check` exits `1` when a file would change and `0` when none would:

   ```console
   $ pz fmt --check --diff
   ```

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

Run `pz fmt --check` again: it prints `already formatted` and exits `0`. Run `pz validate` to confirm the
project still passes.

## Related

- [CLI reference: `pz fmt`](/reference/cli/#pz-fmt).
- [connections.yml reference](/reference/connections-yml/): the keys the formatter orders.
- [Run in CI](/how-to/run-in-ci/): where a `pz fmt --check` step fits.
