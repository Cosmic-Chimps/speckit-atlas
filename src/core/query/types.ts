import type {
  ProjectGraph,
  RelationEdge,
  SpecNode,
  Warning,
  WorkspaceGraph,
} from "../model/types.js";

/**
 * Query layer types (feature 004). Plain, JSON-serializable, no vscode/DOM/Node imports.
 * The heuristic `GraphOptions` are applied by the adapter at build time (buildWorkspaceGraph);
 * these pure query functions operate on the already-built graph + a projectId scope.
 */

export type QueryKind = "graph" | "spec" | "status" | "orphans" | "check" | "file";

/** Filters the built graph. Options are NOT here — they are applied before building. */
export interface QueryScope {
  readonly projectId?: string | null;
}

export interface SpecRelationships {
  readonly spec: SpecNode | null;
  readonly found: boolean;
  readonly dependsOn: readonly RelationEdge[];
  readonly dependedOnBy: readonly RelationEdge[];
}

export interface StatusRow {
  readonly id: string;
  readonly projectId: string;
  readonly status: string | null;
  readonly done: number | null;
  readonly total: number | null;
}

export interface StatusSummary {
  readonly perSpec: readonly StatusRow[];
  readonly aggregate: {
    readonly specs: number;
    readonly byStatus: Readonly<Record<string, number>>;
    readonly tasksDone: number;
    readonly tasksTotal: number;
  };
}

export interface Orphans {
  readonly orphans: readonly string[];
}

/** Feature 013 — how a file matched a spec's declared code references. */
export type MatchKind = "exact" | "folder";

/** Feature 013 — one spec that references the queried file (flat projection of a SpecNode). */
export interface RelatedSpec {
  readonly specId: string;
  readonly projectId: string;
  readonly title: string;
  readonly status: string | null;
  readonly matchKind: MatchKind;
}

/** Feature 013 — reverse lookup result: the normalized query path + its ordered matches. */
export interface SpecsForFile {
  readonly path: string;
  readonly matches: readonly RelatedSpec[];
}

/** One structured finding of a check rule, for agents (additive; `violations` stays the contract). */
export interface CheckDetail {
  readonly rule: string;
  readonly specId: string;
  /** What is wrong, without the spec id or the expected status. */
  readonly message: string;
  /** The status the spec should have, when the rule can say; else null/absent. */
  readonly expected?: string | null;
  /** The spec's current Status value as written; null when it has none. */
  readonly current?: string | null;
}

export interface CheckResult {
  /** The rule input as given: one rule, a comma-separated list, or `all`. */
  readonly rule: string;
  readonly ok: boolean;
  /**
   * `"<spec-id>: <what is wrong>; expected <Status>"` for the status rules, bare spec ids for
   * `no-orphans`. For a multi-rule run, every line is prefixed `"[rule] "`.
   */
  readonly violations: readonly string[];
  /** Structured findings, one per violation. Absent when the check could not be evaluated. */
  readonly details?: readonly CheckDetail[];
  /** Multi-rule runs only: the per-rule results, in run order. */
  readonly results?: readonly CheckResult[];
  /**
   * Set only when the check could not be evaluated (an unknown `rule`); then `ok` is `false`
   * (fail closed) and `violations` is empty. Absent for a rule that ran.
   */
  readonly error?: string;
}

/** The versioned, machine-readable envelope every query returns. */
export interface QueryResult {
  readonly schemaVersion: 1;
  readonly kind: QueryKind;
  readonly data:
    | WorkspaceGraph
    | ProjectGraph
    | SpecRelationships
    | StatusSummary
    | Orphans
    | CheckResult
    | SpecsForFile;
  readonly warnings: readonly Warning[];
}
