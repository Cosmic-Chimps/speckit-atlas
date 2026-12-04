# SpecKit Atlas

SpecKit Atlas reads a [GitHub Spec Kit](https://github.com/github/spec-kit) repository and
shows how its specs relate to each other (dependencies, cross-references and shared data-model
entities) next to how far each one is implemented. It is a companion to `speckit-companion`, not
a replacement for it, and it gives you the full picture on a plain Spec Kit repository without
any extra metadata.

## Three ways to use it

- **A map in VS Code.** The extension draws your specs as a graph you can filter, search and
  focus on one spec at a time. See [The map](./editor/map.md).
- **A command line.** `speckit-atlas` answers the same questions from a terminal or a CI job:
  what depends on this spec, which specs are orphaned, what is the status across the project.
  See [The command line](./agents/cli.md).
- **An MCP server for AI agents.** `speckit-atlas-mcp` gives an agent the same answers as tools,
  so it can reason about your specs from the repository instead of from whatever you paste into
  the chat. See [The MCP server](./agents/mcp.md).

All three read the same model and agree with each other. How an edge between two specs gets
drawn, and how much to trust it, is explained in
[How relationships are detected](./editor/relationships.md). How a spec's `**Status**:` line is
checked against its tasks is explained in [Spec status](./editor/spec-status.md).

## What you can rely on

- **Read-only.** Atlas never creates, changes, moves or deletes a file in your workspace.
- **Offline.** No network calls and no remote assets. The map's page runs under a strict
  content-security policy, and the MCP server talks over stdio only.
- **No telemetry.** None, ever.
- **Light.** The extension activates lazily, only in a workspace that looks like a Spec Kit
  repository (it contains `.specify/` or `specs/*/spec.md`).
- **Forgiving.** A missing, partial or malformed spec becomes a warning next to the rest of the
  results, not a crash.

## Next

[Install](./install.md) the extension, the npm package, or both. Every command and setting the
extension adds is listed in [Settings and commands](./reference/settings.md).
