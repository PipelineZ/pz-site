---
title: "Editor integration"
description: "Wire pz into an editor or a web IDE: JSON Schemas for the YAML files, unsaved buffers through --overlay, and the language server."
sidebar:
  order: 26
---

This guide is for anyone building pz support into an editor or a web IDE (pz 0.30.0). Three pieces
work together: JSON Schemas give completion and checks in the YAML files with no pz process at all,
`--overlay` lets pz check text that is not saved yet, and `pz lsp` does both for an editor that
speaks the Language Server Protocol.

## JSON Schemas for the YAML files

pz publishes a schema for each file an author writes:

| File | Schema |
|---|---|
| `project.yml` | `https://pipelinez.dev/schemas/project/v1.json` |
| `connections.yml` | `https://pipelinez.dev/schemas/connections/v1.json` |
| `pipelines/configs/*.yml` | `https://pipelinez.dev/schemas/pipeline_config/v1.json` |
| `policy.yml` | `https://pipelinez.dev/schemas/policy/v1.json` |

Editors that use the YAML language server (VS Code with the YAML extension, Neovim, Helix, Monaco
with monaco-yaml) pick a schema up from a modeline on the file's first line. `pz init` writes it:

```yaml
# yaml-language-server: $schema=https://pipelinez.dev/schemas/project/v1.json
name: shop
version: 0.1.0
```

A schema covers the keys pz reads and their shapes. Connection settings are connector specific, so
the connections schema accepts any setting beside the common ones; `pz validate` checks them
against the connector's own option schema. Any value may be a `${VAR}` reference.

## Check unsaved buffers with `--overlay`

`pz validate`, `pz compile`, `pz ls` and `pz plan` read the editor's buffers over the project on disk
when given `--overlay`, a JSON file or `-` for stdin:

```console
$ echo '{"files":[{"path":"pipelines/orders.sql","content":"select * from {{ ref(\"stg\") }}"}]}' \
    | pz validate --overlay - --json
```

`content: null` reads a file as deleted. Send only the buffers that differ from disk. The result is
the same JSON envelope as without an overlay, with diagnostics against the buffers' line numbers.
`pz compile <node> --overlay -` returns the SQL a node will run as the buffers stand.

An overlay never writes, never runs, never connects, and never changes the extensions, connectors,
state backend or policy pz uses: those come from the saved files. The full rules and limits are in
the [CLI reference](/reference/cli/#unsaved-buffers---overlay).

## The language server

`pz lsp` does the above for you: it keeps the open buffers, analyses them as an overlay as you
type, and adds quick fixes, hover, completion and go to definition. See
[Set up your editor](/how-to/set-up-your-editor/) to attach it.

## Related

- [CLI reference](/reference/cli/): `--overlay`, `pz compile <node>`, `pz lsp`.
- [project.yml](/reference/project-yml/), [connections.yml](/reference/connections-yml/),
  [Pipeline config](/reference/pipeline-config/), [policy.yml](/reference/policy-yml/): what each
  schema describes.
