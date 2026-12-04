# SpecKit Atlas

SpecKit Atlas reads a [GitHub Spec Kit](https://github.com/github/spec-kit) repository and shows
how its specs relate to each other (dependencies, cross-references and shared data-model
entities) next to how far each one is implemented. It is a companion to `speckit-companion`, not a
replacement for it, and it gives you the full picture on a plain Spec Kit repository without any
extra metadata.

## What it does

- **A map of your specs.** Every spec is a node and every relationship a line. Filter, search,
  focus on one spec and its neighbours, and open a spec or the source files that fulfil it. The
  map updates as specs change and remembers how you arranged it.
- **Relationships under any numbering scheme.** Links and mentions between specs are found whether
  your folders are numbered in sequence, by timestamp, or not at all. Each line carries a
  confidence level, so you can tell a fact from a guess, and each kind can be switched off.
- **Spec status and changes.** Check each spec's `**Status**:` line against its `tasks.md`, see the
  before and after diff of what changed to fulfil a spec, and find which specs reference a source
  file.
- **A command line.** `speckit-atlas` answers the same questions from a terminal or a CI job,
  with a `check` command that gates a pipeline.
- **An MCP server for AI agents.** VS Code's built-in agent finds the tools as soon as the
  extension is installed. Claude Code, Cursor and Claude Desktop connect with a registration the
  extension generates for you.

## Install

Install **SpecKit Atlas** from the
[Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=CosmicChimps.speckit-atlas)
or Open VSX, or search for it in the editor's Extensions view. It activates by itself in a
workspace that contains `.specify/` or `specs/*/spec.md`, then run **SpecKit Atlas: Open Map** from
the Command Palette.

For the command line and the MCP server without the editor (terminals, CI, Claude Code, Cursor,
Claude Desktop):

```bash
npm i -g @cosmic-chimps/speckit-atlas   # installs `speckit-atlas` and `speckit-atlas-mcp`
```

For Claude Code, one plugin adds the MCP server, a skill with the usage rules and two slash
commands (`/atlas-check`, `/atlas-fix-status`):

```text
/plugin marketplace add Cosmic-Chimps/speckit-atlas
/plugin install speckit-atlas@cosmic-chimps
```

## Documentation

Everything is at <https://cosmic-chimps.github.io/speckit-atlas/>:

- [Install](https://cosmic-chimps.github.io/speckit-atlas/install/)
- [The map](https://cosmic-chimps.github.io/speckit-atlas/editor/map/)
- [How relationships are detected](https://cosmic-chimps.github.io/speckit-atlas/editor/relationships/)
- [Spec status](https://cosmic-chimps.github.io/speckit-atlas/editor/spec-status/)
- [The command line](https://cosmic-chimps.github.io/speckit-atlas/agents/cli/)
- [The MCP server](https://cosmic-chimps.github.io/speckit-atlas/agents/mcp/), including how to
  connect Claude Code, Cursor and Claude Desktop
- [Claude Code plugin](https://cosmic-chimps.github.io/speckit-atlas/agents/claude-code-plugin/)
- [Settings and commands](https://cosmic-chimps.github.io/speckit-atlas/reference/settings/)
- [Release notes](https://cosmic-chimps.github.io/speckit-atlas/release-notes/)

## Privacy

SpecKit Atlas is read-only: it never creates, changes or deletes a file in your workspace. It
works offline, loads nothing from the network, and has no telemetry.

## Contributing

Architecture, how to build and test, and how to release are in [`docs/dev/`](./docs/dev). The
documentation is written as described in [`docs/README.md`](./docs/README.md).

## Minimum editor version

VS Code `^1.101.0` (tested against this floor and `stable` in CI).

## License

MIT. See the `LICENSE` file in this repository.
