---
title: "Require approval before a run writes"
description: "How to write a policy.yml that requires an approved plan, read the effects and hash from pz plan, record an approval with pz approve, and run with --approved-plan, for a person and for an AI agent."
sidebar:
  order: 24
---

This guide shows you how to make a run that writes to a sink wait for a person's approval (pz 0.27.0). You write a
`policy.yml`, read the effects a run would have from `pz plan`, approve their hash, and run with that hash.
The examples use the `sample` template, whose sinks are `localfiles` directories under `out/`.

Approval covers what a run would do, not the rows it would write. Read
[Policy and approvals](/concepts/policy-and-approvals/) for what that does and does not protect.

## Prerequisites

- A project that compiles. Run `pz validate` first.
- pz 0.27.0 or later.

## Steps

1. **Write a policy.** Put `policy.yml` next to `project.yml`. This one lets an agent do nothing but sandbox runs
   by default, and in an environment named `prod` lets both a person and an agent write only after approval:

   ```yaml
   version: 1
   environments:
     default:
       agent:
         run: sandbox
     prod:
       human:
         approval: [replace, merge, append, full_refresh]
       agent:
         run: real
         connections:
           read: [raw]
           write: [lake]
         approval: [replace, merge, append, full_refresh]
   ```

   The keys are in the [`policy.yml` reference](/reference/policy-yml/). `pz validate` reports a mistake in the
   file as `PZ0620`.

2. **Read the plan.** `pz plan` now prints the effects hash for the environment you name, and what the policy
   says about it. `--env prod` can be replaced by `export PZ_ENV=prod`:

   ```console
   $ pz plan --all --env prod
   ...
   memory budget: ~1.63 GB (duckdb 1.00 GB + channels 0.38 GB + overhead 256MB)
   effects: sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f (prod/human)
   policy: PZ0623 replace -- prod/human approval: replace; review `pz plan --json`, then run again with --approved-plan <effectsHash>
   ```

   The two `effects:` and `policy:` lines appear only in a project that has a `policy.yml`. To read the
   effects themselves, ask for JSON. Here are the three sinks of the template and the hash, from `pz plan --all
   --env prod --json`:

   ```json
   "effects": [
     {"kind": "sink_write", "node_id": "0ba85bdf8287790c", "target": "lake/order_totals", "strategy": "replace"},
     {"kind": "sink_write", "node_id": "3ce977facdda5abc", "target": "lake/product_catalog", "strategy": "replace"},
     {"kind": "sink_write", "node_id": "b4051fa4c496cc4c", "target": "lake/orders_curated", "strategy": "replace"}
   ],
   "effects_hash": "sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f",
   "policy": [
     {"verdict": "needs_approval", "code": "PZ0623", "subject": "replace", "rule": "prod/human approval: replace", "next_step": "..."}
   ]
   ```

   The hash covers the whole selection you plan. If you will run `pz run --full-refresh`, plan with
   `pz plan --full-refresh` so the hash matches that run.

3. **Try the run without approval.** It is refused before any source is read, with exit code 2:

   ```console
   $ pz run --all --env prod
   error PZ0623: policy requires an approved plan for: replace (prod/human). Effects hash to approve: sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f (policy.yml) — hint: review `pz plan --json`, then run again with --approved-plan <effectsHash>
   ```

4. **Run with the hash you reviewed.** A person passes it directly:

   ```console
   $ pz run --all --env prod --approved-plan sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f
   ok src_raw__orders 3 rows 72ms
   ...
   run <run-id>: 12 succeeded, 0 failed, 0 skipped (.pz/runs/<run-id>/run_results.json)
   ```

   pz recomputes the effects of the selection before it reads anything, and the run starts only if they hash to
   exactly this value. The `run_started` event carries it as `approvedPlan`. There is no `--yes` and no other
   way around the gate. `pz retry`, `pz state rollback`, `pz state clear` and `pz cdc drop` take the same option.

