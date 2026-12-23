---
title: "State"
description: "What pz remembers between runs, where it stores that in .pz/, how retention reclaims disk, and the local, sqlserver, and http backends that can hold it instead."
sidebar:
  order: 11
---

This page explains what `pz` keeps between one run and the next, where it lives, and how to
inspect or repair it. Read it once you have a project running on a schedule and need to know
what survives a crash, a restart, or a bad watermark.

## What it is

A `pz` project keeps everything it remembers in one directory: `.pz/`, created next to
`project.yml` on first use. Nothing under it is required for the project to be reproducible; a
fresh checkout with no `.pz/` directory runs correctly, it just starts from scratch.

```
.pz/
├── state/
│   ├── watermarks.json   # per-entity incremental cursor position
│   ├── sync-state.json   # per-entity sync/CDC position
│   ├── schemas.json      # accepted schema baselines, for drift detection
│   ├── sink_schemas.json # the columns a real run last wrote to each sink output
│   └── audit.jsonl       # log of every manual pz state edit
├── runs/<run-id>/
│   ├── staging.duckdb    # that run's staging database
│   └── run_results.json  # that run's per-node status, timings, row counts
├── target/
│   ├── manifest.json     # the compiled graph, from the last pz compile
│   └── plan.json         # the per-node execution strategy, from the last plan or run
└── packages/             # restored non-builtin connectors
```

## Why it matters

An [incremental](/concepts/incremental-loads/) source only extracts new rows because `pz`
remembers where the last run stopped. A [check](/concepts/checks/) failure is diagnosable after
the fact because that run's result is still on disk. Losing this directory doesn't corrupt
anything, but it does cost you: the next run re-extracts everything from the beginning.

## How it works

<figure class="dgm">
  <fastdraw-diagram src="/diagrams/concepts/state.fdraw">
    <a href="/diagrams/concepts/state.png">
      <img class="dgm-light" loading="lazy" decoding="async" src="/diagrams/concepts/state.png" alt="Which pz command reads or writes each file under .pz/: pz run writes the run results and staging database and advances the watermarks, pz state edits the watermarks and appends to audit.jsonl, pz retry reads the run results, and pz clean or retention deletes the staging database." />
      <img class="dgm-dark" loading="lazy" decoding="async" src="/diagrams/concepts/state-dark.png" alt="" aria-hidden="true" />
    </a>
  </fastdraw-diagram>
  <figcaption>Drag to move the diagram; zoom with the buttons or Ctrl and scroll.</figcaption>
</figure>

### Watermarks and sync state

A **watermark** is the highest incremental cursor value a source has already extracted, one
entry per entity. **Sync state** is the same idea for connectors that track position a different
way, such as CDC. Both live under `.pz/state/`, and both advance only after every downstream
write for that run has committed, never before.

A cursor value is a row value. From pz 0.31.0, when the cursor column is marked `redact: true` or
`pii: true` anywhere in the project, or hidden by any `hide_columns` rule, a run records its
watermark without the value (`value: null, withheld: "marked"` in `run_results.json`), `--log-sql`
shows a placeholder for it, and an agent's `pz_state` leaves values out while anything is marked.
The stored watermark still advances, and `pz retry` still reuses the load. `pz state rollback
--to-run` cannot target such a run (`PZ0514`): set the value with `pz state set` instead.

### Overlapping runs

All three state backends, including the local one, allow overlapping runs of one project as long
as they touch different datasets — two flows on independent schedules can run at the same time
without either blocking the other. What none of them allow is two runs advancing the *same*
dataset's watermark concurrently: the later one to write loses the race and gets `PZ0520`, since
letting it win would silently regress the watermark to its own, older, `MAX(cursor)`. If you
intend concurrent runs over the same dataset, split them so each owns a disjoint slice instead.

Every write under `.pz/state/` takes an OS-held lock on a sibling `<file>.lock`, released
automatically if the holder dies. Those `.lock` files are left on disk on purpose after a run
ends — deleting one by hand reintroduces the exact race it exists to prevent.

