### Changed

- CLI and MCP: `check` with a rule it does not know now **fails** instead of passing. The CLI
  prints `Unknown rule "<name>". Known rules: no-orphans` to stderr and exits 2; the MCP
  `atlas_check` tool returns an error result with the same message. A typo in a CI gate can no
  longer pass silently.
- Docs: the README no longer calls "SpecKit Atlas" a placeholder name, and its release section
  now describes the Release workflow instead of manual packaging and publishing. The CLI and MCP
  docs describe the new flag, option and `check` behavior.

### Added

- CLI: `--no-spec-to-code` turns off the spec → code layer (source-file references), which was
  on with no way to disable it. With it, spec nodes carry no `codeReferences` and
  `specs-for-file` finds no matches. `--spec-to-code` is still accepted and does nothing.
- MCP: the tool option descriptions now say which relationship kinds are on by default
  (`slugMentions`, `sharedEntities`, `specToCode`) and `atlas_check` lists its known rules.
