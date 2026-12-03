import {
  buildWorkspaceGraph,
  getGraph,
  orphans,
  runCheck,
  specRelationships,
  specsForFile,
  statusSummary,
  toEnvelope,
  type GraphOptions,
  type QueryKind,
  type QueryResult,
  type Warning,
  warningsFor,
} from "../core/index.js";
import { scanRoot } from "./nodeScan.js";

/** Everything a surface (CLI or MCP) needs to answer one query. */
export interface RunQueryInput {
  readonly root: string;
  readonly kind: QueryKind;
  readonly specId?: string;
  /** For kind "file": the file path to reverse-look-up (workspace-root-relative). */
  readonly path?: string;
  readonly rule?: string;
  readonly projectId?: string | null;
  readonly options?: Partial<GraphOptions>;
}

/**
 * Shared adapter path used by BOTH the CLI and the MCP server, so the two surfaces return
 * identical envelopes (CLI/MCP equivalence). Read-only: scans via node:fs, builds via the
 * pure core, queries, and wraps in the versioned envelope. Never throws.
 */
export function runQuery(input: RunQueryInput): QueryResult {
  const snapshots = scanRoot(input.root);
  // Agent surfaces default the risky bare-number tier OFF (opt-in via options.bareNumbers: true);
  // the map UI keeps the core default (DEFAULT_GRAPH_OPTIONS.bareNumbers = true).
  const graph = buildWorkspaceGraph(snapshots, { bareNumbers: false, ...input.options });
  const scope = { projectId: input.projectId ?? null };
  const warnings: Warning[] = graph.projects.flatMap((p) => [...p.warnings]);

  switch (input.kind) {
    case "graph":
      return toEnvelope("graph", getGraph(graph, scope), warnings);
    case "spec": {
      const specId = input.specId ?? "";
      return toEnvelope(
        "spec",
        specRelationships(graph, specId, scope),
        warningsFor(warnings, [specId]),
      );
    }
    case "file": {
      const data = specsForFile(graph, input.path ?? "", scope);
      return toEnvelope(
        "file",
        data,
        warningsFor(
          warnings,
          data.matches.map((m) => m.specId),
        ),
      );
    }
    case "status":
      return toEnvelope("status", statusSummary(graph, scope), warnings);
    case "orphans":
      return toEnvelope("orphans", orphans(graph, scope), warnings);
    case "check":
      return toEnvelope("check", runCheck(graph, input.rule ?? "no-orphans", scope), warnings);
    default:
      return toEnvelope("graph", getGraph(graph, scope), warnings);
  }
}
