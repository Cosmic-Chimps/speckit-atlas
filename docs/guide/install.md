# Install

SpecKit Atlas comes in two parts. Install either one or both.

## The VS Code extension

Install **SpecKit Atlas** from the
[Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=CosmicChimps.speckit-atlas),
or search for it in the editor's Extensions view.

- It needs **VS Code 1.101 or newer**.
- It activates on its own in a workspace that contains `.specify/` or `specs/*/spec.md`. Nothing
  runs in other workspaces.
- Once installed, in-editor AI agents can find the Atlas tools without any setup. See
  [The MCP server](./agents/mcp.md).

Then open the Command Palette and run **SpecKit Atlas: Open Map**. The tour is on
[The map](./editor/map.md).

## The npm package

The command line and the MCP server work without the editor, for terminals, CI and agents such as
Claude Code, Cursor or Claude Desktop.

```bash
npm i -g @cosmic-chimps/speckit-atlas
```

This installs two commands, `speckit-atlas` and `speckit-atlas-mcp`. It needs Node 18 or newer and
has no runtime dependencies.

To run the MCP server without a global install, pinned to a version:

```bash
npx -y -p @cosmic-chimps/speckit-atlas@<version> speckit-atlas-mcp --root .
```

Replace `<version>` with the release you want.

## Which do I need?

| You want to                                                | Use                                               |
| ---------------------------------------------------------- | ------------------------------------------------- |
| See the map                                                | The extension                                     |
| Let VS Code's built-in agent query your specs              | The extension (nothing else)                      |
| Let Claude Code, Cursor or Claude Desktop query your specs | The npm package, or the extension's setup command |
| Gate CI on the spec graph                                  | The npm package                                   |
| Use an editor older than VS Code 1.101                     | The npm package                                   |

The extension's own command for connecting other agents, **SpecKit Atlas: Set up MCP for your
agent**, is described on [The MCP server](./agents/mcp.md).
