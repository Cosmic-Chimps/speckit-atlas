// The pages of the site: one Markdown source file is one page.
//
// Each entry is [slug, source] or [slug, source, { title }]. The slug is the page's address under `base`
// (`index` is the home page) and the source is a path from the repository root.
// A source carries no frontmatter and starts with one `# Title`, which is the
// page's title (the one entry that gives a `title` replaces it: CHANGELOG.md's
// heading says "Changelog"). scripts/collect.mjs reads this table, fails when a source is
// missing (unless it runs with --allow-missing, for local drafts) and when a
// page here is not in sidebar.mjs, or the other way round.
//
// The tree mirrors the sidebar and the address: docs/guide/<section>/<page>.md is the slug
// <section>/<page>. Files that are not listed here are not pages (docs/dev/, docs/README.md,
// specs/): a link to one goes to GitHub.
export const pages = [
  // Start
  ["index", "docs/guide/index.md"],
  ["install", "docs/guide/install.md"],

  // In the editor
  ["editor/map", "docs/guide/editor/map.md"],
  ["editor/relationships", "docs/guide/editor/relationships.md"],
  ["editor/spec-status", "docs/guide/editor/spec-status.md"],

  // For agents and CI
  ["agents/cli", "docs/guide/agents/cli.md"],
  ["agents/mcp", "docs/guide/agents/mcp.md"],
  ["agents/claude-code-plugin", "docs/guide/agents/claude-code-plugin.md"],

  // Reference
  ["reference/settings", "docs/guide/reference/settings.md"],
  ["release-notes", "CHANGELOG.md", { title: "Release notes" }],
];
