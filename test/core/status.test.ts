import { test } from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";
import {
  buildProjectGraph,
  buildWorkspaceGraph,
  deriveStatus,
  extractStatus,
  findStatus,
  formatText,
  parseFeature,
  parseStatusLine,
  planStatusFix,
  resolveCheckRules,
  runCheck,
  toEnvelope,
  unifiedDiff,
  type FeatureInput,
  type StatusWord,
  type WorkspaceGraph,
} from "../../src/core/index.js";
import { scanRoot } from "../../src/platform/nodeScan.js";

// out/test/core → repo root is three levels up.
const repo = path.resolve(__dirname, "../../..");
const statusFixture = path.join(repo, "fixtures", "graph", "spec-status");
const fallbackFixture = path.join(repo, "fixtures", "graph", "spec-file-fallback");

// ---------- parseStatusLine ----------

test("S-1: parseStatusLine maps casing/spelling to the canonical word", () => {
  for (const raw of ["In Progress", "in-progress", "In progress", "IN  PROGRESS — x"]) {
    assert.equal(parseStatusLine(raw).word, "In progress", raw);
  }
  assert.equal(parseStatusLine("draft").word, "Draft");
  assert.equal(parseStatusLine("HELD").word, "Held");
  assert.equal(parseStatusLine("**Implemented**").word, "Implemented");
  assert.equal(parseStatusLine("Completed").word, "Completed");
});

test("S-2: legacy words map to Completed and say so; unknown words say so", () => {
  for (const w of ["Complete", "Done", "Shipped"]) {
    const p = parseStatusLine(`${w} — ok`);
    assert.equal(p.word, "Completed");
    assert.equal(p.legacy, w);
    assert.equal(p.unknown, null);
  }
  assert.equal(parseStatusLine("Completed").legacy, null);
  const u = parseStatusLine("Accepted (2026-01-01)");
  assert.equal(u.word, null);
  assert.equal(u.unknown, "Accepted");
  assert.equal(parseStatusLine("Superseded").unknown, "Superseded");
});

test("S-3: note = text after the separator, kept exactly", () => {
  assert.equal(
    parseStatusLine("Completed (2026-09-03) — 73/73 tasks").note,
    "(2026-09-03) — 73/73 tasks",
  );
  assert.equal(parseStatusLine("Draft — waiting").note, "waiting");
  assert.equal(parseStatusLine("Draft – waiting").note, "waiting");
  assert.equal(parseStatusLine("Draft - waiting").note, "waiting");
  assert.equal(parseStatusLine("Draft, amended 2026-09-28 (…)").note, "amended 2026-09-28 (…)");
  assert.equal(parseStatusLine("Draft; later").note, "later");
  assert.equal(parseStatusLine("Draft").note, null);
  assert.equal(parseStatusLine("Done.").note, null);
  const p = parseStatusLine("Completed (2026-09-03) — 73/73 tasks");
  assert.equal(p.raw, "Completed (2026-09-03) — 73/73 tasks");
  assert.equal(parseStatusLine(null).raw, null);
  assert.equal(parseStatusLine(null).word, null);
});

// ---------- deriveStatus ----------

test("S-4: deriveStatus follows the five ordered rules", () => {
  assert.equal(deriveStatus(null), null);
  assert.equal(deriveStatus({ done: 0, total: 0 }), null);
  assert.equal(deriveStatus({ done: 3, total: 3 }), "Implemented");
  assert.equal(deriveStatus({ done: 1, total: 3, held: 2 }), "Held");
  assert.equal(deriveStatus({ done: 0, total: 2, held: 2 }), "Held");
  assert.equal(deriveStatus({ done: 1, total: 3, held: 1 }), "In progress");
  assert.equal(deriveStatus({ done: 1, total: 3 }), "In progress");
  assert.equal(deriveStatus({ done: 0, total: 3, held: 1 }), "Draft");
  assert.equal(deriveStatus({ done: 0, total: 3 }), "Draft");
});

