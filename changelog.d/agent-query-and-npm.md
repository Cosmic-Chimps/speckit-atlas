### Changed

- Agent-query noise fixes (CLI and MCP): bare-number edges are now **opt-in** (`--bare-numbers`)
  for the CLI and MCP server, so they no longer add spurious links by default. `spec` and
  `specs-for-file` return only the warnings relevant to the requested spec or file. `status`
  groups specs by the leading status word. Piped CLI output larger than 64 KB is no longer
  truncated.

### Added

- npm package `@cosmic-chimps/speckit-atlas`: installs the headless `speckit-atlas` CLI and the
  `speckit-atlas-mcp` server (`npm i -g @cosmic-chimps/speckit-atlas`). Build the tarball locally
  with `npm run pack:npm`.
