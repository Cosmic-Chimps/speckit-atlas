# @cosmic-chimps/speckit-atlas

Headless queries over the relationship graph of a [GitHub Spec Kit](https://github.com/github/spec-kit)
repository (dependencies, cross-references, shared entities, implementation status), for AI agents
and CI. Ships two commands: a CLI (`speckit-atlas`) and a local MCP server (`speckit-atlas-mcp`).

## Install

```bash
npm i -g @cosmic-chimps/speckit-atlas
```

Requires Node 18 or newer. No runtime dependencies.

## CLI

```bash
speckit-atlas graph --root .                    # the whole graph (JSON envelope)
speckit-atlas spec 001-foo --root .             # a spec's dependsOn / dependedOnBy
speckit-atlas specs-for-file src/foo.ts         # which specs reference a source file
speckit-atlas status --root . --format text     # implementation-status summary
speckit-atlas orphans --root .                  # isolated specs
speckit-atlas check --rule no-orphans           # exit 1 if any spec is orphaned (CI gate)
```

- `--root <dir>` is the workspace root (default: current directory); `--project <id>` scopes to one project.
- Output is JSON by default; `--format text` gives a human-readable form.
- `--bare-numbers` is **opt-in**: it adds the risky tier that links specs mentioning a bare feature number.

## MCP server

Claude Code:

```bash
claude mcp add -s user speckit-atlas -- speckit-atlas-mcp --root .
```

Without a global install, pinned to this version:

```bash
npx -y -p @cosmic-chimps/speckit-atlas@{{VERSION}} speckit-atlas-mcp --root .
```

Tools: `atlas_graph`, `atlas_spec_relationships`, `atlas_specs_for_file`, `atlas_status_summary`,
`atlas_orphans`, `atlas_check`.

## Guarantees

Read-only (never writes to your repository), offline (no network), and no telemetry.

## License

MIT