test("S-5: parseFeature counts open [HELD] tasks additively (omitted when 0)", () => {
  const f = (tasks: string): FeatureInput => ({
    id: "001-a",
    number: "001",
    artifacts: ["spec", "tasks"],
    files: { "spec.md": "# A\n", "tasks.md": tasks },
  });
  assert.deepEqual(parseFeature(f("- [x] T1\n- [ ] T2\n")).taskCompletion, { done: 1, total: 2 });
  assert.deepEqual(parseFeature(f("- [x] T1 [HELD]\n- [ ] T2 [HELD]\n- [ ] T3\n")).taskCompletion, {
    done: 1,
    total: 3,
    held: 1,
  });
  assert.deepEqual(parseFeature(f("- [x] T1\r\n- [ ] T2 [HELD]\r\n")).taskCompletion, {
    done: 1,
    total: 2,
    held: 1,
  });
  assert.equal(parseFeature(f("no tasks")).taskCompletion, null);
});

// ---------- rules ----------

function featureOf(
  id: string,
  status: string | null,
  tasks: string | null,
  over: Partial<FeatureInput> = {},
): FeatureInput {
  const spec = status === null ? "# T\n" : `# T\n\n**Status**: ${status}\n`;
  return {
    id,
    number: /^\d{3}/.test(id) ? id.slice(0, 3) : null,
    artifacts: tasks === null ? ["spec"] : ["spec", "tasks"],
    files: { "spec.md": spec, ...(tasks === null ? {} : { "tasks.md": tasks }) },
    ...over,
  };
}
const ALL = "- [x] a\n- [x] b\n";
const SOME = "- [x] a\n- [ ] b\n";
const NONE = "- [ ] a\n- [ ] b\n";
const HELD_ONLY = "- [x] a\n- [ ] b [HELD]\n";

function graphOf(...features: FeatureInput[]): WorkspaceGraph {
  return { projects: [buildProjectGraph("P", "P", features.map(parseFeature), {})] };
}

function check(rule: string, ...features: FeatureInput[]) {
  return runCheck(graphOf(...features), rule);
}

test("S-6: status-present flags a missing spec file or Status line", () => {
  const g = graphOf(featureOf("001-ok", "Draft", NONE), featureOf("002-missing", null, ALL), {
    id: "003-nospec",
    number: "003",
    artifacts: ["tasks"],
    files: { "tasks.md": ALL },
  });
  const r = runCheck(g, "status-present");
  assert.equal(r.ok, false);
  assert.deepEqual(r.violations, [
    "002-missing: no **Status**: line; expected Implemented (or Completed once the lead accepts it)",
    "003-nospec: no spec file; expected Implemented (or Completed once the lead accepts it)",
  ]);
  assert.deepEqual(r.details?.[0], {
    rule: "status-present",
    specId: "002-missing",
    message: "no **Status**: line",
    expected: "Implemented",
    current: null,
  });
  assert.equal(check("status-present", featureOf("001-a", "Draft", null)).ok, true);
});

test("S-7: status-matches-tasks — each mismatch names the expected status", () => {
  const cases: [string, FeatureInput, string][] = [
    ["Draft + all ticked", featureOf("001-a", "Draft", ALL), "Implemented"],
    ["In progress + all ticked", featureOf("001-a", "In progress", ALL), "Implemented"],
    ["Held + all ticked", featureOf("001-a", "Held", ALL), "Implemented"],
    ["missing + all ticked", featureOf("001-a", null, ALL), "Implemented"],
    ["Implemented + open", featureOf("001-a", "Implemented", SOME), "In progress"],
    ["Completed + open", featureOf("001-a", "Completed", NONE), "Draft"],
    ["Held + non-HELD open", featureOf("001-a", "Held", SOME), "In progress"],
    ["Draft + ticked", featureOf("001-a", "Draft", SOME), "In progress"],
    ["In progress + zero ticked", featureOf("001-a", "In progress", NONE), "Draft"],
    ["missing + open", featureOf("001-a", null, SOME), "In progress"],
    ["unrecognised word", featureOf("001-a", "Accepted", SOME), "In progress"],
  ];
  for (const [label, feature, expected] of cases) {
    const r = check("status-matches-tasks", feature);
    assert.equal(r.ok, false, label);
    assert.equal(r.details?.[0].expected, expected, label);
    assert.match(r.violations[0], new RegExp(`^001-a: .*; expected ${expected}`), label);
  }
  const lead = check("status-matches-tasks", featureOf("001-a", "Draft", ALL)).violations[0];
  assert.match(lead, /\(or Completed once the lead accepts it\)$/);
  assert.match(
    check("status-matches-tasks", featureOf("001-a", "Accepted", SOME)).violations[0],
    /unrecognised status word 'Accepted'/,
  );
});

