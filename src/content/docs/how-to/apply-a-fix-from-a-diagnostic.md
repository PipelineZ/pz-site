---
title: "Apply a fix from a diagnostic"
description: "How to list and apply the fixes pz offers for an error: pz validate --show-fixes, quick fixes in an editor, and the pz_apply_fix MCP tool."
sidebar:
  order: 27
---

This guide shows you how to apply the fix pz offers for an error (pz 0.26.0). A fix is a title and a set of range
edits in project files. pz offers one only when the edit is total; otherwise the error carries none. A fix
applies to every file it names or to none.

## Prerequisites

- A project that reports an error with a fix. The cases that have one are listed under
  [Which errors have fixes](#which-errors-have-fixes).

## Steps

1. **List the fixes.** `pz validate` prints each error's first fix under it; `--show-fixes` lists them all:

   ```console
   $ pz validate --show-fixes
   error PZ0341: source 'raw.customers' declares read options in connections.yml AND at its source() call site.
    --> pipelines/orders_enriched.sql:7:9
     |
   7 | join {{ source('raw', 'customers', format: 'csv') }} as c
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
     = hint: declare in one place: drop the kwargs, or drop the `read:` block
     = fix: keep the `read:` block, drop the call's options
     = fix: keep the call's options, drop the `read:` block
   ```

   This is the `sample` template with `format: 'csv'` added to the `source('raw', 'customers')` call, which
   `connections.yml` already declares. `pz validate` exits `2`; `pz compile --show-fixes` does the same.

   A fix that needs no choice, where the error offers exactly one fix and that fix is one edit, is marked
   `(pz validate --fix applies it)`.

2. **Apply one.** Choose where you work:

   - **From the terminal**, `pz validate --fix` applies every fix that needs no choice, validates again
     (fixing one error can reveal the next), and prints what it changed. An error that offers a choice,
     like the `PZ0341` above, is left for you:

     ```console
     $ pz validate --fix
     fixed project.yml:13:3: Rename `thread` to `threads` (PZ0120)
     error PZ0341: source 'raw.customers' declares read options in connections.yml AND at its source() call site.
      --> pipelines/orders_enriched.sql:7:9
     ...
     ```

     The edits of one round are written together, to every file or none.

   - **In an editor** connected to [`pz lsp`](/how-to/set-up-your-editor/), use the quick fix on the
     diagnostic. It is offered only while the buffer is the text pz analysed; save first if you have edited.
   - **Through an AI agent**, call `pz_apply_fix`. Name the diagnostic by its `fingerprint`, or by `code`
     with the `file` and `line` it was reported at. `fix_index` (default 0) picks among the diagnostic's
     `fixes[]`. The tool reloads and compiles the project for every call, applies the edits, then
     self-verifies like the other authoring tools and returns the `fix` title, the `code` and the `files` it
     changed.
   - **By hand**: `pz validate --json` carries the error's `fingerprint` (here `fp1:82a82e112c8005b4`), its `location` and `related` ranges, `params`, and each fix's range edits (`fixes[].edits`, each with a `file`, a
     `range` of start and end line and column, and the `newText` that replaces it; an edit with no `range`
     creates the file), so a script can apply them. For the first fix above, the edit is
     `{"file":"pipelines/orders_enriched.sql","range":{"start":{"line":7,"col":34},"end":{"line":7,"col":49}},"newText":""}`.

3. **Re-run** `pz validate`. The error should be gone.

## When a fix is refused

`pz_apply_fix` refuses with `PZ0614` and writes nothing when:

- no diagnostic with a fix matches what you named, because the project no longer reports it or it has no fix;
- several diagnostics match: add `file` and `line` to pick one;
- `fix_index` is out of range;
- an edit lies outside the project directory;
- the files no longer hold what the diagnostic saw: an edit's range is outside the text, two edits overlap,
  a file to create already exists, or a file changed while the fix was being applied.

Run `pz_validate` again and apply the fix of the diagnostic it reports now.

## Which errors have fixes

- A `source()` or `sink()` call split across lines.
- A key or keyword argument one edit away from a name pz owns (a misspelt option).
- An entity side declared on both surfaces (`PZ0341`), in either direction: keep it in the call, or keep it in `connections.yml`.
- An incremental dataset feeding `strategy: append` (`PZ0214`): accept duplicates, or switch to merge when the output declares its keys.
- A source read by several pipelines (`PZ0349`): read it once in a new `pipelines/stg_*.sql` and `ref()` it.

## Related

- [Validation and errors](/concepts/validation-and-errors/): the members a diagnostic can carry.
- [MCP contract](/reference/mcp-contract/): the `pz_apply_fix` tool.
- [Use pz with an AI agent](/how-to/use-with-an-ai-agent/).
- [Format a project](/how-to/format-a-project/): `pz fmt`, for key order rather than errors.