### Inspecting and repairing state

`pz state` reads and edits this directly, so you never hand-edit the JSON files:

| Command | Does |
|---|---|
| `pz state show [key]` | List every stored watermark and sync state entry, or one entity's full run history with `<source>.<entity>`. |
| `pz state rollback <key> --to-run <id>` | Roll a watermark back to the value a named prior run advanced it to. Backward only. |
| `pz state set <key> --value <v>` | Set an entry's value directly, in either direction. Add `--cursor` and `--type` to create a missing entry. |
| `pz state clear <key>` | Remove an entry entirely, so the next run extracts that entity in full. |

Every write through `pz state` appends a line to `.pz/state/audit.jsonl` recording the old value,
the new one, and your `--reason`. `pz clean` never touches this file.

`pz cdc status` reports server-side change-capture health for every CDC entity in the project;
`pz cdc drop <target>` drops that server-side state and clears the matching sync-state entry, so
the next run re-snapshots from scratch.

### Run results and retention

Every run writes `run_results.json` incrementally as nodes finish, so a crash mid-run still
leaves a readable file. `pz retry` reads it to know what to redo. `retention:` in `project.yml`
reclaims disk automatically after each run:

```yaml
# project.yml
retention:
  keep_last: 10
```

This deletes `staging.duckdb` from every run past the newest 10, never `run_results.json`, so run
history and `pz retry` stay intact. `retention: off` disables the automatic sweep. `pz clean` does
the same sweep on demand, with its own default of keeping only the newest run; pass `--purge` to
delete a run's whole directory instead of just its staging database.

### State backends

By default, `.pz/state/` is a set of local JSON files. Two other backends move that state
elsewhere, set under `state:` in `project.yml`:

| Backend | Moves | Leaves local |
|---|---|---|
| `local` (default) | Nothing. `.pz/state/` and `.pz/runs/` hold everything. | Everything. |
| `sqlserver` | Watermarks, sync state, and (by default) run results; optionally the event stream. | `staging.duckdb` always stays local: it is a run's buffer, not state. |
| `http` | Watermarks and sync state only. | Run results and the event stream stay wherever they already are. |

The `local` backend needs no configuration. `sqlserver` and `http` exist for hosts with no
persistent disk, such as a container that disappears between scheduled runs. See
[Move state off the local disk](/how-to/remote-state/) for the full `state:` block and the
`PZ_STATE_*` environment variables.

The `sqlserver` backend migrates its own schema forward automatically the first time a newer `pz`
build connects to an older schema — there's nothing to run by hand. A migration that can't
complete, or two processes racing to migrate the same schema at once, surfaces as a coded error
rather than a silently half-migrated store.

**`project.yml` always wins over its `PZ_STATE_*` environment counterpart.** The environment
supplies a default for a project that expresses no opinion; a project that pins its own backend
in `project.yml` stays reproducible wherever it runs, and the environment can never silently
redirect it elsewhere.

### What to commit to git

Commit `pz.lock.json`. It pins the exact version of every restored connector, so a checkout on
another machine restores the same code you validated against.

Never commit `.pz/`. It holds per-machine, per-run state: staging databases, watermarks tied to
that host's last extraction, restored connector packages, and run history. Every template `pz
init` scaffolds ships a `.gitignore` with `.pz/` already excluded.

## Related

- [How a run works](/concepts/how-a-run-works/): where `.pz/runs/<id>/` and `.pz/target/` get written during a run.
- [Incremental loads](/concepts/incremental-loads/): how watermarks and sync state get read and advanced.
- [Move state off the local disk](/how-to/remote-state/): the full `state:` block and the sqlserver and http backends in practice.
- [`project.yml` reference](/reference/project-yml/#state): every `state:` and `retention:` key.
- [Inspect and validate a project](/how-to/inspect-and-validate/): fixing a wrong watermark with `pz state`.