5. **Let an agent run it.** An agent can compute the hash itself, so its `approved_plan` is not enough. With the
   actor set to `agent` (the MCP server always is), the run is refused until a person has recorded the approval:

   ```console
   $ pz run --all --env prod --actor agent --approved-plan sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f
   error PZ0627: the approved plan sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f matches this run's effects, but no unexpired approval for it was recorded; an agent cannot approve its own plan; nothing was read or written — hint: ask a person to review the plan and run `pz approve sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f` in a shell, then run again
   ```

   The person reviews the plan and records the approval, in a shell the agent does not control:

   ```console
   $ pz approve sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f --note "reviewed pz plan" --expires 2h
   approved sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f until 2026-12-18T15:26:13Z
   ```

   The approval is one file, `.pz/approvals/<hex digest>.json`, and lasts 24 hours unless `--expires` says otherwise.
   Now the agent's run goes through. List the records, and delete one when you no longer want it honoured:

   ```console
   $ pz approve --list
   sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f  active  expires 2026-12-18T15:26:13Z  human:<user>  reviewed pz plan
   $ pz approve --revoke sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f
   revoked sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f
   ```

   `pz approve` run as the agent is refused (`PZ0628`).

6. **See what a changed plan does.** If the project or the selection changed after the review, the hash differs
   and the run is refused (`PZ0625`) with what changed. Here a run of one flow with the hash of the whole project:

   ```console
   $ pz run order_totals --env prod --approved-plan sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f
   error PZ0625: the approved plan sha256:6851ece11a0c03f7b50fc4ffd7e6ca22d59bfd571a629f8723122589ab492d2f does not match the effects this run would have (sha256:f111f5808e73c7517f64068dea65e651bc41587269051eaef8ba8bc362285ad3); nothing was read or written.
     removed: sink_write lake/product_catalog [replace] (node 3ce977facdda5abc)
     removed: sink_write lake/orders_curated [replace] (node b4051fa4c496cc4c) — hint: run `pz plan --json` again, review the effects, and approve the new effectsHash
   ```

## With an AI agent over MCP

The MCP server is always the agent actor, and it picks its environment the same way as the CLI: `PZ_ENV` in the server's own environment, else `default`. The sequence for an agent:

1. Call `pz_policy` first. It is always registered and read-only. It returns `present`, `environment`, `actor`,
   and, when a policy applies, the `run` scope, `connections` (`read` and `write`, each a list of globs or
   `null`), `approval`, `hide_columns` and `budgets`, so the agent plans inside its limits instead of finding them
   out from a refusal.
2. Call `pz_plan`. Its result carries `effects`, `effects_hash` and, when the project has a policy, `policy[]`
   with each verdict (`deny` or `needs_approval`), its code and the next step. `full_refresh` plans the effects of
   a full refresh.
3. Show the effects and the hash to a person and stop. The agent has no tool that approves. The person runs
   `pz approve <hash>` in their own shell.
4. Call `pz_run` (or `pz_retry`) with `approved_plan` set to the hash. A hash with no recorded approval is
   `PZ0627`; a hash for different effects is `PZ0625`.

A `pz_run` with `sandbox: true` needs no approval and is the way to look at the effect before asking. The
[MCP contract](/reference/mcp-contract/) has the tool shapes.

## What stops a run after the gate

`budgets.max_rows_written` and `max_bytes_written` are checked while the run writes (`PZ0624`), because the
number of rows is not known at plan time. See [`budgets`](/reference/policy-yml/#budgets) for which sinks are
stopped before the batch that crosses the cap and which only fail afterwards.

## Verify

- `pz plan` prints an `effects:` line, and a run without the approval exits with code 2 and `PZ0623`.
- After a run with `--approved-plan`, the `run_started` event in the run's NDJSON stream has `approvedPlan` set to
  the hash.
- `pz approve --list` shows the record an agent's run depended on.

The actor is advisory on the machine where you run it: anyone with a shell can pass `--actor human` or write a
record by hand. See [the limit](/concepts/policy-and-approvals/#the-limit).

## Related

- [Policy and approvals](/concepts/policy-and-approvals/)
- [`policy.yml` reference](/reference/policy-yml/)
- [CLI reference](/reference/cli/#pz-approve)
- [Try a change safely with a sandbox run](/how-to/try-a-change-in-a-sandbox/)
- [Use pz with an AI agent](/how-to/use-with-an-ai-agent/)
