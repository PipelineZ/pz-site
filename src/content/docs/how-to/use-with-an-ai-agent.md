---
title: "Use pz with an AI agent"
description: "How to connect an MCP client such as Claude Code, VS Code, or GitHub Copilot CLI to pz mcp, and what the server does and does not expose by default."
sidebar:
  order: 16
---

`pz mcp` serves the current project to any [Model Context Protocol](https://modelcontextprotocol.io)
client, such as Claude Code, VS Code, GitHub Copilot CLI, or opencode, as a set of typed tools:
introspect the project, run `pz validate`/`pz compile`/`pz plan` as a fix loop, author
`connections.yml`/`pipelines/*.sql` with self-verifying edits, and, only if you opt in, actually
run the project or read rows of its data. pz never calls an LLM itself; the agent lives entirely on the other side of the
protocol. Read this guide to connect a client. The full envelope and tool table live in the
[MCP contract reference](/reference/mcp-contract/).

## Prerequisites

- A `pz` project. Follow the [quickstart](/quickstart/) if you don't have one yet.
- One of the four supported clients, or any MCP client that can launch a local stdio server.

## Steps

1. **Wire up one or more clients in one command**, from the project directory:

   ```bash
   pz mcp init claude-code
   pz mcp init vscode claude-code copilot-cli opencode   # several at once
   pz mcp init --all                                     # all four
   ```

   This is merge-preserving: existing config files keep every other key and every other server
   entry, and only the `pz` entry is written or updated. Re-running is idempotent.

   For each client, `pz mcp init` also installs the embedded `pz-pipelines` skill, a `SKILL.md`
   plus an authoring guide, into the locations that client's ecosystem looks for skills in. Pass
   `--skill-locations` to override which locations get installed; see the
   [CLI reference](/reference/cli/#pz-mcp-init) for the full token list.

2. **Decide whether the agent may run the project.** Without `--allow-run`, the server exposes
   only introspection, verification, and authoring tools. It can read your project, validate its
   own edits, and iterate on `connections.yml`/pipeline SQL, but it cannot move data, hit a real
   database, or advance a watermark. The three execution tools are absent from the tool listing
   entirely when the flag is off, not present-but-refusing, so a connected agent never plans
   around a capability it doesn't have.

   One tool is available without `--allow-run`: under `--allow-data`, `pz_run` is listed and runs
   only with `sandbox: true`. A sandbox run reads the sources capped at a few rows, writes every
   sink to a DuckDB file under `.pz/sandbox/`, leaves state untouched, and returns a change report.
   See [Try a change safely with a sandbox run](/how-to/try-a-change-in-a-sandbox/).

   Add `--allow-run` only when you want the agent to run the project itself:

   ```bash
   pz mcp --allow-run                    # direct invocation
   pz mcp init claude-code --allow-run   # baked into the generated client config
   ```

   That's a server-start flag, decided by whoever launches `pz mcp`, not something a model can
   toggle from inside a conversation. A gated run reports once, when it finishes, with the full
   node-by-node summary; its events do not stream to the client as progress notifications in this
   version. Watch a long run live with the CLI's own output or the NDJSON event stream instead.

   A failed node in that summary carries the error's `code` and `message`, and from pz 0.25.0 a
   `class` and a `fingerprint` as well, so an agent can tell a rate-limited connector from a DuckDB
   binder error, and group the same failure across runs, without parsing the message. See
   [Run events](/reference/events/) for the class vocabulary.

   **Decide whether the agent may see your data.** `--allow-data` (pz 0.25.0) is a separate flag,
   because it opens a different door. A run moves data between your systems and never puts a row in the
   agent's context. `--allow-data` registers `pz_preview`, a small sample of a node's rows from a
   finished run or computed fresh, and `pz_staging_query`, one read-only `SELECT` over a run's staged
   tables, and `pz_profile`, the column statistics a run recorded for a node that opted in to profiling. Those rows go into the agent's context and from there to its model provider. Keep the two
   flags apart when you want an agent that edits and even runs a project but never reads it:

   ```bash
   pz mcp --allow-data                          # the agent can read rows, not run
   pz mcp --allow-run --allow-data              # both
   pz mcp init claude-code --allow-data         # baked into the generated client config
   ```

   `pz_preview` masks a column marked `redact: true` as `"•••"`. `pz_staging_query` cannot, because a
   query can rename and join columns, so it refuses any run in which a node has a redacted column
   (`PZ0612`) and the error names the nodes: the agent reads those through `pz_preview`. Mark the
   sensitive columns `redact: true` before you pass `--allow-data`.

   From pz 0.26.0 a column can also be marked `pii: true`, in a connection's entity, a source's `columns:`
   contract or a pipeline sidecar. That mask is for AI actors only: `pz_preview` shows it as `•••`,
   `pz_staging_query` refuses a run that has such a column (`PZ0612`), and `pz preview` and
   `pz staging query` on the CLI are unchanged for a person. `redact: true` hides the column from everyone.
   Mark every column that holds personal data, including the ones a pipeline derives from it: run-time masking
   covers the columns marked `pii`, not columns computed from them. The analysed manifest lists such columns
   as `inheritedPii` so you can find them, but nothing masks them at run time. See
   [Document a project and generate a catalog](/how-to/document-a-project/).

   **Limit what the agent may do, and require approval to write.** From pz 0.27.0 an optional `policy.yml`
   narrows the agent further than the flags: a run scope (`none`, `sandbox` or `real`), the connections it may read
   and write, columns hidden from its previews, write budgets, and strategies that need an approved plan. The
   MCP server is always the agent actor. The agent calls `pz_policy` to read its limits and `pz_plan` to get the
   effects hash, then asks you to run `pz approve <hash>` in your own shell before it calls `pz_run` with
   `approved_plan`. Locally this is advisory against anything that has a shell. See
   [Require approval before a run writes](/how-to/require-approval-before-a-run-writes/) and
   [Policy and approvals](/concepts/policy-and-approvals/).

   Two tools need neither flag, because they return metadata and edit only project files:
   `pz_lineage` reports which columns a node's columns are computed from
   ([Trace a column with lineage](/how-to/trace-a-column-with-lineage/)), and `pz_apply_fix`
   applies one fix of a diagnostic, to every file or none
   ([Apply a fix from a diagnostic](/how-to/apply-a-fix-from-a-diagnostic/)).

3. **If your client isn't one of the four**, wire it up by hand. Every client needs the same two
   things: a command to launch (`pz mcp`, optionally with `--allow-run` and `--allow-data`) and a working directory
   at the project root.

   | Client | Config file | Top-level key |
   |---|---|---|
   | `vscode` | `<project>/.vscode/mcp.json` | `servers.pz` |
   | `claude-code` | `<project>/.mcp.json` | `mcpServers.pz` |
   | `copilot-cli` | `~/.copilot/mcp-config.json` | `mcpServers.pz` |
   | `opencode` | `<project>/opencode.json` | `mcp.pz` |

   For a generic client: `command: pz`, `args: [mcp]` (add `--allow-run` if the client supports
   execution tools, `--allow-data` for the data tools), and `cwd` set to the project root. A client that can't set `cwd` can pass the
   directory explicitly instead: `args: [mcp, --project, /path/to/project]`.

## Looking up an error code

When a tool returns an error code the agent does not know, `pz_explain` answers it offline: pass
`code` (`PZ0214`, `pz0214` or `0214`) for the code's name, area, what raises it and how to fix it,
or no `code` for the whole catalog. It needs neither a project nor the network, and it is always
registered, so it works even when the docs site cannot be reached. From a shell the same lookup is
`pz explain PZ0214`. An unknown code is `PZ0613`.

An agent with only a shell can also use `--json` on `pz validate`, `pz compile`, `pz plan`,
`pz ls`, `pz connectors` and `pz state show` (pz 0.25.0). Each prints one line, the same envelope the
matching MCP tool returns. See [JSON output](/reference/cli/#json-output).

## Verify

Ask the connected client to call `pz_project_overview`. A working connection returns the
project's name, flows, connections, and pipelines; a failed one means the client couldn't launch
`pz mcp` or reach it over stdio, usually a wrong command path or working directory.

## Concurrency

The server takes no long-lived project lock. Mutation tools are atomic per call, writing to a
temp file and renaming over the original, but there is no cross-call transaction, and a gated run
takes the same run lock a CLI-invoked `pz run` does. Two agents (or an agent and a human) pointed
at one project behave like two humans with two terminals: last write wins on files, and a run
racing a concurrent run excludes the loser rather than corrupting shared state. Running two agents
against the same project concurrently and expecting them to merge cleanly is not supported.

## Secrets

The MCP surface extends the project's existing secret-hygiene rule to authoring. Connection
config values never leave the server: `pz_project_overview` returns connection names and
connector types only, never a config value. The mutation tools that write connection config
require any option whose key name contains `password`, `secret`, `token`, `key`, or
`connection_string` to be a `${VAR}` reference, the whole value and nothing else. A literal value
in that shape is refused before any file is written.

A newly exported environment variable does not reach a running server: `pz mcp` resolves `${VAR}`
against the environment it was launched in, inherited from the client at launch. Set the variable
where the client will pick it up, then restart the server. See
[Secure connection config](/how-to/secure-connection-config/) for getting a secret into that
environment in the first place.

## Paths stay inside the project

Under `pz mcp`, a `localfiles` `path:`/`root:`/`base_dir:` that resolves outside the project
directory, `../` traversal or an absolute path elsewhere, is refused, whether it sits in existing
config or in a block an authoring tool proposes to write. The plain `pz` CLI is unchanged: a
project that legitimately reads outside its own directory still runs from the terminal, it just
isn't drivable through an agent.

## Troubleshooting

| If you see | Do |
|---|---|
| `PZ0605` from `pz mcp init` | No client was named and no `--all` was passed, an existing config file failed to parse as JSON even tolerantly, or `--skill-locations` named an unrecognized token. The message names which. |
| `PZ0611` from `pz mcp init` | An existing client config file legally carries comments or trailing commas (JSONC) that merging in the `pz` entry would silently delete, so pz refused to rewrite it. Paste in the entry the error message gives you by hand instead. |
| `PZ0601` from a mutation tool | The proposed connection config carries a credential-shaped value that isn't a `${VAR}` reference. Move it into the environment and reference it with `${VAR}` instead. |
| `PZ0103` after exporting a new secret | The running server never saw it. Set the variable where the client launches `pz mcp` from, then restart the server. |
| `PZ0604` on a run tool | Another run already holds the project's run lock, from the CLI or another MCP call. Wait for it to finish. |
| `PZ0612` from `pz_staging_query` | The run has a node with a `redact: true` column, or no preview index (it was written by an older pz). Read those nodes with `pz_preview`, which masks the column. |
| `PZ0606` from a mutation tool | A `localfiles` path resolves outside the project directory. Point it back inside the project, or make the edit from the CLI instead. |

## Related

- [MCP contract reference](/reference/mcp-contract/): the full result envelope, every tool's inputs and results, and the PZ06xx error codes.
- [Secure connection config](/how-to/secure-connection-config/): getting a secret into the environment the MCP server reads.
- [CLI reference](/reference/cli/#pz-mcp): every `pz mcp` and `pz mcp init` flag.
- [Error codes](/reference/error-codes/): the registry `pz_explain` reads.
- [Author a connector](/how-to/author-a-connector/): what an agent using the authoring tools is ultimately editing.
