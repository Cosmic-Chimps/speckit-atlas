# The command line

`speckit-atlas` answers questions about your specs from a terminal or a CI job, with no editor.
It reads the repository, builds the same graph the [map](../editor/map.md) shows, and prints the answer. It
never writes to the repository and makes no network calls.

[Install](../install.md) it with `npm i -g @cosmic-chimps/speckit-atlas`.

## Commands

```bash
speckit-atlas graph --root .                    # the whole graph (JSON envelope)
speckit-atlas spec 001-foo --root .             # a spec's dependsOn / dependedOnBy
speckit-atlas specs-for-file src/foo.ts         # which specs reference a source file
speckit-atlas status --root . --format text     # implementation-status summary
speckit-atlas orphans --root .                  # isolated specs
speckit-atlas check --rule no-orphans           # exit 1 if any spec is orphaned (CI gate)
speckit-atlas check --rule all                  # the status rules (see Spec status)
speckit-atlas fix-status | git apply            # fix Status lines; Atlas prints a diff, you apply it
```

| Command                    | What it answers                                                                              |
| -------------------------- | -------------------------------------------------------------------------------------------- |
| `graph`                    | The whole graph: all projects, or one with `--project`.                                      |
| `spec <spec-id>`           | What a spec depends on and what depends on it.                                               |
| `specs-for-file <path>`    | Which specs reference a source file (reverse traceability).                                  |
| `status`                   | An implementation-status and completeness summary.                                           |
| `orphans`                  | Specs with no relationships.                                                                 |
| `check [--rule <rules>]`   | Evaluates one or more rules and exits 1 on failure.                                          |
| `fix-status [spec-id ...]` | Prints a diff that makes Status lines match `tasks.md`. It never writes; you apply the diff. |

## Options

| Option                | Meaning                                             |
| --------------------- | --------------------------------------------------- |
| `--root <dir>`        | The workspace root. Default: the current directory. |
| `--project <id>`      | Scope the answer to one project.                    |
| `--format json\|text` | The output format. Default: `json`.                 |
| `--rule <rules>`      | The rule(s) for `check`. Default: `no-orphans`.     |

Heuristic flags choose which [kinds of relationship](../editor/relationships.md#the-relationship-kinds)
count:

| Flag                   | Effect                                                             |
| ---------------------- | ------------------------------------------------------------------ |
| `--no-slug-mentions`   | Leave out slug-mention lines (on by default).                      |
| `--no-shared-entities` | Leave out shared-entity lines (on by default).                     |
| `--bare-numbers`       | Turn on the risky bare-number tier. It is **off** by default here. |
| `--no-spec-to-code`    | Leave out the spec → code layer (on by default).                   |
| `--spec-to-code`       | Accepted for compatibility. It does nothing: the layer is on.      |

`--no-spec-to-code` removes the source-file references from every spec, so `specs-for-file` finds
no matches with it. For compatibility, `--slug-mentions`, `--shared-entities` and `--spec-to-code`
are also accepted; they are already on, so they change nothing.

Links are always on. `--bare-numbers` is opt-in on the command line and in the MCP server, but
on by default on the map. The reason is on
[How relationships are detected](../editor/relationships.md#the-relationship-kinds).

## Output

JSON is the default and is the contract. Every answer is one envelope:

```json
{ "schemaVersion": 1, "kind": "graph", "data": {}, "warnings": [] }
```

`kind` is one of `graph`, `spec`, `file`, `status`, `orphans` or `check`. The output is
deterministic: the same command on an unchanged repository prints the same bytes, so you can diff
it or assert on it in CI. `--format text` prints a human-readable form instead, for example:

```text
# specs for src/core/graph/parseFeature.ts (N exact)
  002-spec-graph-model      [done]  (exact)
```

A few details:

- Atlas reads each feature's `spec.md`; when a folder has none it reads its single `*.spec.md`
  file, and warns (`ambiguous-spec-file`) when there are several.
- `spec` and `specs-for-file` show only the warnings that concern the spec or file you asked
  about, plus warnings that belong to no spec in particular.
- `status` groups specs by the status word: `In Progress`, `in-progress` and `In progress` are one
  group, and `Done` counts as `Completed`. A word Atlas does not know groups by its own leading
  word. Each spec's row keeps its full status line.
- `specs-for-file` matches the exact file first and falls back to specs that name the file's
  folder only when no spec names the file. Each match is labelled `exact` or `folder`. Give the
  path relative to the workspace root.
- An unknown spec id is a normal answer with `found: false`, and the exit code is 0. So is a file
  that no spec references: an empty list of matches.
- In a directory that is not a Spec Kit repository, you get an empty but valid envelope.
- Malformed input gives a partial answer with `warnings`, never a stack trace.

## Use it in CI

`check` is the one command whose exit code means something:

```bash
speckit-atlas check --rule no-orphans
speckit-atlas check --rule all
speckit-atlas check --rule status-present,has-tasks
```

It exits 1, and lists the violating specs, when a rule fails. It exits 0 when none does. The rules:

| Rule                   | Fails when                                                       |
| ---------------------- | ---------------------------------------------------------------- |
| `no-orphans`           | A spec has no relationships. This is the default.                |
| `status-present`       | A spec has no spec file or no `**Status**:` line.                |
| `status-matches-tasks` | A spec's status word disagrees with what its `tasks.md` implies. |
| `unique-numbers`       | Two folders in a project share a feature number.                 |
| `has-tasks`            | A spec past `Draft` has no `tasks.md`, or one with no tasks.     |

`--rule` takes one rule, a comma-separated list, or `all`, which runs every rule except
`no-orphans` (being unlinked is often fine). The status rules are explained on
[Spec status](../editor/spec-status.md). A rule name it does not know, anywhere in the list, is a usage
error: it prints `Unknown rule "<name>". Known rules: no-orphans, status-present,
status-matches-tasks, unique-numbers, has-tasks, all` to stderr and exits 2, so a typo in a CI job
fails instead of passing. Other usage errors, such as a missing `<spec-id>` or `<path>`, also exit 2. Nothing else produces a non-zero exit.

For one rule the result is `{ rule, ok, violations, details }`. A violation of a status rule reads
`<spec-id>: <what is wrong>; expected <Status>`; `details` repeats each one as an object with
`rule`, `specId`, `message`, `expected` and `current`. For several rules, `violations` holds all
of them with a `[rule] ` prefix, and `results` holds one result per rule.

## Fix statuses

`fix-status` prints a unified diff that makes each spec's `**Status**:` line match its `tasks.md`.
**Atlas never writes a file.** You apply the diff yourself, from the repository root:

```bash
speckit-atlas fix-status | git apply
speckit-atlas fix-status 014-view-graph-json 015-foo    # only these specs
```

Standard output carries only the diff (paths relative to `--root`), and is empty when nothing needs
fixing. The summary, and the specs Atlas will not change (`Completed` ones, and those with no spec
file), go to standard error. It never writes `Completed`. See [Spec status](../editor/spec-status.md) for
the model and every case. An unknown spec id exits 2.
