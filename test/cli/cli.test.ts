import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { buildWorkspaceGraph, DEFAULT_GRAPH_OPTIONS } from "../../src/core/index.js";
import { runQuery } from "../../src/platform/runQuery.js";
import { scanRoot } from "../../src/platform/nodeScan.js";
import type {
  CheckResult,
  Orphans,
  ProjectGraph,
  QueryResult,
  SpecRelationships,
  SpecsForFile,
  StatusSummary,
  WorkspaceGraph,
} from "../../src/core/index.js";

// out/test/cli → repo root is three levels up.
const repo = path.resolve(__dirname, "../../..");
const CLI = path.join(repo, "dist", "cli.js");
const demo = path.join(repo, "fixtures", "graph", "render-demo");
const malformed = path.join(repo, "fixtures", "graph", "malformed");
const twoProjects = path.join(repo, "fixtures", "graph", "two-projects");
const timestamp = path.join(repo, "fixtures", "graph", "timestamp-numbering");
const agentNoise = path.join(repo, "fixtures", "graph", "agent-noise");

interface RunOut {
  status: number;
  stdout: string;
  stderr: string;
}
function run(args: string[]): RunOut {
  try {
    const stdout = execFileSync("node", [CLI, ...args], { encoding: "utf8" });
    return { status: 0, stdout, stderr: "" };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { status: e.status ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" };
  }
}
function json(args: string[]): { status: number; env: QueryResult } {
  const out = run(args);
  return { status: out.status, env: JSON.parse(out.stdout) as QueryResult };
}

test("CLI-1: graph → versioned envelope with the model's nodes/edges", () => {
  const { env } = json(["graph", "--root", demo]);
  assert.equal(env.schemaVersion, 1);
  assert.equal(env.kind, "graph");
  const wg = env.data as WorkspaceGraph;
  assert.equal(wg.projects[0].nodes.length, 3);
  assert.equal(wg.projects[0].edges.length, 2);
});

test("CLI-2: spec → relationships; unknown id found:false, exit 0", () => {
  const rel = json(["spec", "001-alpha", "--root", demo]).env.data as SpecRelationships;
  assert.equal(rel.found, true);
  assert.equal(rel.dependsOn.length, 2);
  const miss = json(["spec", "999-nope", "--root", demo]);
  assert.equal(miss.status, 0);
  assert.equal((miss.env.data as SpecRelationships).found, false);
});

test("CLI-9 / feature 009: timestamp-numbered specs are discovered and connected (real scan path)", () => {
  const wg = json(["graph", "--root", timestamp]).env.data as WorkspaceGraph;
  const proj = wg.projects[0];
  assert.equal(proj.nodes.length, 2, "both timestamp folders discovered as nodes");
  // number is null for timestamp folders (nodeScan derives only NNN-); identity is the folder name.
  assert.ok(
    proj.nodes.every((n) => /^\d{8}-\d{6}-/.test(n.id)),
    "node ids are the timestamp folder names",
  );
  // A definitive link + a strong slug-mention edge form despite the non-NNN scheme.
  assert.ok(
    proj.edges.some((e) => e.tier === "definitive"),
    "link edge across timestamp folders",
  );
  assert.ok(
    proj.edges.some((e) => e.heuristic === "slug-mention"),
    "slug-mention edge across timestamp folders",
  );
});

test("CLI-10 / feature 013: specs-for-file returns the reverse-lookup envelope (exact match)", () => {
  // render-demo/001-alpha references `src/core/graph/heuristics.ts` in its tasks.md.
  const { status, env } = json(["specs-for-file", "src/core/graph/heuristics.ts", "--root", demo]);
  assert.equal(status, 0);
  assert.equal(env.kind, "file");
  const d = env.data as SpecsForFile;
  assert.equal(d.path, "src/core/graph/heuristics.ts");
  assert.ok(
    d.matches.some((m) => m.specId === "001-alpha" && m.matchKind === "exact"),
    "001-alpha is an exact match",
  );
});

test("CLI-11 / feature 013: unreferenced file → exit 0 with empty matches; missing <path> → exit 2", () => {
  const none = json(["specs-for-file", "src/nope/missing.ts", "--root", demo]);
  assert.equal(none.status, 0);
  assert.deepEqual((none.env.data as SpecsForFile).matches, []);

  const usage = run(["specs-for-file", "--root", demo]); // no <path>
  assert.equal(usage.status, 2);
});

test("CLI-12 / feature 013: --format text renders the file lookup", () => {
  const out = run([
    "specs-for-file",
    "src/core/graph/heuristics.ts",
    "--root",
    demo,
    "--format",
    "text",
  ]);
  assert.match(out.stdout, /# specs for src\/core\/graph\/heuristics\.ts/);
  assert.match(out.stdout, /001-alpha/);
});

test("CLI-3: status + orphans envelopes", () => {
  const s = json(["status", "--root", demo]).env.data as StatusSummary;
  assert.equal(s.aggregate.specs, 3);
  const o = json(["orphans", "--root", demo]).env.data as Orphans;
  assert.deepEqual(o.orphans, []); // render-demo is fully connected
});

test("CLI-4: check exits 1 on orphans, 0 on a clean repo", () => {
  const bad = run(["check", "--rule", "no-orphans", "--root", malformed]);
  assert.equal(bad.status, 1);
  assert.ok((JSON.parse(bad.stdout).data as CheckResult).violations.length >= 1);
  const good = run(["check", "--rule", "no-orphans", "--root", demo]);
  assert.equal(good.status, 0);
});

test("CLI-16: check with an unknown --rule is a usage error (exit 2, message on stderr)", () => {
  const bad = run(["check", "--rule", "nope", "--root", demo]);
  assert.equal(bad.status, 2);
  assert.equal(bad.stdout, "");
  assert.match(
    bad.stderr,
    /^Unknown rule "nope"\. Known rules: no-orphans, status-present, status-matches-tasks, unique-numbers, has-tasks, all\n/,
  );
  assert.match(bad.stderr, /speckit-atlas <command>/);
  // The known rule still works.
  assert.equal(run(["check", "--rule", "no-orphans", "--root", demo]).status, 0);
});

test("CLI-17: --no-spec-to-code removes codeReferences and specs-for-file matches; default keeps them", () => {
  const codeRefs = (args: string[]): number =>
    (json(["graph", "--root", agentNoise, ...args]).env.data as WorkspaceGraph).projects
      .flatMap((p) => p.nodes)
      .filter((n) => n.codeReferences !== undefined).length;
  const matches = (args: string[]): number =>
    (json(["specs-for-file", "src/a.ts", "--root", agentNoise, ...args]).env.data as SpecsForFile)
      .matches.length;

  assert.ok(codeRefs([]) > 0, "default: spec nodes carry codeReferences");
  assert.equal(matches([]), 1);

  assert.equal(codeRefs(["--no-spec-to-code"]), 0);
  const off = json(["specs-for-file", "src/a.ts", "--root", agentNoise, "--no-spec-to-code"]);
  assert.equal(off.status, 0);
  assert.deepEqual((off.env.data as SpecsForFile).matches, []);
  assert.equal(matches(["--no-spec-to-code"]), 0);

  // --spec-to-code stays accepted as a (now redundant) opt-in.
  const compat = run(["graph", "--root", agentNoise, "--spec-to-code"]);
  assert.equal(compat.status, 0);
  assert.equal(codeRefs(["--spec-to-code"]), codeRefs([]));
});

test("CLI-5: --format text renders human output", () => {
  const out = run(["graph", "--root", demo, "--format", "text"]);
  assert.match(out.stdout, /# .*3 specs/);
});

test("CLI-6: deterministic — same command twice is byte-identical", () => {
  const a = run(["graph", "--root", demo]).stdout;
  const b = run(["graph", "--root", demo]).stdout;
  assert.equal(a, b);
});

test("CLI-7: no workspace writes during a query", () => {
  const before = snapshot(demo);
  run(["graph", "--root", demo]);
  run(["status", "--root", demo]);
  assert.deepEqual(snapshot(demo), before);
});

test("CLI-8: --project scopes to one project (multi-root), no cross edges", () => {
  const all = json(["graph", "--root", twoProjects]).env.data as WorkspaceGraph;
  assert.equal(all.projects.length, 2);
  const pid = all.projects[0].projectId;
  const one = json(["graph", "--root", twoProjects, "--project", pid]).env.data as ProjectGraph;
  assert.equal(one.projectId, pid); // a single ProjectGraph
  assert.equal(one.nodes.length, 1);
});

function bareEdges(env: QueryResult): number {
  const wg = env.data as WorkspaceGraph;
  return wg.projects.flatMap((p) => p.edges).filter((e) => e.heuristic === "bare-number").length;
}

test("CLI-13: bare-number edges are opt-in on agent surfaces (core default stays on)", () => {
  // The core/map default is unchanged: bare numbers ON.
  assert.equal(DEFAULT_GRAPH_OPTIONS.bareNumbers, true);
  const direct = buildWorkspaceGraph(scanRoot(agentNoise));
  assert.equal(
    direct.projects.flatMap((p) => p.edges).filter((e) => e.heuristic === "bare-number").length,
    1,
    "buildWorkspaceGraph defaults include the bare-number edge (map UI)",
  );
  // runQuery (CLI/MCP): off unless explicitly requested.
  assert.equal(bareEdges(runQuery({ root: agentNoise, kind: "graph" })), 0);
  assert.equal(
    bareEdges(runQuery({ root: agentNoise, kind: "graph", options: { bareNumbers: true } })),
    1,
  );
  // CLI: off by default, on with --bare-numbers.
  assert.equal(bareEdges(json(["graph", "--root", agentNoise]).env), 0);
  assert.equal(bareEdges(json(["graph", "--root", agentNoise, "--bare-numbers"]).env), 1);
});

test("CLI-14: spec/file queries carry only relevant warnings; graph/check/status keep all", () => {
  const ambiguous = (env: QueryResult) => env.warnings.filter((w) => w.code === "ambiguous-number");
  // graph keeps the workspace-wide warning, with sorted featureIds.
  const g = ambiguous(json(["graph", "--root", agentNoise]).env);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].featureIds, ["003-x", "003-y"]);
  assert.equal(ambiguous(json(["check", "--root", agentNoise]).env).length, 1);
  assert.equal(ambiguous(json(["status", "--root", agentNoise]).env).length, 1);
  assert.equal(ambiguous(json(["orphans", "--root", agentNoise]).env).length, 1);

  // spec: unrelated → omitted; one of the duplicates → included.
  assert.equal(ambiguous(json(["spec", "001-a", "--root", agentNoise]).env).length, 0);
  assert.equal(ambiguous(json(["spec", "003-x", "--root", agentNoise]).env).length, 1);
  assert.equal(ambiguous(json(["spec", "003-y", "--root", agentNoise]).env).length, 1);

  // file: filtered to the matched specs' ids.
  assert.equal(ambiguous(json(["specs-for-file", "src/a.ts", "--root", agentNoise]).env).length, 0);
  assert.equal(
    ambiguous(json(["specs-for-file", "src/dup.ts", "--root", agentNoise]).env).length,
    1,
  );
  // no matches → only unattributed warnings remain.
  assert.equal(
    ambiguous(json(["specs-for-file", "docs/none.ts", "--root", agentNoise]).env).length,
    0,
  );
});

test("CLI-15: status groups by leading status word with sorted keys", () => {
  const s = json(["status", "--root", agentNoise]).env.data as StatusSummary;
  assert.deepEqual(s.aggregate.byStatus, {
    Completed: 1,
    Draft: 2,
    Implemented: 1,
    "In progress": 1,
  });
  assert.equal(
    s.perSpec.find((r) => r.id === "002-b")?.status,
    "Completed (2026-09-03) — 73/73 tasks",
  );
});

function snapshot(root: string): Record<string, number> {
  const out: Record<string, number> = {};
  const walk = (dir: string, prefix: string): void => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(p, rel);
      } else {
        out[rel] = fs.statSync(p).size;
      }
    }
  };
  walk(root, "");
  return out;
}
