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
