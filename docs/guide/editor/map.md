# The map

The map is the extension's main view: every spec in your Spec Kit project as a node, and the
relationships between them as lines. It is built from the same graph the
[command line](../agents/cli.md) and the [MCP server](../agents/mcp.md) report, and it updates live as specs
change.

## Open it

Open the Command Palette and run **SpecKit Atlas: Open Map**. The map opens in the editor area.
Its controls live in the **SpecKit Atlas** view in the activity bar.

## Read the map

| What you see   | What it means                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| Node colour    | Implementation status (for example draft or implemented).                                                    |
| Node fill      | Task completion: the share of the spec's tasks that are checked off.                                         |
| Node border    | A highlighted border marks a spec with warnings.                                                             |
| Line style     | Confidence: solid for definitive and strong, dashed for medium, dotted for risky.                            |
| Line thickness | Relationship weight: thicker means stronger, or more mentions.                                               |
| Arrowhead      | An arrow marks a directed reference. No arrow means a symmetric link, which is how a shared entity is drawn. |

What each confidence level means is on [How relationships are detected](./relationships.md).

## The controls

The **SpecKit Atlas** view holds everything that changes what the map shows:

- **Relationships.** One toggle for each kind of relationship, so you can hide the ones you do
  not trust. Links are always on. See [the relationship kinds](./relationships.md#the-relationship-kinds).
- **Tier and status filters.** These dim the nodes and lines you are not interested in without
  moving anything. **Clear filters** puts everything back, and is disabled when nothing is
  filtered.
- **Project.** In a workspace with more than one Spec Kit project, pick one project or all of
  them. Relationships never cross projects.
- **Specs.** A searchable list of the specs. Selecting one highlights it on the map and shows
  how many specs relate to it.
- **Help.** A collapsible legend that explains the relationship kinds and the encodings above.
- **View: Focus on selection.** See below.
- **Reset layout.** See below.

## Select a spec

Click a node, or pick a spec in the list. Only one spec is selected at a time. A detail panel on
the right shows the spec and lets you act on it:

- **Open spec** opens the spec for viewing, read-only.
- **Files** lists the source files that fulfil the spec: the file paths named in the spec's own
  `spec.md`, `plan.md` and `tasks.md`, de-duplicated and ordered by file name. Click one to open
  it for viewing. A spec that names no source files shows an empty state. This list follows the
  **Spec → code layer** toggle, which is on by default.
- **Open changes**, beside a file, opens the editor's own before/after diff for that file.
- **See all changes** opens the editor's multi-file diff for everything attributed to the spec.

### How changes are attributed to a spec

The diffs read version control through VS Code's built-in Git extension. They are read-only and
offline: nothing is changed in the repository and nothing is fetched. Atlas decides which changes
belong to a spec in this order:

1. The base of the branch named after the spec.
2. If that branch is gone, the commits from when the spec's folder was added.
3. If neither can be found, a clear "couldn't determine" message instead of a guess.

The `speckitAtlas.diff.attribution` setting changes this:

| Value    | Behaviour                                                                          |
| -------- | ---------------------------------------------------------------------------------- |
| `auto`   | The default: the branch base first, then the commit range.                         |
| `branch` | Only the branch base, with no commit-range fallback.                               |
| `range`  | Only the commit range from when the spec's folder was added.                       |
| `off`    | Turns off the spec-level changeset. **Open changes** on a single file still works. |

In a workspace that is not under Git, the map and the Files list still work and the diff actions
say that changes are unavailable.

## Focus on selection

Turn on **Focus on selection** (in the **View** section of the controls) to scope the map to the
selected spec, the specs directly connected to it, and the lines among them. Everything else is
hidden. Turn it off, or clear the selection, and the full graph returns where it was. Focus
hides nodes while the tier and status filters dim them, so the two work together.

## The layout is remembered

Drag nodes where you like. The arrangement and the zoom are saved as you go and restored when you
close and reopen the map, and when you restart the editor. New specs are placed without moving the
ones you have arranged, and specs that no longer exist are dropped. **Reset layout** discards the
saved arrangement and runs the automatic layout again.

The arrangement is stored in the editor's own workspace storage, not in a file in your repository.

## From a file back to its specs

**SpecKit Atlas: Show Specs for File** answers the opposite question: which specs mention this
file. Run it from the Command Palette, from the right-click menu of an editor tab or of a file in
the Explorer, or from the editor title menu. A quick pick lists the related specs, and each one
offers:

- **Open spec**, read-only.
- **Reveal + focus on map**, which selects the spec and scopes the map to it and its neighbours.

The match is made from the file paths in each spec's own artifacts, so it is deterministic and
needs no Git. It looks for the exact file first. Only when no spec names that exact file does it
fall back to specs that name the file's folder, and it labels those matches as folder matches. The
same lookup is available as `speckit-atlas specs-for-file` on the [command line](../agents/cli.md) and as
a tool on the [MCP server](../agents/mcp.md).

## See the graph as JSON

**SpecKit Atlas: View Graph JSON** opens the graph the map is built from as pretty-printed JSON in
a new, untitled editor tab. It is the same versioned JSON that `speckit-atlas graph` prints, for
the project selected in the controls (or all projects). Nothing is written to your workspace.
