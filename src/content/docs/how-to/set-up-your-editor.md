---
title: "Set up your editor (pz lsp)"
description: "How to connect an editor to pz lsp, the Language Server that reports pz diagnostics, offers quick fixes, and gives hover and completion for pipelines and connections.yml."
sidebar:
  order: 25
---

This guide shows you how to connect an editor to `pz lsp` (pz 0.26.0). It is a Language Server (LSP 3.17) that talks
over stdio, so any editor with an LSP client can use it. The server's command is `pz` with the argument
`lsp`; there is nothing to install beyond `pz` itself.

## Prerequisites

- `pz` on the editor's `PATH`. See [Install](/install/).
- A project with a `project.yml`. The server finds the project a file belongs to by looking for the nearest
  `project.yml` upward from that file.

## What the server provides

| Feature | What you get |
|---|---|
| Diagnostics | As you type (pz 0.30.0; on open and save before): every `PZ` code the project reports, with its range, related locations and fingerprint. |
| Quick fixes | A diagnostic's fixes as code actions (see [Apply a fix from a diagnostic](/how-to/apply-a-fix-from-a-diagnostic/)). Offered only while the buffer is the text that was analysed. |
| Hover | On a pipeline: its compiled SQL with its columns and upstream nodes. In `connections.yml`: the documentation of an option, from the connector's published schema. |
| Completion | Names inside `ref()`, `source()` and `sink()`; and in `connections.yml`, keys, `connector:` names and enum values. |
| Go to definition | pz 0.30.0. From a `ref()` to the pipeline's file; from a `source()` or `sink()` to the entity in `connections.yml`. |

Analysis is a compile plus a dry bind against DuckDB, with every environment variable replaced by a
placeholder. Nothing is extracted and no variable's value reaches the editor. Since pz 0.30.0 it analyses the
open buffers laid over the saved project, 300 ms after you stop typing, so diagnostics follow unsaved edits;
see [Editor integration](/how-to/editor-integration/) for the rules an unsaved buffer runs under. Hover and
completion read the live buffer. Positions are converted correctly for non-ASCII text.

## Steps

1. **Check that the command starts.** It waits for protocol frames on stdin, so interrupt it:

   ```console
   $ pz lsp --log /tmp/pz-lsp.log
   ```

   Stdout carries only protocol frames. The server's own log lines go to stderr, or to the file named by
   `--log`.

2. **Point your editor's LSP client at it.** Attach the server to the files of a pz project: `*.sql` under
   `pipelines/`, and the YAML files `project.yml`, `connections.yml` and `pipelines/configs/*.yml`. The
   server's name in the handshake is `pz`.

   **Neovim** (0.11 or later):

   ```lua
   vim.lsp.config('pz', {
     cmd = { 'pz', 'lsp' },
     filetypes = { 'sql', 'yaml' },
     root_markers = { 'project.yml' },
   })
   vim.lsp.enable('pz')
   ```

   **Helix** (`languages.toml`):

   ```toml
   [language-server.pz]
   command = "pz"
   args = ["lsp"]

   [[language]]
   name = "sql"
   language-servers = ["pz"]

   [[language]]
   name = "yaml"
   language-servers = ["pz"]
   ```

   In Helix, adding `pz` to a language replaces its other servers unless you list them as well.

   **VS Code**: use a generic LSP client extension and configure a server whose command is `pz` and whose
   arguments are `["lsp"]`, for the `sql` and `yaml` languages.

   A file with no `project.yml` above it is not analysed.

3. **Open a pipeline and save.** A diagnostic appears for a broken `ref()`, an unknown option or a
   `source()` call that declares an option twice. Hover over the pipeline name to see its compiled SQL.

## Verify

Introduce an error, for example `ref('stg_orderz')` for a pipeline that does not exist, and save. The
editor shows `PZ0201` at that call, with the hint naming the nearest pipeline.

## Related

- [CLI reference: `pz lsp`](/reference/cli/#pz-lsp).
- [Inspect and validate](/how-to/inspect-and-validate/): the same checks from the command line.
- [Validation and errors](/concepts/validation-and-errors/): what a diagnostic's range, fingerprint and fixes are.