test("S-8: status-matches-tasks — OK cases, legacy words, no-task specs", () => {
  assert.equal(check("status-matches-tasks", featureOf("001-a", "Completed", ALL)).ok, true);
  assert.equal(check("status-matches-tasks", featureOf("001-a", "Implemented", ALL)).ok, true);
  assert.equal(check("status-matches-tasks", featureOf("001-a", "Held — x", HELD_ONLY)).ok, true);
  assert.equal(check("status-matches-tasks", featureOf("001-a", "In Progress", SOME)).ok, true);
  assert.equal(check("status-matches-tasks", featureOf("001-a", "Draft", NONE)).ok, true);
  // no tasks.md / zero tasks: skipped (has-tasks covers it)
  assert.equal(check("status-matches-tasks", featureOf("001-a", "Implemented", null)).ok, true);
  assert.equal(check("status-matches-tasks", featureOf("001-a", "Implemented", "none")).ok, true);

  const legacy = check("status-matches-tasks", featureOf("001-a", "Done", ALL));
  assert.equal(legacy.ok, false);
  assert.equal(
    legacy.violations[0],
    "001-a: legacy word 'Done' read as Completed; the lead should write Completed",
  );
  assert.equal(legacy.details?.[0].expected, "Completed");
  // A legacy word with open tasks is a task mismatch that still says it was mapped.
  const open = check("status-matches-tasks", featureOf("001-a", "Shipped", SOME)).violations[0];
  assert.match(open, /legacy word 'Shipped' read as Completed/);
  assert.match(open, /expected In progress/);
});

test("S-9: has-tasks — past-Draft statuses need tasks; Draft/missing are exempt", () => {
  for (const status of ["In progress", "Held", "Implemented", "Completed", "Done"]) {
    const r = check("has-tasks", featureOf("001-a", status, null));
    assert.equal(r.ok, false, status);
  }
  assert.match(
    check("has-tasks", featureOf("001-a", "Done", null)).violations[0],
    /legacy word 'Done' read as Completed/,
  );
  assert.equal(check("has-tasks", featureOf("001-a", "Draft", null)).ok, true);
  assert.equal(check("has-tasks", featureOf("001-a", null, null)).ok, true);
  assert.equal(check("has-tasks", featureOf("001-a", "Implemented", ALL)).ok, true);
  // tasks.md with zero tasks counts as no tasks.
  assert.equal(check("has-tasks", featureOf("001-a", "Implemented", "# Tasks\n")).ok, false);
});

test("S-10: unique-numbers names every colliding folder and the others", () => {
  const r = check(
    "unique-numbers",
    featureOf("003-b", "Draft", null),
    featureOf("003-a", "Draft", null),
    featureOf("001-x", "Draft", null),
  );
  assert.equal(r.ok, false);
  assert.deepEqual(r.violations, [
    "003-a: feature number 003 is also used by 003-b",
    "003-b: feature number 003 is also used by 003-a",
  ]);
  assert.equal(check("unique-numbers", featureOf("001-x", "Draft", null)).ok, true);
});

test("S-11: rule lists — all, comma lists, dedupe, unknown fails closed", () => {
  assert.deepEqual(resolveCheckRules("all").rules, [
    "status-present",
    "status-matches-tasks",
    "unique-numbers",
    "has-tasks",
  ]);
  assert.deepEqual(resolveCheckRules("has-tasks, no-orphans,has-tasks").rules, [
    "has-tasks",
    "no-orphans",
  ]);
  assert.deepEqual(resolveCheckRules("all,no-orphans").rules.length, 5);

  const g = graphOf(featureOf("001-a", "Draft", ALL), featureOf("001-b", "Implemented", null));
  const all = runCheck(g, "all");
  assert.equal(all.rule, "all");
  assert.equal(all.ok, false);
  assert.equal(all.results?.length, 4);
  assert.ok(all.violations.every((v) => /^\[[a-z-]+\] /.test(v)));
  assert.equal(all.violations.length, all.details?.length);
  assert.ok(all.violations.some((v) => v.startsWith("[unique-numbers] 001-a:")));
  assert.ok(all.violations.some((v) => v.startsWith("[has-tasks] 001-b:")));
  // `all` leaves out no-orphans even though both specs are orphans.
  assert.ok(!all.violations.some((v) => v.startsWith("[no-orphans]")));

  const list = runCheck(g, "has-tasks,no-orphans");
  assert.equal(list.results?.map((r) => r.rule).join(), "has-tasks,no-orphans");
  assert.ok(list.violations.some((v) => v === "[no-orphans] 001-a"));

  // A single rule keeps today's shape (plus details); no `results`.
  const one = runCheck(g, "has-tasks");
  assert.equal(one.results, undefined);
  assert.equal(one.rule, "has-tasks");

  const bad = runCheck(g, "has-tasks,nope");
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.violations, []);
  assert.match(bad.error ?? "", /^Unknown rule "nope"\. Known rules: .*has-tasks, all$/);
  assert.equal(runCheck(g, "all,nope").ok, false);
});

