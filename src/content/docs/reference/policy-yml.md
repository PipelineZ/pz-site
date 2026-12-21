---
title: "policy.yml"
description: "Every key of policy.yml: version, strict_env, and per environment and actor the run scope, connection globs, approval strategies, hidden columns and budgets."
sidebar:
  order: 3
---

`policy.yml` is an optional file at the project root, next to `project.yml` (pz 0.27.0). It says what a run may do, per
environment and per actor. It only narrows what flags and credentials already allow; with no `policy.yml`
nothing changes. For how the rules are selected and enforced, read [Policy and approvals](/concepts/policy-and-approvals/).

An unknown key at any level, a wrong type, or a value outside the lists below is `PZ0620`. All problems in the
file are reported together, and a file that cannot be read stops every command that opens the project: pz does
not fall back to allowing everything.

## Top level

| Key | Type | Default | Meaning |
|---|---|---|---|
| `version` | integer | required | Must be `1`. |
| `strict_env` | bool | `false` | `true` refuses an environment name that `environments` does not list (`PZ0622`). `false` uses the `default` environment and prints a notice naming the unlisted name. |
| `environments` | map | none | Environment name to its rules. The name is free text. `default` is the fallback for an unlisted name. |

The environment is chosen by `--env`, else `PZ_ENV`, else `default`.

## Environment

Each environment takes two optional keys, one rule set per actor. A missing set means no restriction for that actor.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `human` | map of rules | no restriction | Rules for the CLI when the actor is `human` (the default). |
| `agent` | map of rules | no restriction | Rules for `--actor agent`, `PZ_ACTOR=agent`, and always for the MCP server. |

Environments do not inherit. Rules in `default` do not apply to `prod`.

## Rules

Every key is optional. An absent key is "no restriction", so `agent: { run: sandbox }` is a complete rule set.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `run` | `none`, `sandbox` or `real` | no restriction | `none` forbids any run, retry, test, sandbox run or state change; previews and staging queries stay allowed. `sandbox` allows `--sandbox` (and `pz test`) only, and forbids a real run, a retry and a state change. `real` allows all of them. A refusal is `PZ0621`. |
| `connections.read` | list of globs | no restriction | The connections a run, sandbox run or fresh preview may read. A node reading any other connection is refused (`PZ0622`). |
| `connections.write` | list of globs | no restriction | The connections a real run may write. A sandbox run writes nothing real and is not checked against it. `PZ0622`. |
| `approval` | list of strategies | `[]` | Effects that need an approved plan. `PZ0623` without one. |
| `hide_columns` | list of globs | `[]` | `entity.column` patterns never shown to this actor. |
| `budgets` | map | none | Limits on what is written and shown. See below. |

### Globs

`connections.read`, `connections.write` and `hide_columns` take lists of non-empty strings. `*` matches any run
of characters, including none, and nothing else is special. Matching is case-sensitive and is on the whole
name: `raw` matches only `raw`, `raw*` matches `raw` and `raw_eu`. `hide_columns` also matches folded and ignoring
case; see [`hide_columns`](#hide_columns). An empty list matches nothing, so `write: []`
forbids every write; leave the key out to allow all.

### `approval` strategies

| Name | Needs an approved plan when |
|---|---|
| `replace` | a sink writes with `mode: replace` |
| `merge` | a sink writes with `mode: merge` |
| `append` | a sink writes with `mode: append` |
| `full_refresh` | a run uses `--full-refresh` over an incremental or cdc source |
| `state_rollback` | `pz state rollback` |
| `state_clear` | `pz state clear` |
| `cdc_drop` | `pz cdc drop` |

Any other name is `PZ0620`. `pz state set` has no strategy of its own: `run: sandbox` and `run: none` forbid it, and
it needs no approval. A sandbox run never needs approval.

### `hide_columns`

Each pattern is `<entity>.<column>`, matched against every name of a relation: the node's internal name, its
canonical name (`crm.customers` for the source node `src_crm__customers`, pz 0.30.0) and, for a source node, the
bare entity name. A column is hidden when any pattern matches any of these names. Patterns are also compared folded
(every character other than a letter, digit, `_` or `*` read as `_`) and ignoring case, since DuckDB identifiers
ignore case: `crm.dbo.customers.email` hides `email` of the entity `dbo.customers` and `Customers.Email` too. Folding
can hide more than the pattern names (`orders.*` also hides `orders_daily`); it never hides less.
`customers.email` hides `email` of the `customers` entity; `*.email` hides it everywhere. A hidden column is shown as `•••` in `pz preview` and `pz_preview` and in sandbox sample rows. A
staging query cannot be masked, because a query can rename, join and compute, so `pz staging query` and
`pz_staging_query` are refused (`PZ0626`) over a run whose staged tables hold a hidden column.

### `budgets`

| Key | Type | Meaning |
|---|---|---|
| `preview_rows` | integer, 0 or more | Caps the rows a preview returns for this actor, to at least 1 and at most the requested limit. |
| `max_rows_written` | integer, 0 or more | The most rows a run may write, summed over every sink of the run. |
| `max_bytes_written` | integer or size, 0 or more | The most bytes a run may write, summed over every sink. A size is an integer with an optional `KiB`, `MiB` or `GiB` suffix, such as `512MiB`. |

The write budgets are enforced while the run writes, never estimated beforehand. A sink whose write is transactional
is aborted before the batch that would cross the cap, so nothing past the cap commits. A sink that writes natively
or spools is counted after its write, so its node fails with `PZ0624` but the write has already happened. Treat
a budget on such a sink as an alarm, not a guard.

## A complete example

```yaml
version: 1
strict_env: false

environments:
  default:
    agent:
      run: sandbox

  prod:
    human:
      approval: [replace, merge, append, full_refresh, state_rollback, state_clear]
    agent:
      run: real
      connections:
        read: [raw]
        write: [lake]
      approval: [replace, merge, append, full_refresh]
      hide_columns: ["customers.email"]
      budgets:
        preview_rows: 20
        max_rows_written: 100000
        max_bytes_written: 512MiB
```

With this file, an agent in any environment other than `prod` can only sandbox. In `prod` it can run for real,
reading `raw` and writing `lake`, but a `replace`, `merge`, `append` or full refresh needs an approved plan, it
sees `customers.email` as `•••`, and a run may not write more than 100000 rows or 512 MiB. A person in `prod`
needs an approved plan for the same effects and state changes.

## Related

- [Policy and approvals](/concepts/policy-and-approvals/): what the file can and cannot do, and the order of the gate.
- [Require approval before a run writes](/how-to/require-approval-before-a-run-writes/): the whole loop with real output.
- [CLI reference](/reference/cli/): `--env`, `--actor`, `--approved-plan` and `pz approve`.
- [Error codes](/reference/error-codes/#062x-policy-and-approvals): `PZ0620` to `PZ0629`.
