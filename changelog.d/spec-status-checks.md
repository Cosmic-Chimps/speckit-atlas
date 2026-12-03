### Added

- **Spec status checks** (CLI and MCP): `check --rule` now takes `status-present`,
  `status-matches-tasks`, `unique-numbers` and `has-tasks`, a comma-separated list, or `all` (every
  rule except `no-orphans`). Atlas derives the status each spec's `tasks.md` implies (`Draft`,
  `In progress`, `Held` for open tasks all marked `[HELD]`, `Implemented`) and reports each spec
  whose `**Status**:` line disagrees, with the status it expects. Legacy words (`Done`, `Shipped`,
  `Complete`) are read as `Completed` and reported as such. The result gains a `details` list, and
  a multi-rule run adds per-rule `results`. See the new "Spec status" page.
- **`speckit-atlas fix-status [spec-id ...]`** (CLI only): prints a unified diff that makes Status
  lines match `tasks.md`. Atlas never writes a file: you apply the diff with
  `speckit-atlas fix-status | git apply` from the repository root. It never writes `Completed` and
  never changes a `Completed` spec; it reports those on stderr instead.
- Specs in a `<name>.spec.md` file (made by some companion tools) are now read: Atlas used to miss
  their title and Status when a folder had no `spec.md`. With several `*.spec.md` files and no
  `spec.md`, it uses none and warns (`ambiguous-spec-file`). Spec nodes carry a `specFile` path.
- A status written inline in the spec's header, on a line that also holds other metadata (for
  example `**Created**: 2026-11-26 · **Status**: Draft`), is now read. It used to look like a
  missing status. The checks say "(inline status)", and `fix-status` reports a wrong one on stderr
  instead of rewriting a line that holds other metadata.

### Changed

- The `status` summary groups by the status word: `In Progress` and `in-progress` are one group
  (`In progress`), and `Done` counts as `Completed`.
