### Added

- **Claude Code plugin**: this repository is now a Claude Code plugin marketplace. Run
  `/plugin marketplace add Cosmic-Chimps/speckit-atlas` and
  `/plugin install speckit-atlas@cosmic-chimps` once and every Claude Code session gets the Atlas
  MCP server (rooted at the folder you start Claude Code in), a `speckit-atlas` skill with the usage
  rules (which tool to call before changing a file or reviewing a spec, which relationships to
  trust, who may write which status), and two slash commands: `/atlas-check` and
  `/atlas-fix-status`. It replaces `claude mcp add` and the rules you copied into each repository's
  `CLAUDE.md`. The server runs through `npx` pinned to the plugin's version, so the first start
  downloads the package. See [Claude Code plugin](https://cosmic-chimps.github.io/speckit-atlas/agents/claude-code-plugin/).
- **Claude Code plugin: status hook**: when Claude edits a spec's `tasks.md` or its spec file (`spec.md` or `<name>.spec.md`), the plugin
  warns, to you and to Claude, if that spec's `**Status**:` line no longer matches its tasks, and
  names the `speckit-atlas fix-status` command that prints the fix. It needs the `speckit-atlas`
  command line installed globally and does nothing without it, never blocks an edit and never writes
  a file.