test("S-12: formatText shows per-rule lines for a multi-rule run", () => {
  const out = formatText(
    toEnvelope("check", runCheck(graphOf(featureOf("001-a", "Draft", ALL)), "all"), []),
  );
  assert.match(out, /check "all": FAIL/);
  assert.match(out, /rule status-present: ok/);
  assert.match(out, /rule status-matches-tasks: 1 violation\b/);
  assert.match(
    out,
    /violation: \[status-matches-tasks\] 001-a: status is Draft but all 2 tasks are ticked/,
  );
});

// ---------- planStatusFix ----------

const specWith = (status: string, nl = "\n", extra = "  "): string =>
  [
    "# Feature Specification: X",
    "",
    `**Feature Branch**: \`x\`${extra}`,
    `**Created**: 2026-01-01${extra}`,
    `**Status**: ${status}${extra}`,
    "**Input**: foo",
    "",
    "Body",
    "",
  ].join(nl);

function plan(text: string, derived: StatusWord | null, tasks = { done: 1, total: 2 }) {
  return planStatusFix(text, parseStatusLine(extractStatus(text)), derived, tasks);
}

test("S-13: planStatusFix replaces only the Status line, keeping the hard break", () => {
  const t = specWith("Draft");
  const p = plan(t, "Implemented");
  assert.equal(p.action, "replace");
  assert.equal(p.line, 5);
  assert.equal(p.newText, t.replace("**Status**: Draft  ", "**Status**: Implemented  "));
  assert.equal(plan(t, "Draft").action, "none");
});

test("S-14: planStatusFix keeps the note only when the canonical word stays", () => {
  const kept = plan(specWith("In Progress — wiring up"), "In progress");
  assert.equal(kept.action, "replace");
  assert.match(kept.newText ?? "", /\*\*Status\*\*: In progress — wiring up {2}\n/);
  const dropped = plan(specWith("Implemented (code complete) — x"), "In progress");
  assert.match(dropped.newText ?? "", /\*\*Status\*\*: In progress {2}\n/);
  assert.doesNotMatch(dropped.newText ?? "", /code complete/);
  assert.match(plan(specWith("Accepted"), "Draft").newText ?? "", /\*\*Status\*\*: Draft {2}\n/);
});

test("S-15: planStatusFix never touches Completed or legacy Completed; never writes Completed", () => {
  const done = plan(specWith("Completed (2026-09-03) — x"), "Implemented", { done: 2, total: 2 });
  assert.equal(done.action, "none");
  const open = plan(specWith("Completed — x"), "In progress", { done: 1, total: 4 });
  assert.equal(open.action, "report");
  assert.equal(open.newText, undefined);
  assert.match(open.reason, /Completed but 3 tasks are open — for the lead/);
  const legacy = plan(specWith("Done"), "Implemented", { done: 2, total: 2 });
  assert.equal(legacy.action, "report");
  assert.match(legacy.reason, /legacy word 'Done'/);
  for (const d of ["Draft", "In progress", "Held", "Implemented"] as const) {
    const p = plan(specWith("Accepted"), d);
    assert.doesNotMatch(p.newText ?? "", /Completed/);
  }
});

test("S-16: planStatusFix with no tasks: none, plus a report when past Draft", () => {
  const a = plan(specWith("Implemented"), null);
  assert.equal(a.action, "none");
  assert.match(a.report ?? "", /no tasks/);
  const b = plan(specWith("Draft"), null);
  assert.equal(b.action, "none");
  assert.equal(b.report, undefined);
});

