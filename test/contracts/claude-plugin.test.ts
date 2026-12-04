import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import * as path from "node:path";

// The Claude Code plugin (claude-plugin/, listed by .claude-plugin/marketplace.json) installs the
// npm package of its own version, so these must hold the version of package.json: plugin.json,
// the plugin's marketplace entry and every @X.Y.Z pin of the package inside claude-plugin/ (.mcp.json
// and the npx fallback of the skill and the commands). tools/release.sh sync-plugin sets them at
// release time; this test fails when they drift or when a package name has no pin.

// out/test/contracts → repo root is three levels up.
const repoRoot = path.resolve(__dirname, "../../..");
const readJson = (rel: string) => JSON.parse(readFileSync(path.join(repoRoot, rel), "utf8"));

const pkg = readJson("package.json");
const plugin = readJson("claude-plugin/.claude-plugin/plugin.json");
const marketplace = readJson(".claude-plugin/marketplace.json");
const mcp = readJson("claude-plugin/.mcp.json");

test("CP-1: plugin.json carries the package version", () => {
  assert.equal(plugin.name, "speckit-atlas");
  assert.equal(plugin.version, pkg.version);
});

test("CP-2: the marketplace lists the plugin at the package version", () => {
  const entries = marketplace.plugins.filter((p: { name: string }) => p.name === plugin.name);
  assert.equal(entries.length, 1, "the marketplace has exactly one speckit-atlas entry");
  assert.equal(entries[0].version, pkg.version);
  assert.equal(entries[0].source, "./claude-plugin");
});

test("CP-3: .mcp.json pins the npm package to the package version", () => {
  const server = mcp.mcpServers["speckit-atlas"];
  assert.ok(server, "the plugin declares the speckit-atlas server");
  const pins = (server.args as string[]).filter((a) =>
    a.startsWith("@cosmic-chimps/speckit-atlas"),
  );
  assert.deepEqual(pins, [`@cosmic-chimps/speckit-atlas@${pkg.version}`]);
  assert.ok((server.args as string[]).includes("speckit-atlas-mcp"), "runs the MCP bin");
});

test("CP-4: the server is rooted at the project the session runs in", () => {
  const args = mcp.mcpServers["speckit-atlas"].args as string[];
  const i = args.indexOf("--root");
  assert.ok(i >= 0, "has --root");
  assert.equal(args[i + 1], "${CLAUDE_PROJECT_DIR}");
});

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

test("CP-5: every mention of the npm package in claude-plugin/ is pinned to the package version", () => {
  const mention = /@cosmic-chimps\/speckit-atlas(?![\w-])(@[^\s"'`)]*)?/g;
  const pinnedIn = new Set<string>();
  for (const file of filesUnder(path.join(repoRoot, "claude-plugin"))) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(mention)) {
      const rel = path.relative(repoRoot, file);
      assert.equal(
        m[1],
        `@${pkg.version}`,
        `${rel}: "${m[0]}" must be pinned as @cosmic-chimps/speckit-atlas@${pkg.version}`,
      );
      pinnedIn.add(rel);
    }
  }
  for (const required of [
    "claude-plugin/.mcp.json",
    "claude-plugin/skills/speckit-atlas/SKILL.md",
    "claude-plugin/commands/atlas-check.md",
    "claude-plugin/commands/atlas-fix-status.md",
  ]) {
    assert.ok(pinnedIn.has(required), `${required} must name the pinned package`);
  }
});
