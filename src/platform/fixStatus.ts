import * as fs from "node:fs";
import * as path from "node:path";
import {
  buildWorkspaceGraph,
  deriveStatus,
  extractStatus,
  parseStatusLine,
  planStatusFix,
  unifiedDiff,
  type StatusFixPlan,
} from "../core/index.js";
import { scanRoot } from "./nodeScan.js";

/**
 * `fix-status` planning — READ-ONLY. It scans and reads spec files, plans the Status-line fix with
 * the pure core, and renders unified diffs. It never writes a file: the user applies the diff
 * (`speckit-atlas fix-status | git apply`).
 */

export interface FixStatusInput {
  readonly root: string;
  readonly projectId?: string | null;
  /** Limit to these spec ids; empty/absent means every spec. */
  readonly specIds?: readonly string[];
}

export interface FixStatusEntry {
  readonly specId: string;
  readonly projectId: string;
  /** The spec file, relative to `root` with `/` separators; null when the spec has none. */
  readonly file: string | null;
  readonly plan: StatusFixPlan;
  /** Unified diff for this file ("" unless the plan replaces or inserts). */
  readonly diff: string;
}

export interface FixStatusResult {
  readonly entries: readonly FixStatusEntry[];
  /** Requested spec ids that matched no spec in scope. */
  readonly unknownIds: readonly string[];
}

export function planFixStatus(input: FixStatusInput): FixStatusResult {
  const root = path.resolve(input.root);
  const graph = buildWorkspaceGraph(scanRoot(root), { bareNumbers: false });
  const wanted = new Set(input.specIds ?? []);
  const entries: FixStatusEntry[] = [];
  const seen = new Set<string>();

  for (const p of graph.projects) {
    if (input.projectId && p.projectId !== input.projectId) {
      continue;
    }
    for (const n of [...p.nodes].sort((a, b) => a.id.localeCompare(b.id))) {
      if (wanted.size > 0 && !wanted.has(n.id)) {
        continue;
      }
      seen.add(n.id);
      if (!n.specFile) {
        const ambiguous = n.warnings.some((w) => w.code === "ambiguous-spec-file");
        entries.push({
          specId: n.id,
          projectId: p.projectId,
          file: null,
          diff: "",
          plan: {
            action: "report",
            reason: ambiguous
              ? "several *.spec.md files and no spec.md; none used"
              : "no spec file (not created)",
          },
        });
        continue;
      }
      let text: string;
      try {
        text = fs.readFileSync(path.join(root, n.specFile), "utf8");
      } catch {
        entries.push({
          specId: n.id,
          projectId: p.projectId,
          file: n.specFile,
          diff: "",
          plan: { action: "report", reason: "spec file could not be read" },
        });
        continue;
      }
      const plan = planStatusFix(
        text,
        parseStatusLine(extractStatus(text)),
        deriveStatus(n.taskCompletion),
        n.taskCompletion,
      );
      const diff =
        plan.newText !== undefined && plan.action !== "none" && plan.action !== "report"
          ? unifiedDiff(n.specFile, text, plan.newText)
          : "";
      entries.push({ specId: n.id, projectId: p.projectId, file: n.specFile, plan, diff });
    }
  }
  const unknownIds = [...wanted].filter((id) => !seen.has(id)).sort();
  return { entries, unknownIds };
}
