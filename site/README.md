# SpecKit Atlas documentation site

The site at <https://cosmic-chimps.github.io/speckit-atlas/>, built with
[Astro Starlight](https://starlight.astro.build). It is a separate package: nothing here is part of
the extension or the npm package, and the `.vsix` leaves `docs/` and `site/` out.

## Where the content lives

The Markdown in the repository is the source of truth. **Do not edit anything under
`site/src/content/`**; it is generated and git-ignored.

| Page                  | Source                                                 |
| --------------------- | ------------------------------------------------------ |
| Introduction          | `docs/guide/index.md`                                  |
| Install               | `docs/guide/install.md`                                |
| The map               | `docs/guide/editor/map.md`                             |
| Relationships         | `docs/guide/editor/relationships.md`                   |
| Spec status           | `docs/guide/editor/spec-status.md`                     |
| Command line          | `docs/guide/agents/cli.md`                             |
| MCP server            | `docs/guide/agents/mcp.md`                             |
| Settings and commands | `docs/guide/reference/settings.md`                     |
| Release notes         | `CHANGELOG.md` (its heading, "Changelog", is replaced) |

The tree of `docs/guide/` is the sidebar and the address: `docs/guide/<section>/<page>.md` is the
page `<section>/<page>`, under the sidebar group of that section (`editor/map` is
`/speckit-atlas/editor/map/`). Only `docs/guide/` and `CHANGELOG.md` are published. `docs/dev/`
(for contributors), `docs/README.md` and `specs/` are not pages. [`docs/README.md`](../docs/README.md)
says what goes where.

`pages.mjs` is the table of pages and `sidebar.mjs` the navigation. A source has no frontmatter and
starts with one `# Title`. Link to other pages and to repository files with ordinary relative links:
`scripts/collect.mjs` rewrites a link to a page into the page's address, and a link to any other
file into its address on GitHub.

## Callouts

A warning or a note is written as a GitHub alert, which is what GitHub draws as a callout:

```markdown
> [!WARNING]
> The text, on quoted lines.
```

`scripts/collect.mjs` turns it into a Starlight aside, so the site draws a callout too: `NOTE` and
`TIP` as they are, `IMPORTANT` as a note titled "Important", `WARNING` as a caution and `CAUTION`
as a danger. Any other word in the brackets fails the build. Keep them rare: one for a thing that
loses data or gives access.

## Build

Node is pinned in `.nvmrc`.

```bash
cd site
npm ci
npm run build    # collect, astro build (with the link validator), check-dist
npm run dev      # a local preview that rebuilds from docs/guide/ and CHANGELOG.md on start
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
