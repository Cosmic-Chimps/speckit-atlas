import type { SpecNode, WorkspaceGraph } from "../model/types.js";
import { orphans, scopedProjects } from "./queries.js";
import { deriveStatus, isPastDraft, parseStatusLine, type StatusWord } from "./status.js";
import type { CheckDetail, CheckResult, QueryScope } from "./types.js";

/**
 * Check rules (feature 004 + spec-status). Pure, total, deterministic. The status rules compare a
 * spec's `**Status**:` word with the status its tasks.md implies (see status.ts).
 */

/** Every rule `runCheck` understands. */
export const KNOWN_CHECK_RULES = [
  "no-orphans",
  "status-present",
  "status-matches-tasks",
  "unique-numbers",
  "has-tasks",
] as const;
export type CheckRuleName = (typeof KNOWN_CHECK_RULES)[number];

/** What `--rule all` runs: every rule except `no-orphans` (being unlinked is often fine). */
export const CHECK_ALL_RULES: readonly CheckRuleName[] = [
  "status-present",
  "status-matches-tasks",
  "unique-numbers",
  "has-tasks",
];

/** The one message every surface (core, CLI, MCP) uses for an unknown check rule. */
export function unknownRuleMessage(rule: string): string {
  return `Unknown rule "${rule}". Known rules: ${KNOWN_CHECK_RULES.join(", ")}, all`;
}

/**
 * Expand a rule input: one rule, a comma-separated list, or `all`. Names are trimmed and
 * de-duplicated (first occurrence wins); `unknown` lists every name that is not a rule.
 */
export function resolveCheckRules(input: string): {
  rules: CheckRuleName[];
  unknown: string[];
} {
  const rules: CheckRuleName[] = [];
  const unknown: string[] = [];
  const known = KNOWN_CHECK_RULES as readonly string[];
  const add = (r: CheckRuleName): void => {
    if (!rules.includes(r)) {
      rules.push(r);
    }
  };
  for (const part of String(input ?? "").split(",")) {
    const name = part.trim();
    if (name === "all") {
      CHECK_ALL_RULES.forEach(add);
    } else if (known.includes(name)) {
      add(name as CheckRuleName);
    } else {
      unknown.push(name);
    }
  }
  return { rules, unknown };
}

/**
 * Evaluate one rule, a comma-separated list, or `all`. An unknown name anywhere FAILS CLOSED:
 * `ok: false` with an `error` naming the known rules, so a typo can never pass a CI gate.
 * Never throws (Q-5). A single rule returns `{ rule, ok, violations, details }`; several return
 * the combined result (violations prefixed `[rule] `) plus the per-rule `results`.
 */
export function runCheck(graph: WorkspaceGraph, rule: string, scope?: QueryScope): CheckResult {
  const { rules, unknown } = resolveCheckRules(rule);
  if (unknown.length > 0 || rules.length === 0) {
    return { rule, ok: false, violations: [], error: unknownRuleMessage(unknown[0] ?? rule) };
  }
  let results: CheckResult[];
  try {
    results = rules.map((r) => runOne(graph, r, scope));
  } catch {
    return { rule, ok: false, violations: [], error: `Check "${rule}" could not be evaluated.` };
  }
  if (results.length === 1) {
    return results[0];
  }
  return {
    rule,
    ok: results.every((r) => r.ok),
    violations: results.flatMap((r) => r.violations.map((v) => `[${r.rule}] ${v}`)),
    details: results.flatMap((r) => r.details ?? []),
    results,
  };
}

interface Finding {
  readonly specId: string;
  readonly message: string;
  readonly expected?: string | null;
  readonly current?: string | null;
  /** Text appended after the expected status in the violation line. */
  readonly hint?: string;
  /** True when `message` already says what to write, so the line gets no `; expected` suffix. */
  readonly inline?: boolean;
  /** Replaces the computed `; expected ...` suffix (for rules whose expectation is not a status). */
  readonly tail?: string;
}

function runOne(graph: WorkspaceGraph, rule: CheckRuleName, scope?: QueryScope): CheckResult {
  if (rule === "no-orphans") {
    const ids = orphans(graph, scope).orphans;
    return {
      rule,
      ok: ids.length === 0,
      violations: ids,
      details: ids.map((specId) => ({ rule, specId, message: "no relationships" })),
    };
  }
  const nodes = sortedNodes(graph, scope);
  let findings: Finding[];
  switch (rule) {
    case "status-present":
      findings = nodes.flatMap(statusPresent);
      break;
    case "status-matches-tasks":
      findings = nodes.flatMap(statusMatchesTasks);
      break;
    case "has-tasks":
      findings = nodes.flatMap(hasTasks);
      break;
    default:
      findings = uniqueNumbers(graph, scope);
  }
  const details: CheckDetail[] = findings.map((f) => ({
    rule,
    specId: f.specId,
    message: f.message,
    expected: f.expected ?? null,
    current: f.current ?? null,
  }));
  const violations = findings.map((f) => {
    const suffix =
      f.tail !== undefined
        ? f.tail
        : !f.inline && f.expected
          ? `; expected ${f.expected}${f.hint ? ` ${f.hint}` : ""}`
          : "";
    return `${f.specId}: ${f.message}${suffix}`;
  });
  return { rule, ok: findings.length === 0, violations, details };
}

