# Settings and commands

Everything the extension adds to the editor, in one place: its commands, its one setting, the
view in the activity bar, and the MCP server it offers to in-editor agents. Everything is named
under `speckitAtlas`, so nothing collides with other extensions, including `speckit-companion`.

## Commands

Open the Command Palette (`⇧⌘P` on macOS, `Ctrl+Shift+P` elsewhere) and type the title.

| Command                                      | What it does                                                                              |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **SpecKit Atlas: Open Map**                  | Opens the [map](../editor/map.md), or brings it to the front if it is already open.       |
| **SpecKit Atlas: Refresh**                   | Scans the workspace again and redraws the map and its controls.                           |
| **SpecKit Atlas: Show Specs for File**       | Lists the specs that reference a source file. See below.                                  |
| **SpecKit Atlas: View Graph JSON**           | Opens the graph the map is built from as JSON in a new editor tab.                        |
| **SpecKit Atlas: Set up MCP for your agent** | Generates the MCP registration for Claude Code, Cursor, Claude Desktop or another client. |

The command ids, for keybindings and tasks, are `speckitAtlas.openMap`, `speckitAtlas.refresh`,
`speckitAtlas.showSpecsForFile`, `speckitAtlas.viewGraphJson` and `speckitAtlas.setupMcpClient`.

The map keeps itself up to date as specs change, so you rarely need **Refresh**. It is for when
you want a clean scan.

### Show Specs for File

Answers "which specs mention this file". It works on the file in the active editor, or on the
file you right-clicked. Besides the Command Palette, it is on:

- the right-click menu of an editor tab,
- the right-click menu of a file in the Explorer, and
- the editor title bar, for any file on disk.

It needs a file that is inside a Spec Kit project. With one match it goes straight to the choice
of **Open spec** or **Reveal + focus on map**; with several it asks which spec first. How the
match is made is on [The map](../editor/map.md#from-a-file-back-to-its-specs).

### View Graph JSON

Opens a new, untitled tab with the same versioned JSON that `speckit-atlas graph` prints, for the
project selected in the map's controls, or for all projects when none is selected. It writes no
file. See [The command line](../agents/cli.md#output) for the shape of the envelope.

### Set up MCP for your agent

Asks which workspace folder (when there are several) and which client, copies the registration
to the clipboard and opens a new, untitled tab with the full instructions: the registration for
the extension's own bundled server, and an alternative for the npm-installed `speckit-atlas-mcp`.
It writes nothing: you apply the registration yourself. The steps for each client are on
[The MCP server](../agents/mcp.md#claude-code-cursor-claude-desktop-and-other-agents).

## Settings

Open **Settings** and search for "SpecKit Atlas", or edit `settings.json`.

| Setting                         | Values                           | Default |
| ------------------------------- | -------------------------------- | ------- |
| `speckitAtlas.diff.attribution` | `auto`, `branch`, `range`, `off` | `auto`  |

`speckitAtlas.diff.attribution` decides which version-control changes count as "what fulfilled a
spec" for the detail panel's before and after diff. It only reads local Git history.

| Value    | Behaviour                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------ |
| `auto`   | Prefer the base of the branch named after the spec. Fall back to the commits since the spec was added. |
| `branch` | Only the base of the branch named after the spec, with no fallback.                                    |
| `range`  | Only the commits since the spec's folder was added.                                                    |
| `off`    | Turn off the spec-level changeset. **Open changes** on a single file still works.                      |

```json
{
  "speckitAtlas.diff.attribution": "range"
}
```

How the attribution works, and what happens outside a Git repository, is on
[The map](../editor/map.md#how-changes-are-attributed-to-a-spec).

Everything else that changes what the map shows, such as the relationship toggles, the filters,
the project selector, **Focus on selection** and **Reset layout**, is in the map's own controls,
not in the settings. See [The map](../editor/map.md#the-controls).

## The view

SpecKit Atlas adds one icon to the activity bar. Its **Controls** view holds the legend, the
relationship toggles, the filters, the project selector and the list of specs.

## The MCP server in the editor

The extension offers its bundled MCP server to the editor's own list of MCP servers, which is
what lets VS Code's built-in agent find the Atlas tools with no setup. There is one server for
each workspace folder, named **SpecKit Atlas — `<folder>`**, and it reads only that folder. Which
tools it offers is on [The MCP server](../agents/mcp.md#the-tools). This needs VS Code 1.101 or
newer.

## When the extension is active

It starts by itself, and only in a workspace that contains a `.specify/` folder or a
`specs/*/spec.md` file. In any other workspace it does nothing.

## What it stores

The arrangement and zoom of the map are kept in the editor's own workspace storage, under the key
`speckitAtlas.mapLayout`, never in a file in your repository. **Reset layout** clears them.
