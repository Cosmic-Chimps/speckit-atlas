# The MCP server

`speckit-atlas-mcp` is a local [MCP](https://modelcontextprotocol.io) server. It gives an AI
agent the same answers as the [command line](./cli.md), as six read-only tools. With it connected, an agent
can answer from the actual repository instead of from whatever you paste into the chat. You can
ask things like:

- "What depends on `004-agent-query-surface`?"
- "Which specs are orphaned?"
- "What is the implementation status across the project?"

It is most useful before you edit a spec, during code review, and when you meet an unfamiliar
Spec Kit repository: the agent can plan a change, or spot a spec nothing links to, with real
dependency and status data.

The server is read-only and offline: it reads your specs with plain file reads and talks to the
agent over stdio, with no network and no telemetry.

## Connect an agent

Pick the case that matches your agent.

### VS Code's built-in agent: nothing to do

Installing the [extension](../install.md) is enough. It tells the editor about its bundled MCP
server, one server per workspace folder, each scoped to its own folder. The tools show up for
in-editor agents with no `npm install` and no configuration. This needs VS Code 1.101 or newer.

### Claude Code: the plugin

For Claude Code, the [Claude Code plugin](./claude-code-plugin.md) is one install that adds this
server, a skill with the usage rules and two slash commands, with no `claude mcp add` and nothing to
copy into `CLAUDE.md`.

### Claude Code, Cursor, Claude Desktop and other agents

Agents that keep their own MCP configuration do not read VS Code's list, so they need a
registration. There are two ways to get one.

**Let the extension write it out for you.** Open the Command Palette and run **SpecKit Atlas: Set
up MCP for your agent**, then pick your client:

| Client         | What you get                                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Code    | A `claude mcp add speckit-atlas -- …` command to paste into a terminal and run. Then run `/mcp` in Claude Code to check that the tools appear. |
| Cursor         | A `.cursor/mcp.json` snippet to add to that file.                                                                                              |
| Claude Desktop | A `claude_desktop_config.json` block to add. Restart the app afterwards.                                                                       |
| Other          | A generic stdio `command` and `args` form for any MCP client that speaks stdio.                                                                |

The registration is copied to your clipboard and shown on screen, scoped to the workspace (in a
multi-root workspace you choose the folder). **The extension writes nothing**: you apply the
snippet yourself. The registration points at the extension's own bundled server, so it works with
nothing else installed. The tab it opens also shows the same registration for the standalone
`speckit-atlas-mcp`, for when you installed the [npm package](../install.md#the-npm-package).
Paths with spaces are quoted correctly, and running the command again is safe: it only generates
the text again.

**Or do it by hand.** With the [npm package](../install.md#the-npm-package) installed, for Claude
Code:

```bash
claude mcp add -s user speckit-atlas -- speckit-atlas-mcp --root .
```

Without a global install, pinned to a version:

```bash
npx -y -p @cosmic-chimps/speckit-atlas@<version> speckit-atlas-mcp --root .
```

For a client that takes a JSON block, the same server looks like this:

```json
{
  "speckit-atlas": {
    "command": "npx",
    "args": ["-y", "-p", "@cosmic-chimps/speckit-atlas", "speckit-atlas-mcp", "--root", "."]
  }
}
```

`--root` is the workspace the server reads. It defaults to the directory the server starts in.

## The tools

| Tool                       | Arguments                                   | Answers                                                                                            |
| -------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `atlas_graph`              | `projectId?`, `options?`, `root?`           | The spec-relationship graph for a project, or all.                                                 |
| `atlas_spec_relationships` | `specId`, `projectId?`, `options?`, `root?` | What a spec depends on and what depends on it, with each relationship's tier, weight and evidence. |
| `atlas_specs_for_file`     | `path`, `projectId?`, `options?`, `root?`   | Which specs reference a source file (reverse traceability).                                        |
| `atlas_status_summary`     | `projectId?`, `options?`, `root?`           | An implementation-status and completeness summary.                                                 |
| `atlas_orphans`            | `projectId?`, `options?`, `root?`           | Specs with no relationships.                                                                       |
| `atlas_check`              | `rule?`, `projectId?`, `options?`, `root?`  | Evaluates rules (default `no-orphans`) and returns `{ ok, violations, details }`.                  |

`specId` and `path` are required. `path` is relative to the workspace root. Every tool accepts an
optional `root`, which can only narrow the server's own `--root` to a folder inside it (relative to
it, or an absolute path). A `root` outside the server's `--root`, including one reached through a
symlink, is refused with a tool error. To read another repository, run a server for it.

`options` toggles the [relationship kinds](../editor/relationships.md#the-relationship-kinds) for that
call: `slugMentions`, `sharedEntities`, `bareNumbers` and `specToCode`, each a boolean.
`bareNumbers` is the risky tier and is **off** unless you set it to `true`. The other three are on
unless you set them to `false`. `specToCode: false` drops the source-file references, so
`atlas_specs_for_file` then finds no matches.

## What comes back

Each tool returns the same versioned JSON envelope as the command line, for the same inputs:
`schemaVersion`, `kind`, `data` and `warnings`. It is deterministic.

- An unknown `specId` is a normal result with `found: false`, not an error.
- `atlas_check` does not stop the server. An agent reads `ok` and decides what to do. `rule` is one
  of `no-orphans`, `status-present`, `status-matches-tasks`, `unique-numbers` and `has-tasks`, a
  comma-separated list of them, or `all` (every rule except `no-orphans`). The status rules are
  explained on [Spec status](../editor/spec-status.md). Violations read
  `<spec-id>: <what is wrong>; expected <Status>`, and `details` has the same findings as
  objects. An unknown `rule`, anywhere in a list, returns an error result (`isError: true`) with
  the text `Unknown rule "<name>". Known rules: no-orphans, status-present, status-matches-tasks,
unique-numbers, has-tasks, all`, so a typo never reads as a pass.
- The MCP server stays read-only. There is no tool that fixes a status: `fix-status` is
  [CLI-only](./cli.md#fix-statuses), and even there it only prints a diff for you to apply.
- A malformed workspace gives results with `warnings`, and a bad tool call returns an error result
  without crashing the server.
- `atlas_spec_relationships` and `atlas_specs_for_file` carry only the warnings that concern the
  spec or file asked about.
