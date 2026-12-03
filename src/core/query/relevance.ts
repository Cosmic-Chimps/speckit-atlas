import type { Warning } from "../model/types.js";
import { parseStatusLine } from "./status.js";

/**
 * Pure relevance helpers for the query layer (agent surfaces). No I/O; total; deterministic.
 */

/**
 * Warnings relevant to the given specs: those whose `featureId` is in `specIds`, or whose
 * `featureIds` intersects it, PLUS unattributed warnings (neither field — workspace/project
 * level) which always stay. Input order is preserved.
 */
export function warningsFor(
  warnings: readonly Warning[],
  specIds: readonly string[],
): readonly Warning[] {
  const ids = new Set(specIds);
  return warnings.filter((w) => {
    const hasSingle = w.featureId !== undefined;
    const hasMany = w.featureIds !== undefined;
    if (!hasSingle && !hasMany) {
      return true;
    }
    return (
      (hasSingle && ids.has(w.featureId as string)) || (w.featureIds ?? []).some((f) => ids.has(f))
    );
  });
}

/** Two-word statuses recognised as a unit (the one documented exception to "leading word"). */
const TWO_WORD = /^(in)[\s-]+(progress|review)\b|^(on)[\s-]+(hold)\b|^(not)[\s-]+(started)\b/i;

function titleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/**
 * Group key for a free-form Status line. A word of the status model groups by its canonical form
 * ("In Progress" → "In progress", "Done" → "Completed"); anything else falls back to the leading
 * status word, title-cased
 * ("Completed (2026-09-03) — 73/73 tasks" → "Completed"). Leading markdown emphasis (`*`, `_`,
 * backticks) is stripped; the word ends at whitespace or any of `( — – - , ; : .`. Exception:
 * the common two-word statuses "In Progress", "In Review", "On Hold", "Not Started"
 * (space- or hyphen-separated, case-insensitive) are kept as two title-cased words.
 * null/empty/no word → "(none)".
 */
export function statusGroup(status: string | null): string {
  if (status === null) {
    return "(none)";
  }
  const s = status.trim().replace(/^[*_`\s]+/, "");
  if (s === "") {
    return "(none)";
  }
  const parsed = parseStatusLine(s);
  if (parsed.word) {
    return parsed.word;
  }
  const two = TWO_WORD.exec(s);
  if (two) {
    const parts = two.slice(1).filter((p): p is string => p !== undefined);
    return parts.map(titleCase).join(" ");
  }
  const m = /^[^\s(—–\-,;:.*_`]+/.exec(s);
  return m ? titleCase(m[0]) : "(none)";
}
