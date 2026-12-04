---
name: speckit-atlas
description: Use when working on a Spec Kit repository (a `specs/` folder with spec.md, plan.md, tasks.md): writing, editing, implementing or reviewing a spec, ticking tasks in tasks.md, updating a spec's Status line, asking which spec covers or touches a file, checking how specs relate, or checking spec status. Gives the rules for the SpecKit Atlas MCP tools and the speckit-atlas CLI.
---

# SpecKit Atlas

Atlas reads the repository's `specs/` and answers from what is there. It is read-only: it never
changes a file. Use its answers instead of guessing from folder names or grep.

## Which tool, when

- **Before you change code (designer or implementer):** call `atlas_specs_for_file` on each file
  you are about to change. It names the specs that reference the file, so you read the right spec
  and do not break a promise another spec made. An exact-file match beats a folder match.
- **When you review a spec:** call `atlas_spec_relationships` for it. Trust only the edges that
  are facts:
  - `link` (definitive) and `slug-mention` (strong): evidence.
  - `shared-entity` (medium): a hint to go and look, not proof.
  - `bare-number` (risky): off by default; never evidence.
- **Project overview:** `atlas_status_summary` (status across specs), `atlas_orphans` (specs
  nothing links to), `atlas_graph` (the whole graph), `atlas_check` (the checks below).

## The status model

Every spec has a `**Status**:` line: `Draft`, `In progress`, `Held`, `Implemented` or `Completed`.

- The session that works a spec's tasks keeps that line current, **in the same commit that ticks
  tasks**. It derives the word from `tasks.md`: nothing ticked is `Draft`, some ticked is
  `In progress`, every open task `[HELD]` is `Held`, every task ticked is `Implemented`.
- That session **never writes `Completed`**.
- `Completed (YYYY-MM-DD)` is set only by the lead, after reviewing and accepting the spec: it is
  merged, and any live checks the spec asks for have passed.

## Checks

- Check: `speckit-atlas check --rule all` (exit 1 on a violation).
- Fix: `speckit-atlas fix-status | git apply`. Atlas only prints the diff and never writes; you
  apply it.
- No CLI installed: `npx -y -p @cosmic-chimps/speckit-atlas@0.1.3 speckit-atlas check --rule all` does
  the same.
- The commands `/atlas-check` and `/atlas-fix-status` run these for you.