function sortedNodes(graph: WorkspaceGraph, scope?: QueryScope): SpecNode[] {
  return scopedProjects(graph, scope).flatMap((p) =>
    [...p.nodes].sort((a, b) => a.id.localeCompare(b.id)),
  );
}

const LEAD_HINT = "(or Completed once the lead accepts it)";

function statusPresent(n: SpecNode): Finding[] {
  const derived = deriveStatus(n.taskCompletion);
  const expected = derived ?? undefined;
  const hint = derived === "Implemented" ? LEAD_HINT : undefined;
  if (!n.completeness.spec) {
    const ambiguous = n.warnings.some((w) => w.code === "ambiguous-spec-file");
    return [
      {
        specId: n.id,
        message: ambiguous
          ? "no spec file used (several *.spec.md and no spec.md)"
          : "no spec file",
        expected,
        hint,
        current: null,
      },
    ];
  }
  if (n.status === null) {
    return [{ specId: n.id, message: "no **Status**: line", expected, hint, current: null }];
  }
  return [];
}

function statusMatchesTasks(n: SpecNode): Finding[] {
  const derived = deriveStatus(n.taskCompletion);
  const tc = n.taskCompletion;
  if (derived === null || !tc) {
    return []; // no tasks: has-tasks covers it
  }
  const p = parseStatusLine(n.status);
  const open = tc.total - tc.done;
  const current = n.status;
  const shown = p.legacy ?? p.word ?? "";
  const legacyNote = p.legacy ? ` (legacy word '${p.legacy}' read as Completed)` : "";
  const tag = n.statusInline ? " (inline status)" : "";
  const f = (message: string, expected: StatusWord, hint?: string): Finding[] => [
    { specId: n.id, message: message + tag, expected, current, hint },
  ];

  if (p.raw === null) {
    return f(
      `no Status line, but tasks say ${derived} (${tc.done}/${tc.total} ticked)`,
      derived,
      derived === "Implemented" ? LEAD_HINT : undefined,
    );
  }
  if (p.word === null) {
    return f(`unrecognised status word '${p.unknown ?? p.raw}'`, derived);
  }
  if (derived === "Implemented") {
    if (p.word === "Implemented") {
      return [];
    }
    if (p.word === "Completed") {
      if (p.legacy) {
        return [
          {
            specId: n.id,
            message: `legacy word '${p.legacy}' read as Completed; the lead should write Completed${tag}`,
            expected: "Completed",
            current,
            inline: true,
          },
        ];
      }
      return [];
    }
    return f(`status is ${shown} but all ${tc.total} tasks are ticked`, "Implemented", LEAD_HINT);
  }
  if (p.word === derived) {
    return [];
  }
  if (p.word === "Implemented" || p.word === "Completed") {
    return f(
      `status is ${shown} but ${open} of ${tc.total} tasks ${open === 1 ? "is" : "are"} open${legacyNote}`,
      derived,
    );
  }
  if (p.word === "Held") {
    const notHeld = open - (tc.held ?? 0);
    return f(`status is Held but ${notHeld} open task(s) are not marked [HELD]`, derived);
  }
  if (p.word === "Draft") {
    return f(`status is Draft but ${tc.done} of ${tc.total} tasks are ticked`, derived);
  }
  if (tc.done === 0) {
    return f(`status is In progress but no tasks are ticked`, derived);
  }
  return f(`status is ${shown} but tasks say ${derived}`, derived);
}

function hasTasks(n: SpecNode): Finding[] {
  const p = parseStatusLine(n.status);
  if (!isPastDraft(p.word) || n.taskCompletion !== null) {
    return [];
  }
  const shown = p.legacy ?? p.word ?? "";
  const what = n.completeness.tasks ? "tasks.md has no tasks" : "there is no tasks.md";
  const legacyNote = p.legacy ? ` (legacy word '${p.legacy}' read as Completed)` : "";
  return [
    {
      specId: n.id,
      message: `status is ${shown} but ${what}${legacyNote}`,
      current: n.status,
      tail: "; expected tasks.md with at least one task",
    },
  ];
}

function uniqueNumbers(graph: WorkspaceGraph, scope?: QueryScope): Finding[] {
  const out: Finding[] = [];
  for (const p of scopedProjects(graph, scope)) {
    const byId = new Map(p.nodes.map((n) => [n.id, n]));
    for (const w of p.warnings) {
      if (w.code !== "ambiguous-number") {
        continue;
      }
      const ids = [...(w.featureIds ?? [])].sort((a, b) => a.localeCompare(b));
      for (const id of ids) {
        const num = /^(\d{3})-/.exec(id)?.[1] ?? "?";
        const others = ids.filter((x) => x !== id);
        out.push({
          specId: id,
          message: `feature number ${num} is also used by ${others.join(", ")}`,
          current: byId.get(id)?.status ?? null,
        });
      }
    }
  }
  return out.sort((a, b) => a.specId.localeCompare(b.specId));
}
