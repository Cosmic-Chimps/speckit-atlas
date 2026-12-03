# Release notes: one file per change

Every change that a person who uses SpecKit Atlas would notice adds **one file here**, in the same
branch as the change. Nobody edits `CHANGELOG.md` for a change: it holds only released sections and
never has an Unreleased section. When a release is made, `tools/release.sh prepare X.Y.Z` gathers
every file here into one `## [X.Y.Z] - YYYY-MM-DD` section of `CHANGELOG.md` and deletes the files.
This README is never gathered.

Because two branches never edit the same file, merging or rebasing a branch after a release can't put
its notes inside the released section, which a shared "Unreleased" heading allowed without a conflict.

## The file

- **One fragment per branch**, named `changelog.d/<name>.md`. The name is lowercase letters, digits,
  dots and dashes, then `.md`. Use the branch or feature name: `015-export-graph.md`,
  `fix-cli-stdin.md`.
- Content: one or more of these subsections, and nothing else (no title, no text outside a
  subsection): `### Added`, `### Changed`, `### Fixed`, `### Security`, `### Upgrade`.
- Each subsection is `- ` bullets. A bullet may continue on following lines indented by two spaces.
  A blank line after the `###` heading is fine (and is what `prettier` writes).
- Write for the people who use Atlas: the **VS Code extension** (the map, the controls, the commands)
  and the **npm CLI and MCP server** (`speckit-atlas`, `speckit-atlas-mcp`). Plain words, what changed
  for them and why it matters, not which files you touched. Name the command, setting or flag in
  backticks. Say which surface a change is for ("CLI and MCP:", "Extension:") when it isn't both.
- `Upgrade` is only for what an upgrade needs beyond updating the extension or running
  `npm i -g @cosmic-chimps/speckit-atlas`, such as a changed setting or flag.
- A change that fixes or answers a GitHub issue names it in its bullet as `(GitHub issue #N)`, or
  `(GitHub issues #N and #M)` for several. The release closes each named issue with a "Fixed in
  vX.Y.Z" comment (`tools/release.sh issues`). Only those two phrases count: a bare `#12` is not an
  issue.

```markdown
### Added

- **Export the graph as an image** (GitHub issue #12): the map has a new **Export** button in the
  controls. Continuation lines are indented by two spaces.

### Upgrade

- Anything to do after updating.
```

## The release

The release gathers one subsection per kind, in the order Added, Changed, Fixed, Security, Upgrade.
Inside a kind, bullets follow the file names in alphabetical order, then their order in the file. The
release workflow (Actions, Release, Run workflow) gathers the files and commits their deletion with the
new section, the version bump and nothing else (`tools/release.sh commit X.Y.Z`), so the next release
never gathers them again. A release with no fragments is refused.

## Checks

`tools/release.sh check` (run by CI) fails on a bad file name, an empty file, a heading that isn't
one of the five kinds, text outside a subsection, or an Unreleased section in `CHANGELOG.md`. It never
looks at the headings of released sections. `tools/release.sh unreleased` prints what the next release
would say. `tools/changelog-test.sh` tests these commands.
