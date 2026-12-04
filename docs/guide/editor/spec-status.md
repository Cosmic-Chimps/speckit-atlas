# Spec status

Every spec has a `**Status**:` line. Atlas checks that line against the spec's `tasks.md`, so the
status you read is the status the work is in, and it can print the one-line fix when they disagree.
This page is about the [command line](../agents/cli.md); the [MCP server](../agents/mcp.md) runs the same checks
and, like the CLI, never changes a file.

## The model

A `**Status**:` line starts with one of five words, optionally followed by a note:

| Word          | Meaning                                              | Who sets it                  |
| ------------- | ---------------------------------------------------- | ---------------------------- |
| `Draft`       | Nothing is ticked yet.                               | The session, from `tasks.md` |
| `In progress` | Some tasks are ticked, some are open.                | The session, from `tasks.md` |
| `Held`        | Every open task is marked `[HELD]`.                  | The session, from `tasks.md` |
| `Implemented` | Every task is ticked.                                | The session, from `tasks.md` |
| `Completed`   | The lead accepted the spec. Needs every task ticked. | The lead only                |

Atlas also reads a status written inline in the header metadata, between the title and the first
`## ` heading, such as `**Created**: 2026-11-26 · **Status**: Draft, for review`. The value runs to the
next ` · **` or ` | **` separator, or to the end of the line. A `**Status**:` that starts its own
line wins, and text further down the spec never counts. The checks judge an inline status like any
other and say "(inline status)". `fix-status` reports an inline status that is wrong (on stderr, with no
diff) and leaves it for you to edit by hand, because that line also holds other metadata.

The note follows a separator (`—`, `–`, `-`, `(`, `,` or `;`) and is kept as written:
`Completed (2026-09-03) — 73/73 tasks` is the word `Completed` with the note
`(2026-09-03) — 73/73 tasks`. Case and spelling do not matter: `In Progress`, `in-progress` and
`In progress` are the same word.

Three older words still turn up. `Complete`, `Done` and `Shipped` are read as `Completed`, and
every check that sees one says so. Any other word (`Accepted`, `Superseded`, …) is reported as
unrecognised.

## The derivation

Atlas derives the status from the checkboxes in `tasks.md` (`- [ ]` open, `- [x]` ticked). A task
is **held** when its line contains `[HELD]`. The first rule that applies wins:

1. No tasks: unknown. Nothing is derived.
2. Every task is ticked: `Implemented`.
3. At least one task is open and every open task is held: `Held`.
4. At least one task is ticked: `In progress`.
5. Otherwise: `Draft`.

`Completed` is never derived. It is valid only when every task is ticked, and only the lead writes
it.

## The rules

Run them with [`speckit-atlas check`](../agents/cli.md#use-it-in-ci), or the `atlas_check` MCP tool.
`--rule all` runs the four below; `no-orphans` stays separate because being unlinked is often fine.

| Rule                   | A spec fails when                                                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `status-present`       | It has no spec file, or its spec file has no `**Status**:` line.                                                                                |
| `status-matches-tasks` | Its status word disagrees with the derived one (details below). Specs with no tasks are skipped here; `has-tasks` covers them.                  |
| `unique-numbers`       | Another folder in the same project has the same feature number. Each colliding folder is reported and names the others.                         |
| `has-tasks`            | Its status is past `Draft` (`In progress`, `Held`, `Implemented`, `Completed` or a legacy word) but it has no `tasks.md`, or one with no tasks. |

For `status-matches-tasks`:

- Every task ticked, but the status is `Draft`, `In progress`, `Held` or missing: expected
  `Implemented` (or `Completed` once the lead accepts it).
- `Implemented` or `Completed` with open tasks: expected the derived status.
- `Held` while an open task is not `[HELD]`, `Draft` with ticked tasks, `In progress` with none
  ticked, a missing status, or an unrecognised word: expected the derived status.
- `Completed` or `Implemented` with every task ticked is fine.
- A legacy word with every task ticked is not wrong about the tasks, but it is reported, with
  the expected status `Completed`: "legacy word 'Done' read as Completed; the lead should write
  Completed".

Each violation reads `<spec-id>: <what is wrong>; expected <Status>`. The JSON result also has a
`details` list with `rule`, `specId`, `message`, `expected` and `current` for each one. Pass
several rules as a comma-separated list, or `all`. A name that is not a rule is a usage error, so a
typo in a CI job fails instead of passing.

```bash
speckit-atlas check --rule all --format text
speckit-atlas check --rule status-present,has-tasks
```

## Fixing a status: `fix-status`

```bash
speckit-atlas fix-status                          # a diff for every spec that needs one
speckit-atlas fix-status 014-view-graph-json      # only these specs
speckit-atlas fix-status | git apply              # apply it, from the repository root
```

**Atlas never writes a file.** `fix-status` only reads your specs and prints a unified diff on
standard output. You apply it, for example with `git apply`, and it stays a normal change under
version control that you can review, commit or revert. It is CLI-only: neither the MCP server nor
the extension has a way to change a spec.

- **Stdout is only the diff**, with paths relative to `--root` (default: the current directory) and
  the `a/` and `b/` prefixes `git apply` expects. When nothing needs fixing, it prints nothing and
  exits 0. The summary, and everything Atlas will not change, goes to stderr. Run it from the
  repository root, or pass `--root`, so the paths match.
- The new status is the derived one. It changes only the `**Status**:` line: it keeps the line's
  indentation and a trailing hard break, and keeps your note only when the word stays the same
  (`In Progress — wiring up` becomes `In progress — wiring up`; `Implemented — done` with open
  tasks becomes `In progress`).
- A spec with no `**Status**:` line gets one, where Spec Kit's template puts it: after
  `**Created**:`, else after `**Feature Branch**:`, else first under the title.
- It preserves CRLF line endings and a missing final newline, and works for both `spec.md` and
  `<name>.spec.md` files.
- It **never writes `Completed`** and **never changes a spec that is `Completed`** (or says `Done`,
  `Complete` or `Shipped`). Those are reported on stderr instead, for example "Completed but 3 tasks
  are open — for the lead" or "legacy word 'Done' read as Completed; the lead should write
  Completed".
- A spec with no spec file is reported; Atlas never creates one. A spec with no tasks is left
  alone, and reported if its status is past `Draft`.
- An unknown spec id, or an option it does not know, exits 2.

`git apply` warns about trailing whitespace on lines that keep a markdown hard break. That is
expected, and the diff still applies.

## Which file is the spec?

Atlas reads `spec.md` in each feature folder. When a folder has none, it reads the single
`*.spec.md` file in it (some companion tools create `<name>.spec.md`). With several `*.spec.md`
files and no `spec.md`, it uses none and adds an `ambiguous-spec-file` warning for that folder.
