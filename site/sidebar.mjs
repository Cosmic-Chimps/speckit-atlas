// The sidebar of the site. scripts/collect.mjs imports this file and fails when
// a page of pages.mjs is not named here or when an entry names a page that
// pages.mjs does not have, so a new document cannot be published without a
// place in the navigation, and a renamed one cannot leave a dead entry behind.
// An entry with a `slug` is a page (`index` is the home page); an entry with a
// `link` is not, and is skipped by that check. The label may be shorter than the
// page's title, which is the `# ` heading of its source.

export const sidebar = [
  {
    label: "Start",
    items: [
      { label: "Introduction", slug: "index" },
      { label: "Install", slug: "install" },
    ],
  },
  {
    label: "In the editor",
    items: [
      { label: "The map", slug: "editor/map" },
      { label: "How relationships are detected", slug: "editor/relationships" },
      { label: "Spec status", slug: "editor/spec-status" },
    ],
  },
  {
    label: "For agents and CI",
    items: [
      { label: "The command line", slug: "agents/cli" },
      { label: "The MCP server", slug: "agents/mcp" },
      { label: "Claude Code plugin", slug: "agents/claude-code-plugin" },
    ],
  },
  {
    label: "Reference",
    items: [
      { label: "Settings and commands", slug: "reference/settings" },
      { label: "Release notes", slug: "release-notes" },
    ],
  },
];

/** The slugs of the pages the sidebar names, walking the nested groups. */
export function sidebarSlugs(items = sidebar) {
  return items.flatMap((item) =>
    item.items ? sidebarSlugs(item.items) : item.slug ? [item.slug] : [],
  );
}

/**
 * The sidebar without the pages a draft build skipped (their sources do not
 * exist yet), and without a group left empty by that. The list comes from
 * `node scripts/collect.mjs --allow-missing`; a normal build skips nothing.
 */
export function visibleSidebar(skipped = []) {
  if (skipped.length === 0) return sidebar;
  const prune = (items) =>
    items
      .filter((item) => !item.slug || !skipped.includes(item.slug))
      .map((item) => (item.items ? { ...item, items: prune(item.items) } : item))
      .filter((item) => !item.items || item.items.length > 0);
  return prune(sidebar);
}
