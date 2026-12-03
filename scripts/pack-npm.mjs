// Builds the standalone npm package (@cosmic-chimps/speckit-atlas) that ships the headless
// CLI + MCP server. Plain Node ESM, no dependencies.
//
//   npm run pack:npm   ->  out/npm/ (staging)  +  out/<name>-<version>.tgz
//
// Never publishes: it only runs `npm pack`.
import { execFileSync } from "node:child_process";
import { builtinModules } from "node:module";
import { chmodSync, copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stage = join(root, "out", "npm");
const BINS = ["cli.js", "mcp.js"];

const rootPkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

// 1. Production build of the bundles (minified, no sourcemaps).
console.log("[pack-npm] building production bundles…");
execFileSync(process.execPath, [join(root, "esbuild.js"), "--production"], {
  cwd: root,
  stdio: "inherit",
});

// 2. Recreate the staging dir (only out/npm is cleared).
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });

// 3. Copy artifacts.
for (const f of BINS) copyFileSync(join(root, "dist", f), join(stage, f));
copyFileSync(join(root, "LICENSE"), join(stage, "LICENSE"));
const readme = readFileSync(join(root, "packages", "npm", "README.md"), "utf8").replaceAll(
  "{{VERSION}}",
  rootPkg.version,
);
writeFileSync(join(stage, "README.md"), readme);

// 4. Staging package.json.
// npm provenance validates repository.url against the GitHub repository the workflow runs in, which
// wants the object form with a git+https://….git URL; the root package.json holds a plain string.
const repoUrl =
  typeof rootPkg.repository === "string" ? rootPkg.repository : rootPkg.repository.url;
const repository = {
  type: "git",
  url: `git+${repoUrl.replace(/^git\+/, "").replace(/\.git$/, "")}.git`,
};
const pkg = {
  name: "@cosmic-chimps/speckit-atlas",
  version: rootPkg.version,
  description:
    "Headless CLI and MCP server that query the spec-relationship graph of a GitHub Spec Kit repository, for AI agents and CI.",
  keywords: ["speckit", "spec-kit", "mcp", "cli"],
  license: rootPkg.license,
  repository,
  bin: { "speckit-atlas": "cli.js", "speckit-atlas-mcp": "mcp.js" },
  files: ["cli.js", "mcp.js", "README.md", "LICENSE"],
  engines: { node: ">=18" },
  publishConfig: { access: "public" },
};
writeFileSync(join(stage, "package.json"), JSON.stringify(pkg, null, 2) + "\n");

// 5. Shebang + executable bit.
for (const f of BINS) {
  const p = join(stage, f);
  if (!readFileSync(p, "utf8").startsWith("#!/usr/bin/env node")) {
    throw new Error(`${f} is missing its #!/usr/bin/env node shebang`);
  }
  chmodSync(p, 0o755);
}

// 6. Verify the bundles only require Node built-ins (the package declares no dependencies).
// A `require("x")` that is immediately preceded by a quote/backtick is text inside a string
// literal, not a call. ajv embeds such snippets for its standalone-code generator, which the
// MCP SDK never uses at runtime. Those are reported as ignored, not treated as offenders.
const builtins = new Set(builtinModules.flatMap((m) => [m, `node:${m}`]));
const offenders = [];
const ignored = [];
for (const f of BINS) {
  const src = readFileSync(join(stage, f), "utf8");
  for (const m of src.matchAll(/\brequire\(\s*(["'])([^"']+)\1\s*\)/g)) {
    const spec = m[2];
    if (builtins.has(spec)) continue;
    const prev = m.index > 0 ? src[m.index - 1] : "";
    const entry = `${f}: ${spec}`;
    const bucket = prev === "'" || prev === '"' || prev === "`" ? ignored : offenders;
    if (!bucket.includes(entry)) bucket.push(entry);
  }
}
if (offenders.length > 0) {
  console.error("[pack-npm] FAIL: bundles require non-built-in modules:");
  for (const o of offenders) console.error(`  - ${o}`);
  process.exit(1);
}
console.log("[pack-npm] OK: bundles require only Node built-ins");
if (ignored.length > 0) {
  console.log(`[pack-npm] ignored ${ignored.length} require() text(s) inside string literals:`);
  for (const i of ignored) console.log(`  - ${i}`);
}

// 7. npm pack into out/.
const out = execFileSync("npm", ["pack", "--pack-destination", join(root, "out"), "--json"], {
  cwd: stage,
  encoding: "utf8",
});
const [info] = JSON.parse(out);
console.log(`[pack-npm] tarball: ${join(root, "out", info.filename)} (${info.size} bytes)`);