test("S-17: planStatusFix inserts after Created, else Feature Branch, else first metadata", () => {
  const base = (lines: string[]): string => ["# T", "", ...lines, "", "Body", ""].join("\n");
  const created = base(["**Feature Branch**: `b`  ", "**Created**: 2026  ", "**Input**: i"]);
  const p1 = plan(created, "Implemented");
  assert.equal(p1.action, "insert");
  assert.equal(
    p1.newText,
    base([
      "**Feature Branch**: `b`  ",
      "**Created**: 2026  ",
      "**Status**: Implemented  ",
      "**Input**: i",
    ]),
  );
  assert.equal(p1.line, 5);

  const branch = base(["**Feature Branch**: `b`  ", "**Input**: i"]);
  assert.equal(
    plan(branch, "Draft").newText,
    base(["**Feature Branch**: `b`  ", "**Status**: Draft  ", "**Input**: i"]),
  );

  const other = base(["**Input**: i  ", "**Owner**: me"]);
  assert.equal(
    plan(other, "Draft").newText,
    base(["**Status**: Draft  ", "**Input**: i  ", "**Owner**: me"]),
  );

  // Last line of the block gets no hard break; a bare spec gets a blank-separated line.
  const last = base(["**Feature Branch**: `b`  ", "**Created**: 2026"]);
  assert.equal(
    plan(last, "Draft").newText,
    base(["**Feature Branch**: `b`  ", "**Created**: 2026", "**Status**: Draft"]),
  );
  assert.equal(plan("# T\n\nProse\n", "Draft").newText, "# T\n\n**Status**: Draft\n\nProse\n");
  assert.equal(plan("# T\nProse\n", "Draft").newText, "# T\n\n**Status**: Draft\n\nProse\n");
  assert.equal(plan("# T", "Draft").newText, "# T\n\n**Status**: Draft");
  // No title: cannot place it.
  assert.equal(plan("just text\n", "Draft").action, "report");
});

test("S-17b: an inline header status is read, never rewritten, and reported", () => {
  const t =
    "# T\n\n**Created**: 2026-11-26 · **Status**: Draft, for review\n**Input**: i\n\n## Why\n";
  const mismatch = plan(t, "In progress");
  assert.equal(mismatch.action, "report");
  assert.equal(mismatch.newText, undefined);
  assert.equal(
    mismatch.reason,
    "inline status on line 3 says Draft; expected In progress — edit by hand (that line also holds other metadata)",
  );
  assert.equal(plan(t, "Draft").action, "none");
  // Completed guards are unchanged for inline statuses.
  const done = "# T\n\n**Created**: 1 · **Status**: Completed (2026)\n";
  assert.equal(plan(done, "In progress", { done: 1, total: 3 }).action, "report");
  assert.equal(plan(done, "Implemented", { done: 2, total: 2 }).action, "none");
  // A spec with no status at all still takes the insert path (no inline note).
  const none = plan("# T\n\n**Created**: 1\n", "Draft");
  assert.equal(none.action, "insert");
  assert.equal(none.report, undefined);
});

test("S-17c: findStatus — inline only in the header; its own line wins; body prose never matches", () => {
  const inline = findStatus("# T\n\n**Created**: 2026-11-26 · **Status**: Draft, for review\n");
  assert.deepEqual(inline, { value: "Draft, for review", inline: true, line: 2 });
  assert.equal(findStatus("# T\n**A**: 1 · **Status**: Held | **Owner**: x\n")?.value, "Held");
  assert.equal(
    findStatus("# T\n**A**: 1 | **Status**: Held — why · **B**: 2\n")?.value,
    "Held — why",
  );
  // own line takes precedence over an earlier inline one
  const both = findStatus("# T\n**A**: 1 · **Status**: Draft\n**Status**: Implemented\n");
  assert.deepEqual(both, { value: "Implemented", inline: false, line: 2 });
  // after the first `## ` heading nothing inline is read
  assert.equal(findStatus("# T\n\n## Notes\n\nset **Status**: Draft later\n"), null);
  assert.equal(findStatus("# T\n\n**Created**: 1\n\n## Why\nx · **Status**: Draft\n"), null);
  assert.equal(findStatus("# T\n\n**Created**: 1\n"), null);
  assert.equal(findStatus(""), null);
});

