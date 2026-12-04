# Documentation

What is published, what is not, and how to add a page. This file is not a page of the site.

## What is published

| Where                   | What                                                 | Published                     |
| ----------------------- | ---------------------------------------------------- | ----------------------------- |
| [`guide/`](./guide)     | What a user sees and does: install, map, agents, CLI | Yes, through `site/pages.mjs` |
| `../CHANGELOG.md`       | Released versions                                    | Yes, as "Release notes"       |
| [`dev/`](./dev)         | Architecture, develop, release: for contributors     | No                            |
| [`../specs/`](../specs) | Why a feature is designed as it is                   | No                            |

The site is at <https://cosmic-chimps.github.io/speckit-atlas/>. The tree of `guide/` is the
sidebar and the address: `guide/editor/map.md` is the page `editor/map`, in the sidebar group "In
the editor". `guide/index.md` is the home page.

`specs/` holds the why and the design; `docs/` holds what a user sees and does. They do not link
into each other as content: a guide page says how it works for the person using it, and does not
point at a spec to explain itself.

## Writing a page

- A source has **no frontmatter** and starts with exactly one `# Title`. Sections are `##` and below.
- Link to other pages and to repository files with ordinary **relative** Markdown links, so they
  work on GitHub too. The build turns a link to a page into its address on the site and a link to
  any other file into its address on GitHub. It checks `#anchors` as well.
- A code span stays on one line: the link scan reads one line at a time.
- A new page must be added to **both** `site/pages.mjs` (the slug and the source) and
  `site/sidebar.mjs` (where it sits in the navigation). The build fails when one is missing.
- A warning or a note is a GitHub alert (`> [!WARNING]`); the site draws it as a callout.
- No images: the build refuses them for now.
- Write for the person using SpecKit Atlas, in plain words, and describe what exists today.
- A change that a user would notice also adds a file to `changelog.d/`, as
  [`changelog.d/README.md`](../changelog.d/README.md) describes.

## Build and preview

```bash
cd site
npm ci
npm run build    # collect, astro build (with the link validator), check-dist
npm run dev      # a local preview
```

[`site/README.md`](../site/README.md) is the full manual: how a source becomes a page and what
fails the build.
