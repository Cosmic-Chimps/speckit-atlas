# SpecKit Atlas documentation site

The site at <https://cosmic-chimps.github.io/speckit-atlas/>, built with
[Astro Starlight](https://starlight.astro.build). It is a separate package: nothing here is part of
the extension or the npm package, and the `.vsix` leaves `docs/` and `site/` out.

## Where the content lives

The Markdown in the repository is the source of truth. **Do not edit anything under
`site/src/content/`**; it is generated and git-ignored.

| Page          | Source                                                 |
| ------------- | ------------------------------------------------------ |
| Introduction  | `docs/index.md`                                        |
| Install       | `docs/install.md`                                      |
| The map       | `docs/map.md`                                          |
| Relationships | `docs/relationships.md`                                |
| Command line  | `docs/cli.md`                                          |
| MCP server    | `docs/mcp.md`                                          |
| Release notes | `CHANGELOG.md` (its heading, "Changelog", is replaced) |

`pages.mjs` is the table of pages and `sidebar.mjs` the navigation. A source has no frontmatter and
starts with one `# Title`. Link to other pages and to repository files with ordinary relative links:
`scripts/collect.mjs` rewrites a link to a page into the page's address, and a link to any other
file into its address on GitHub.

## Build

Node is pinned in `.nvmrc`.

```bash
cd site
npm ci
npm run build    # collect, astro build (with the link validator), check-dist
npm run dev      # a local preview that rebuilds from docs/ and CHANGELOG.md on start
```

`npm run build:draft` skips pages whose source does not exist yet, for local work. CI never uses it.

## What fails the build

- **A dead link**, in a source (`scripts/collect.mjs`, which also checks `#anchors` against the
  headings of the target file) or in the built pages (`starlight-links-validator`).
- **A page missing from the sidebar**, or a sidebar entry without a page.
- **An image in a page.** The pages carry none.
- **Anything in the built site that would ask another host for a file** (`scripts/check-dist.mjs`):
  a remote script, font, stylesheet, image or analytics. Links a reader may follow are fine. Every
  page also carries a strict Content-Security-Policy, so the browser refuses such a request too.
  SpecKit Atlas is offline and private, and so is its documentation.

## Publishing

`.github/workflows/pages.yml` builds on pull requests and on pushes to `main` that touch `docs/`,
`site/` or `CHANGELOG.md`, and again after each successful run of the **Release** workflow, so the
release notes follow each release. Only runs on `main` deploy. Once, in the repository's
Settings, Pages, set Source to **GitHub Actions**.
