---
title: "Apply a fix from a diagnostic"
description: "How to list and apply the fixes pz offers for an error: pz validate --show-fixes, quick fixes in an editor, and the pz_apply_fix MCP tool."
sidebar:
  order: 27
---

This guide shows you how to apply the fix pz offers for an error. A fix is a title and a set of range
edits in project files. pz offers one only when the edit is total; otherwise the error carries none. A fix
applies to every file it names or to none.

## Prerequisites

- A project that reports an error with a fix. The cases that have one are listed under
  [Which errors have fixes](#which-errors-have-fixes).

## Steps

1. **List the fixes.** `--show-fixes` prints a `fix:` line under each error that has one:

   ```console
   $ pz validate --show-fixes
   error PZ0214: ...
     fix: Accept at-least-once delivery (duplicates: accept)
     fix: Switch to strategy: merge (the declared keys are used)
   ```

   `pz compile --show-fixes` does the same. The error text is abbreviated here; each error carries its own fix titles.

2. **Apply one.** Choose where you work:

   - **In an editor** connected to [`pz lsp`](/how-to/set-up-your-editor/), use the quick fix on the
     diagnostic. It is offered only while the buffer is the text pz analysed; save first if you have edited.
   - **Through an AI agent**, call `pz_apply_fix`. Name the diagnostic by its `fingerprint`, or by `code`
     with the `file` and `line` it was reported at. `fix_index` (default 0) picks among the diagnostic's
     `fixes[]`. The tool reloads and compiles the project for every call, applies the edits, then
     self-verifies like the other authoring tools and returns the `fix` title, the `code` and the `files` it
     changed.
   - **By hand**: `pz validate --json` carries each fix's range edits (`fixes[].edits`, each with a `file`, a
     `range` of start and end line and column, and the `newText` that replaces it; an edit with no `range`
     creates the file), so a script can apply them.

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
