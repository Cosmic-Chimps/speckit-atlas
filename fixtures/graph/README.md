# Graph fixtures

Synthetic Spec Kit workspaces that reproduce the real signal shapes observed in the
aerosens corpus (see feature 002's spec Assumptions). They contain **no proprietary
content** — hand-crafted to exercise each heuristic.

The authoritative behavioral assertions live in the pure-core tests
(`test/core/graph*.test.ts`), which use in-memory `FeatureInput`s. These on-disk
fixtures back the editor-integration test and serve as human-readable calibration
references.

| Fixture | Shape | Expected model |
|---|---|---|
| `cross-links/` | Activatable workspace (`.specify/` + `specs/001-alpha`, `002-beta`); alpha links to beta | 2 nodes; one **definitive** edge `001-alpha → 002-beta`; alpha task-completion 1/2; beta status `Implemented (authored retroactively)` |
| `two-projects/` | Two roots (`atlas.code-workspace`) both reusing `001-x` and a shared `Report` entity | 2 independent sub-graphs; **no** cross-project edge |
| `slug-mentions/` | `001-a` mentions `002-b` ×3 in prose | strong edge weight 3 (when a sibling `002-b` exists) |
| `shared-entities/` | `001-a` data-model pins `Flight` to `db.types.ts:982` | medium edge when another feature shares the pinned `Flight` |
| `bare-numbers/` | `001-a` says "see 002 for rationale" | no edge by default; risky edge only with `bareNumbers: true` |
| `agent-noise/` (agent surfaces) | `001-a` says "see 002" (+ refs `src/a.ts`); `003-x`/`003-y` share number 003 (`003-x` refs `src/dup.ts`); `002-b`/`004-d` are unrelated; varied prose Status lines | bare-number edge only with `bareNumbers: true` via `runQuery`/CLI/MCP (default off); `ambiguous-number` warning carries `featureIds` `[003-x, 003-y]` and is shown only to queries about those specs; `status` groups by leading word |
| `messy-status/` | `**Status**: Implemented (authored retroactively)␠␠` | status extracted verbatim, trailing whitespace trimmed |
| `malformed/` | `001-thin` with no heading / broken front-matter | partial node (title = slug), no throw, warning if applicable |
| `code-references/` (feature 011) | `001-with-code` names source files in `tasks.md`/`spec.md` (backtick paths + relative links, plus bare-word / non-code / un-quoted decoys); `002-no-code` names none | `001-with-code.codeReferences` = `{src/core/graph/heuristics.ts, src/webview/map/elements.ts, src/extension/extension.ts, src/webview/protocol.ts}` (root-relative, de-duped); `002-no-code.codeReferences` = `[]` (drives the panel empty state) |
| `spec-status/` (spec status) | 20 folders covering each status/tasks mismatch: all ticked + Draft / no Status, Implemented or Completed with open tasks, Completed + done, legacy `Done`, Held (only `[HELD]` open vs a non-HELD open), `In Progress` casing + note, Implemented with no tasks.md, a duplicate number (`011-*`), a `<slug>.spec.md` folder, a CRLF spec, a spec with no final newline, a bare spec with no metadata block, an unrecognised word, a folder with no spec file, an inline header status that mismatches (`018`) and one that matches (`019`), and body prose that only looks like a status (`020`, must not be read) | drives `check` (`status-present`, `status-matches-tasks`, `unique-numbers`, `has-tasks`) and the `fix-status` diff; `.gitattributes` keeps its CRLF bytes |
| `spec-file-fallback/` | `001-plain` has `spec.md` and an ignored `other.spec.md`; `002-single` only `a-name.spec.md`; `003-ambiguous` two `*.spec.md` and no `spec.md` | `001` reads `spec.md`; `002` reads the single `*.spec.md` (title, Status, `specFile`); `003` has no spec and an `ambiguous-spec-file` warning |

Every parsing/heuristic change MUST update a fixture (or an in-memory core test) and
assert the resulting model (constitution: fixture-driven parsing).
