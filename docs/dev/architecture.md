# Architecture

This page is for people working on SpecKit Atlas. It is not published on the documentation site.
The rules below come from the project constitution,
[`.specify/memory/constitution.md`](../../.specify/memory/constitution.md), which is the source of
truth; the feature specs under [`specs/`](../../specs) record why each part is the way it is.

## Layout

```
src/core/         pure domain (detection, graph model, query layer) — no vscode/DOM
src/extension/    VS Code adapters (activation, webview provider, the only fs I/O)
src/webview/      sandboxed renderer (strict CSP + nonce)
src/cli/          the speckit-atlas command line
src/mcp/          the speckit-atlas-mcp server
src/platform/     the read-only node:fs scan the CLI and MCP server share
test/core/        node:test unit tests (plain Node)
test/contracts/   static contract tests (CSP, coexistence, no-telemetry), plain Node
test/cli/         CLI tests, plain Node
test/mcp/         MCP server tests, plain Node
test/integration/ @vscode/test-electron suites
fixtures/         Spec Kit fixture workspaces
media/            icons and the built webview bundle
docs/guide/       the published user documentation
docs/dev/         these pages (not published)
site/             the documentation site (Astro Starlight)
packages/npm/     the npm package's own files (README)
```

## Principles

- **Pure core, thin shell.** All discovery, parsing and model logic lives in `src/core/` with
  zero `vscode`, DOM or webview imports, and is unit-tested in plain Node. `src/extension/` and
  `src/webview/` are thin adapters. Dependencies point inward only: `core/` imports neither.
- **Resilient parsing.** Partial, malformed or missing input degrades to per-item warnings and
  partial results, never an exception or a crashed host. Risky heuristics are documented and
  toggleable.
- **Read-only.** The extension never creates, modifies, moves or deletes a workspace file.
- **Responsive.** Lazy activation (`workspaceContains`, never `*` or startup), a startup cost
  under 50 ms, and incremental cached updates.
- **Complement, require nothing proprietary.** Full value on a vanilla Spec Kit repository. Every
  id is namespaced under `speckitAtlas.*`, there are no file associations, and the extension
  coexists with `speckit-companion`.
- **Offline, private, telemetry-free.** No network, no remote webview assets (strict CSP and a
  nonce), and no telemetry, ever.

## Tech stack

- TypeScript in `strict` mode. An `any` is justified inline, and `// @ts-ignore` is banned in
  `core/`.
- An esbuild bundle (`node esbuild.js`), packaged with `@vscode/vsce` for the VS Code Marketplace
  and Open VSX.
- Tests: `node:test` for `core/` and the other plain-Node suites, `@vscode/test-electron` for
  integration. Tests are fixture-driven: a change to a parsing heuristic updates a fixture.
- `engines.vscode` is `^1.101.0`, the tested floor.

## One model, three surfaces

The graph model in `src/core/graph/` and the query layer in `src/core/query/` are the one source of
answers. The map (through `src/extension/` and `src/webview/`), the CLI and the MCP server all read
the same model, so they cannot disagree. The CLI and the MCP server are separate entry points
(`dist/cli.js`, `dist/mcp.js`) over the same core and the read-only scan in `src/platform/`.

## Documentation

User documentation is in `docs/guide/` and is what the site publishes. These pages and the specs
are for contributors. [`docs/README.md`](../README.md) says which is which.