test("S-17d: the node carries statusInline and status checks note it", () => {
  const spec = (header: string): FeatureInput => ({
    id: "001-a",
    number: "001",
    artifacts: ["spec", "tasks"],
    files: { "spec.md": `# T\n\n${header}\n\n## Why\nbody\n`, "tasks.md": SOME },
  });
  const f = parseFeature(spec("**Created**: 1 · **Status**: Draft — x"));
  assert.equal(f.status, "Draft — x");
  assert.equal(f.statusInline, true);
  assert.equal(parseFeature(spec("**Status**: Draft")).statusInline, undefined);
  const g = { projects: [buildProjectGraph("P", "P", [f], {})] };
  assert.equal(g.projects[0].nodes[0].statusInline, true);
  assert.equal(runCheck(g, "status-present").ok, true);
  const m = runCheck(g, "status-matches-tasks");
  assert.equal(
    m.violations[0],
    "001-a: status is Draft but 1 of 2 tasks are ticked (inline status); expected In progress",
  );
  const ok = parseFeature(spec("**Created**: 1 · **Status**: In progress"));
  assert.equal(
    runCheck({ projects: [buildProjectGraph("P", "P", [ok], {})] }, "status-matches-tasks").ok,
    true,
  );
});

test("S-18: planStatusFix preserves CRLF and a missing final newline", () => {
  const crlf = specWith("Draft", "\r\n");
  const p = plan(crlf, "Implemented");
  assert.equal(p.newText, crlf.replace("Status**: Draft", "Status**: Implemented"));
  assert.ok(!/(^|[^\r])\n/.test(p.newText ?? ""), "every line ending stays CRLF");

  const ins = plan(["# T", "", "**Created**: 1  ", "**Input**: i", ""].join("\r\n"), "Draft");
  assert.equal(
    ins.newText,
    ["# T", "", "**Created**: 1  ", "**Status**: Draft  ", "**Input**: i", ""].join("\r\n"),
  );

  const noNl = "# T\n\n**Status**: Draft";
  assert.equal(plan(noNl, "In progress").newText, "# T\n\n**Status**: In progress");
  const noNlBlock = "# T\n\n**Created**: 1";
  assert.equal(plan(noNlBlock, "Draft").newText, "# T\n\n**Created**: 1\n**Status**: Draft");
});

test("S-19: unifiedDiff — headers, 3 lines of context, no-newline marker, empty when equal", () => {
  const old = ["a", "b", "c", "d", "e", "f", "g", "h", "i", ""].join("\n");
  const neu = old.replace("e\n", "E\n");
  assert.equal(
    unifiedDiff("specs/x/spec.md", old, neu),
    [
      "--- a/specs/x/spec.md",
      "+++ b/specs/x/spec.md",
      "@@ -2,7 +2,7 @@",
      " b",
      " c",
      " d",
      "-e",
      "+E",
      " f",
      " g",
      " h",
      "",
    ].join("\n"),
  );
  assert.equal(unifiedDiff("p", old, old), "");
  const d = unifiedDiff("p", "a\nb", "a\nB");
  assert.match(d, /-b\n\\ No newline at end of file\n\+B\n\\ No newline at end of file\n$/);
  assert.match(unifiedDiff("p", "a\r\nb\r\n", "a\r\nB\r\n"), /-b\r\n\+B\r\n/);
});

// ---------- *.spec.md resolution ----------

