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
// Files that are not listed here are not pages: a link to one goes to GitHub.
export const pages = [
  // Start
  ["index", "docs/index.md"],
  ["install", "docs/install.md"],

  // In the editor
  ["map", "docs/map.md"],
  ["relationships", "docs/relationships.md"],
  ["spec-status", "docs/spec-status.md"],

  // For agents and CI
  ["cli", "docs/cli.md"],
  ["mcp", "docs/mcp.md"],

  ["release-notes", "CHANGELOG.md", { title: "Release notes" }],
];
