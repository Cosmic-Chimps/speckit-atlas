# Develop

This page is for people working on SpecKit Atlas. It is not published on the documentation site.
How the code is organized is in [Architecture](./architecture.md).

## Set up and build

```bash
npm install
npm run build        # esbuild → dist/extension.js + media/webview.js
```

## Check your change

```bash
npm run typecheck        # strict tsc, including the core-purity project
npm run lint             # eslint, including the core import-boundary rule
npm run format           # prettier --check
npm run test:core        # pure core tests (plain Node)
npm run test:contracts   # static contract tests (plain Node)
npm run test:cli         # CLI tests (plain Node)
npm run test:mcp         # MCP server tests (plain Node)
npm run test:integration # editor integration (downloads VS Code; needs a display)
npm test                 # all of the test suites above
```

`npm run format:write` rewrites files to the project's prettier style. `npm run check:size` builds
for production and checks the bundle sizes.

## Run it in the editor

Press **F5** (the **Run Extension** launch configuration). It builds, then starts an Extension
Development Host on `fixtures/vanilla-speckit`. `npm run watch` rebuilds on every save.

## The documentation site

The site is a separate package in `site/`. Its manual is [`site/README.md`](../../site/README.md);
the rules for writing a page are in [`docs/README.md`](../README.md).

```bash
npm --prefix site ci
npm --prefix site run build    # collect, astro build (with the link validator), check-dist
npm --prefix site run dev      # a local preview that rebuilds from docs/ on start
```

The build fails on a dead link, a page missing from the sidebar, an image, or anything that would
ask another host for a file.

## Release notes

A change that a person using SpecKit Atlas would notice adds one file to `changelog.d/`, in the same
branch. See [`changelog.d/README.md`](../../changelog.d/README.md) and [Release](./release.md).
`bash tools/changelog-test.sh` tests the release-notes tooling.