test("S-20: spec file resolution — spec.md wins; single <name>.spec.md is used; several warn", () => {
  const plain = parseFeature({
    id: "001-p",
    number: "001",
    artifacts: ["spec", "x.spec.md"],
    files: { "spec.md": "# Plain\n\n**Status**: Draft\n", "x.spec.md": "# Other\n" },
    dir: "specs/001-p",
  });
  assert.equal(plain.title, "Plain");
  assert.equal(plain.specFile, "specs/001-p/spec.md");

  const single = parseFeature({
    id: "002-s",
    number: "002",
    artifacts: ["only-one.spec.md"],
    files: { "only-one.spec.md": "# Single\n\n**Status**: Implemented\n" },
    dir: "specs/002-s",
  });
  assert.equal(single.title, "Single");
  assert.equal(single.status, "Implemented");
  assert.equal(single.completeness.spec, true);
  assert.equal(single.specFile, "specs/002-s/only-one.spec.md");
  assert.deepEqual(single.warnings, []);

  const many = parseFeature({
    id: "003-m",
    number: "003",
    artifacts: ["b.spec.md", "a.spec.md"],
    files: {},
    dir: "specs/003-m",
  });
  assert.equal(many.completeness.spec, false);
  assert.equal(many.specFile, undefined);
  assert.equal(many.title, "003-m");
  assert.equal(many.warnings.length, 1);
  assert.equal(many.warnings[0].code, "ambiguous-spec-file");
  assert.equal(many.warnings[0].featureId, "003-m");

  // Without a dir there is no path to expose; nothing else changes.
  const nodir = parseFeature({ id: "001-n", number: "001", artifacts: ["spec"], files: {} });
  assert.equal(nodir.specFile, undefined);
  assert.equal(nodir.completeness.spec, true);
});

test("S-21: nodeScan reads <name>.spec.md; spec.md folders are unchanged", () => {
  const g = buildWorkspaceGraph(scanRoot(fallbackFixture), {});
  const nodes = Object.fromEntries(g.projects[0].nodes.map((n) => [n.id, n]));
  assert.equal(nodes["001-plain"].title, "Plain");
  assert.equal(nodes["001-plain"].status, "Draft");
  assert.equal(nodes["001-plain"].specFile, "specs/001-plain/spec.md");
  assert.equal(nodes["002-single"].title, "Single companion file");
  assert.equal(nodes["002-single"].status, "Implemented");
  assert.equal(nodes["002-single"].completeness.spec, true);
  assert.equal(nodes["002-single"].specFile, "specs/002-single/a-name.spec.md");
  assert.equal(nodes["003-ambiguous"].completeness.spec, false);
  assert.equal(nodes["003-ambiguous"].specFile, undefined);
  assert.ok(
    g.projects[0].warnings.some(
      (w) => w.code === "ambiguous-spec-file" && w.featureId === "003-ambiguous",
    ),
  );
  // The rules see it: status-present reports the ambiguous folder.
  const r = runCheck(g, "status-present");
  assert.deepEqual(r.violations, [
    "003-ambiguous: no spec file used (several *.spec.md and no spec.md)",
  ]);
});

test("S-22: the spec-status fixture drives every rule as documented", () => {
  const g = buildWorkspaceGraph(scanRoot(statusFixture), {});
  const r = runCheck(g, "all");
  const has = (rule: string, id: string): boolean =>
    r.violations.some((v) => v.startsWith(`[${rule}] ${id}:`));
  assert.ok(has("status-matches-tasks", "001-all-ticked-draft"));
  assert.ok(has("status-present", "002-all-ticked-no-status"));
  assert.ok(has("status-matches-tasks", "003-implemented-open"));
  assert.ok(has("status-matches-tasks", "004-completed-open"));
  assert.ok(!r.violations.some((v) => v.includes("005-completed-done")));
  assert.ok(has("status-matches-tasks", "006-legacy-done"));
  assert.ok(!r.violations.some((v) => v.includes("007-held-ok")));
  assert.ok(has("status-matches-tasks", "008-held-not-held"));
  assert.ok(!r.violations.some((v) => v.includes("009-inprogress-casing")));
  assert.ok(has("has-tasks", "010-no-tasks-implemented"));
  assert.ok(has("unique-numbers", "011-dup-a") && has("unique-numbers", "011-dup-b"));
  assert.ok(has("status-matches-tasks", "012-slug-spec"));
  assert.ok(has("status-matches-tasks", "013-crlf"));
  assert.ok(has("status-present", "017-no-spec-file"));
  // inline header statuses: present; judged normally with a note; matching one passes
  assert.ok(!has("status-present", "018-inline-mismatch"));
  assert.match(
    r.violations.find((v) => v.includes("018-inline-mismatch")) ?? "",
    /\(inline status\); expected In progress/,
  );
  assert.ok(!r.violations.some((v) => v.includes("019-inline-match")));
  // body prose that looks like a status is not read
  assert.ok(has("status-present", "020-body-looks-inline"));
});
