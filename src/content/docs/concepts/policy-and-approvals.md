---
title: "Policy and approvals"
description: "What policy.yml limits, how pz picks the environment and actor, what an effects hash covers, the order of the plan gate, and why an agent's approved plan needs a person's recorded approval."
sidebar:
  order: 14
---

This page explains the policy layer added in pz 0.27.0: an optional `policy.yml` that says what a run may do,
and a plan gate that stops a run whose effects nobody reviewed. Read it to understand what the gate promises
and what it does not. The keys are in the [`policy.yml` reference](/reference/policy-yml/), and the steps are in
[Require approval before a run writes](/how-to/require-approval-before-a-run-writes/).

## What it is

`policy.yml` sits at the project root next to `project.yml`. It is optional. With none, nothing changes: no
extra checks, no extra output, and every run behaves as it did before.

It can only narrow what flags and credentials already allow. It cannot grant a permission, add a connection,
or make a command available that a flag withheld (for example `pz mcp` without `--allow-run`). Per environment
and per actor it can:

- set how far a run may go: `run: none`, `sandbox` (only `--sandbox`) or `real`;
- allow only some connections to be read and some to be written, by name pattern;
- list write strategies and state changes that need an approved plan;
- hide columns from previews and sample rows, and cap how many rows a preview shows;
- cap the rows and bytes a run writes.

It cannot read or restrict anything per row, per user account, or per time of day, and it does not authenticate
anyone. It says what the actor named `human` or `agent` may do; it does not check that the actor is who it claims
to be (see [The limit](#the-limit)).

## Environment and actor

Two facts select the rules that apply, and both are resolved when the project is opened.

- **Environment.** `--env <name>`, else `PZ_ENV`, else `default`. The name is free text; `policy.yml` lists the
  environments it has rules for. A name that is not listed uses the `default` environment and prints a notice
  naming the name, so a typo on `prod` is visible. With `strict_env: true` an unlisted name is refused
  (`PZ0622`) instead.
- **Actor.** `human` or `agent`. The CLI is `human` unless `--actor agent` or `PZ_ACTOR=agent` says otherwise.
  The MCP server is always `agent`, whatever the environment says.

Each environment holds a rule set for `human` and one for `agent`. A missing set means no restriction for that
actor. Environments do not inherit from each other: `default` is only the fallback for a name that is not listed.

## Effects and the effects hash

An **effect** is something a run would change outside its own run directory. pz derives the effects from the
compiled project before it reads any source:

| Effect `kind` | What it records |
|---|---|
| `sink_write` | A write to a connection and entity, with its strategy (`replace`, `merge`, `append`), the merge keys when it merges, and the `duplicates` policy. |
| `watermark_advance` | An incremental source whose stored watermark the run would move. |
| `sync_advance` | A cdc source whose sync state the run would move. |
| `full_refresh` | With `--full-refresh`, an incremental or cdc source whose stored state the run would ignore. |
| `state_op` | A `pz state rollback`, `clear` or `set`, or a `pz cdc drop`, for one key. |

`pz plan` lists the effects of the selection and prints their **effects hash**: `sha256:` and the lowercase hex
digest of a canonical form of the list. The canonical form sorts the items, fixes the field order, and leaves
out row counts, timestamps and paths, so the same project gives the same hash on any machine. The items name
nodes by their content-addressed id, so a change to a node's SQL changes its id and therefore the hash, without
any SQL text entering the hash. Adding a sink, changing a strategy or merge key, or selecting a different set of
nodes changes it too.

### What an approval covers

An approval is of the effects, not of the data. The hash says "this run writes these sinks with these
strategies and advances this state". It does not say which rows. The same hash is produced by a run
that writes ten rows and by one that writes ten million, and by a run over today's source and over tomorrow's.
Use `budgets` to bound what is actually written, and a [sandbox run](/how-to/try-a-change-in-a-sandbox/) to
look at rows.

## The plan gate

Before a `pz run` or `pz retry` reads a source, the gate recomputes the effects of the selection that run would
execute and checks them in this order. The first refusal stops the run and nothing is read or written. A run
reports all policy refusals that apply at that step together.

1. **Policy rules.** `run:` against the kind of run, then `connections.read` and `connections.write` against
   the connections the selected nodes use. These refusals (`PZ0621`, `PZ0622`) can never be cleared by an
   approval.
2. **Approved plan present.** If `--approved-plan` was given, its hash must equal the recomputed one, or the run
   is refused (`PZ0625`) with the effects that were added, removed or changed.
3. **Recorded approval, for an agent.** When the actor is an agent and the hash matches, a person must have
   recorded an unexpired approval for it with `pz approve`, or the run is refused (`PZ0627`).
4. **Approval required.** With no `--approved-plan`, an effect whose strategy `approval:` lists refuses the run
   (`PZ0623`), naming the hash to approve.

`budgets` are different: they are enforced while the run writes, not before it starts (`PZ0624`).

Some runs are never gated:

- A **sandbox run** (`pz run --sandbox`) writes nothing real and never needs approval. It is still subject to
  `run:` and `connections.read`.
- **`pz test`** is read-only and never needs approval. `run: none` still forbids it.
- **Authoring commands** (`pz validate`, `pz compile`, `pz docs`, `pz init`) are not evaluated by policy.

`pz state rollback`, `pz state clear` and `pz cdc drop` are gated the same way, and `pz state set` is checked
against `run:` and a given `--approved-plan` the same way. Each is an effect of its own (`state_op`), so an approval of "roll `raw.orders` back" cannot be spent on "clear
`raw.orders`".

## Why an agent's hash needs a recorded approval

An agent that can call `pz_plan` can read the effects hash itself, so a hash typed into `approved_plan` proves
nothing about who reviewed the plan. For the agent actor pz therefore honours `--approved-plan` only for a
hash that a person has recorded with [`pz approve`](/reference/cli/#pz-approve): a small file under
`.pz/approvals/` holding the hash, who approved it, an optional note, and an expiry (24 hours by default).
`pz approve` is refused when the actor is an agent (`PZ0628`), and no MCP tool writes under `.pz`. A source or sink
location that resolves into the project's `.pz` directory is refused for every actor at compile (`PZ0629`), so a
connector path cannot be used to plant a record.

A human's own `--approved-plan` needs no record: typing the hash at a shell is the approval.

## The limit

Locally, policy is advisory against anyone who has a shell. The actor comes from a flag or an environment
variable, so a process that can run `pz` can pass `--actor human`, and a process that can write files can write an
approval record. Policy therefore keeps a cooperating agent inside its limits, and it stops an agent that has
only the MCP tools from approving its own plan. It is not a sandbox against a hostile one.

Enforcement against a hostile actor belongs to whatever picks the actor and the environment on the server, where
the person at the keyboard cannot change them; PipelineX is meant to do that. Do not rely on a local
`policy.yml` alone to protect a production system from a process you do not trust.

## Related

- [`policy.yml` reference](/reference/policy-yml/): every key, its type and default, and a complete example.
- [Require approval before a run writes](/how-to/require-approval-before-a-run-writes/): the whole loop, with real output.
- [Delivery guarantees](/concepts/delivery-guarantees/): what each write strategy does when a run fails partway.
- [Use pz with an AI agent](/how-to/use-with-an-ai-agent/): the flags that decide what an MCP agent can do.
- [Error codes](/reference/error-codes/#062x-policy-and-approvals): `PZ0620` to `PZ0629`.
