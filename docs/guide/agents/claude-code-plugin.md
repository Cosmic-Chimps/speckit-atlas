# Claude Code plugin

One install gives every Claude Code session the Atlas tools, the rules for using them and two
slash commands. Without it you register the [MCP server](./mcp.md) by hand with `claude mcp add`
and copy the usage rules into each repository's `CLAUDE.md`. This repository is its own plugin
marketplace, so there is nothing to download or clone.

## Install

In Claude Code, add the marketplace once, then install the plugin:

```text
/plugin marketplace add Cosmic-Chimps/speckit-atlas
/plugin install speckit-atlas@cosmic-chimps
```

From a terminal, the same two steps are:

```bash
claude plugin marketplace add Cosmic-Chimps/speckit-atlas
claude plugin install speckit-atlas@cosmic-chimps
```

Restart Claude Code, or run `/reload-plugins`, and run `/mcp` to check that `speckit-atlas` is
connected.

## What it contains

- **The MCP server.** The six read-only tools of [The MCP server](./mcp.md#the-tools), rooted at
  the folder you started Claude Code in. It is read-only and offline like the server it runs. In
  Claude Code the tools are named `mcp__plugin_speckit-atlas_speckit-atlas__atlas_check` and so on,
  which is what a permission rule needs.
- **A skill, `speckit-atlas`.** Claude loads it when you work on a spec: editing or implementing
  one, ticking tasks in `tasks.md`, reviewing a spec, or asking which spec covers a file. It says
  which tool to call and when, which relationships to trust, and who may write which
  [status](../editor/spec-status.md#the-model).
- **`/atlas-check`.** Runs `speckit-atlas check --rule all` and reports the violations by spec in
  plain words.
- **`/atlas-fix-status [spec-id ...]`.** Runs `speckit-atlas fix-status`, shows the diff and stops.
  Claude applies it only if you tell it to, in that session.

Claude Code also lists the commands as `/speckit-atlas:atlas-check` and
`/speckit-atlas:atlas-fix-status`; use that form if another plugin has a command with the same name.

## The server runs through npx

The plugin starts the server with `npx`, pinned to the version of the plugin:

```text
npx -y -p @cosmic-chimps/speckit-atlas@<version> speckit-atlas-mcp --root <your project folder>
```

The first start downloads the package, which takes a few seconds. After that npm serves it from its
cache. Node 18 or newer must be installed. The server takes the project folder from Claude Code,
so it reads the repository the session runs in.

The two commands run the `speckit-atlas` command line. If it is not installed, they fall back to
`npx -y -p @cosmic-chimps/speckit-atlas@<version> speckit-atlas …`, with the same version as the
server, so nothing else is needed and both run the same Atlas.
To have the command line permanently, see [Install](../install.md#the-npm-package).

## Set it up for a whole repository

To give everyone who works in a repository the plugin without asking them to run the commands,
commit this to the repository's `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "cosmic-chimps": {
      "source": { "source": "github", "repo": "Cosmic-Chimps/speckit-atlas" }
    }
  },
  "enabledPlugins": {
    "speckit-atlas@cosmic-chimps": true
  }
}
```

Claude Code then offers to install the marketplace and the plugin when someone trusts the
folder. Running `claude plugin install speckit-atlas@cosmic-chimps --scope project` writes the same
two entries for you.

## Update

The plugin's version is the version of the npm package it runs. Refresh the marketplace to see a
new release, then update:

```text
/plugin marketplace update cosmic-chimps
```

```bash
claude plugin update speckit-atlas@cosmic-chimps
```

Restart Claude Code to apply it.
