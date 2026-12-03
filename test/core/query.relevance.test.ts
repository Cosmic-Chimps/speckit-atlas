import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildProjectGraph,
  parseFeature,
  statusGroup,
  statusSummary,
  warningsFor,
  type FeatureInput,
  type SpecNode,
  type Warning,
  type WorkspaceGraph,
} from "../../src/core/index.js";

function feat(id: string, over: Partial<FeatureInput> = {}): FeatureInput {
  return { id, number: id.slice(0, 3), artifacts: ["spec"], files: {}, ...over };
}

test("R-1: ambiguous-number warning carries sorted featureIds (message unchanged)", () => {
  const g = buildProjectGraph(
    "p",
    "P",
    [feat("003-z"), feat("003-a"), feat("001-x")].map(parseFeature),
    {},
  );
  const w = g.warnings.find((x) => x.code === "ambiguous-number");
  assert.ok(w);
  assert.deepEqual(w.featureIds, ["003-a", "003-z"]);
  assert.equal(w.featureId, undefined);
  assert.match(w.message, /^Feature number 003 maps to multiple features \(/);
});

test("R-2: warningsFor keeps attributed matches and unattributed warnings only", () => {
  const multi: Warning = { code: "ambiguous-number", message: "m", featureIds: ["003-a", "003-b"] };
  const single: Warning = { code: "x", message: "s", featureId: "001-x" };
  const global: Warning = { code: "empty-workspace", message: "g" };
  const all = [multi, single, global];
  assert.deepEqual(warningsFor(all, ["002-unrelated"]), [global]);
  assert.deepEqual(warningsFor(all, ["003-b"]), [multi, global]);
  assert.deepEqual(warningsFor(all, ["001-x", "003-a"]), [multi, single, global]);
  assert.deepEqual(warningsFor(all, []), [global]);
});

test("R-3: statusGroup groups by the canonical status word, else the leading word, title-cased", () => {
  const cases: [string | null, string][] = [
    ["Completed (2026-09-03) — 73/73 tasks; …", "Completed"],
    ["Draft, amended 2026-09-28 (…)", "Draft"],
    ["Draft (Q1 answered — **B**)", "Draft"],
    ["Implemented (code + tests complete; …)", "Implemented"],
    ["Completed — live-validated 2026-07-31 (…)", "Completed"],
    ["DRAFT", "Draft"],
    ["draft", "Draft"],
    ["**Draft**", "Draft"],
    ["_Done_ - ok", "Completed"],
    ["`Active`", "Active"],
    ["Done.", "Completed"],
    ["Done: shipped", "Completed"],
    ["In Progress", "In progress"],
    ["in-progress (wip)", "In progress"],
    ["Shipped", "Completed"],
    ["Complete", "Completed"],
    ["HELD — upstream", "Held"],
    ["IN   REVIEW", "In Review"],
    ["On Hold — waiting", "On Hold"],
    ["not started", "Not Started"],
    ["In flight", "In"],
    [null, "(none)"],
    ["", "(none)"],
    ["   ", "(none)"],
    ["**", "(none)"],
    ["— nothing", "(none)"],
  ];
  for (const [input, expected] of cases) {
    assert.equal(statusGroup(input), expected, JSON.stringify(input));
  }
});

test("R-4: statusSummary groups by leading word, sorted keys, perSpec keeps the full line", () => {
  const mk = (id: string, status: string | null): SpecNode => ({
    id,
    projectId: "P",
    title: id,
    status,
    taskCompletion: null,
    completeness: {
      spec: false,
      plan: false,
      tasks: false,
      research: false,
      dataModel: false,
      quickstart: false,
      contracts: false,
      checklists: false,
    },
    warnings: [],
  });
  const graph: WorkspaceGraph = {
    projects: [
      {
        projectId: "P",
        name: "P",
        nodes: [
          mk("a", "Draft, amended 2026-09-28 (…)"),
          mk("b", "Draft (Q1 answered — **B**)"),
          mk("c", "Completed — live-validated 2026-07-31 (…)"),
          mk("d", "Completed (2026-09-03) — 73/73 tasks"),
          mk("e", "in-progress"),
          mk("f", null),
        ],
        edges: [],
        warnings: [],
      },
    ],
  };
  const s = statusSummary(graph);
  assert.deepEqual(s.aggregate.byStatus, { "(none)": 1, Completed: 2, Draft: 2, "In progress": 1 });
  assert.deepEqual(Object.keys(s.aggregate.byStatus), [
    "(none)",
    "Completed",
    "Draft",
    "In progress",
  ]);
  assert.equal(s.perSpec.find((r) => r.id === "a")?.status, "Draft, amended 2026-09-28 (…)");
  assert.equal(s.perSpec.find((r) => r.id === "f")?.status, null);
});
