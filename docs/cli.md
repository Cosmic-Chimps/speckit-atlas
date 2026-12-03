# The command line

`speckit-atlas` answers questions about your specs from a terminal or a CI job, with no editor.
It reads the repository, builds the same graph the [map](./map.md) shows, and prints the answer. It
never writes to the repository and makes no network calls.

[Install](./install.md) it with `npm i -g @cosmic-chimps/speckit-atlas`.

## Commands

```bash
speckit-atlas graph --root .                    # the whole graph (JSON envelope)
speckit-atlas spec 001-foo --root .             # a spec's dependsOn / dependedOnBy
speckit-atlas specs-for-file src/foo.ts         # which specs reference a source file
speckit-atlas status --root . --format text     # implementation-status summary
speckit-atlas orphans --root .                  # isolated specs
speckit-atlas check --rule no-orphans           # exit 1 if any spec is orphaned (CI gate)
```

| Command                     | What it answers                                             |
| --------------------------- | ----------------------------------------------------------- |
| `graph`                     | The whole graph: all projects, or one with `--project`.     |
| `spec <spec-id>`            | What a spec depends on and what depends on it.              |
| `specs-for-file <path>`     | Which specs reference a source file (reverse traceability). |
| `status`                    | An implementation-status and completeness summary.          |
| `orphans`                   | Specs with no relationships.                                |
| `check [--rule no-orphans]` | Evaluates a rule and exits 1 on failure.                    |

## Options

| Option                | Meaning                                             |
| --------------------- | --------------------------------------------------- |
| `--root <dir>`        | The workspace root. Default: the current directory. |
| `--project <id>`      | Scope the answer to one project.                    |
| `--format json\|text` | The output format. Default: `json`.                 |
| `--rule <name>`       | The rule for `check`. Default: `no-orphans`.        |

Heuristic flags choose which [kinds of relationship](./relationships.md#the-relationship-kinds)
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
[How relationships are detected](./relationships.md#the-relationship-kinds).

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

- `spec` and `specs-for-file` show only the warnings that concern the spec or file you asked
  about, plus warnings that belong to no spec in particular.
- `status` groups specs by the leading word of their status. Each spec's row keeps its full status
  line.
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
```

It exits 1, and lists the violating specs, when any spec has no relationships. It exits 0 when
none does. The only rule is `no-orphans`. A rule name it does not know is a usage error: it prints
`Unknown rule "<name>". Known rules: no-orphans` to stderr and exits 2, so a typo in a CI job fails
instead of passing. Other usage errors, such as a missing `<spec-id>` or `<path>`, also exit 2.
Nothing else produces a non-zero exit.
