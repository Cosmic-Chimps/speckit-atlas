import type { TaskCompletion } from "../model/types.js";

/**
 * The spec status model: pure parsing of a `**Status**:` value and derivation of the status a
 * spec's tasks.md implies. No I/O; total (never throws).
 *
 * Sessions set Draft / In progress / Held / Implemented from tasks.md; only the lead sets
 * Completed, after accepting the spec.
 */

export const STATUS_WORDS = ["Draft", "In progress", "Held", "Implemented", "Completed"] as const;
export type StatusWord = (typeof STATUS_WORDS)[number];

/** Older words that mean Completed. Reported, never silently accepted. */
const LEGACY_COMPLETED = new Set(["complete", "done", "shipped"]);

export interface ParsedStatus {
  /** The canonical model word, or null when the line is missing or the word is unrecognised. */
  readonly word: StatusWord | null;
  /** The original legacy word (e.g. "Done") when it was mapped to Completed; else null. */
  readonly legacy: string | null;
  /** The unrecognised leading word (e.g. "Accepted"); null when recognised or no line. */
  readonly unknown: string | null;
  /** Text after the separator, exactly as written (e.g. "(2026-09-03) — 73/73 tasks"); or null. */
  readonly note: string | null;
  /** Exact text after the status word (separator included, left whitespace kept); "" if none. */
  readonly suffix: string;
  /** The trimmed status value as written, or null when there is no Status line. */
  readonly raw: string | null;
}

const NONE: ParsedStatus = {
  word: null,
  legacy: null,
  unknown: null,
  note: null,
  suffix: "",
  raw: null,
};

/**
 * Parse a Status value ("In Progress — note", "Done", "Completed (2026-09-03) — 73/73 tasks").
 * Case-insensitive; "In Progress", "in-progress" and "In progress" are one word.
 */
export function parseStatusLine(raw: string | null): ParsedStatus {
  if (typeof raw !== "string") {
    return NONE;
  }
  const trimmed = raw.trim();
  const lead = /^[*_`\s]+/.exec(trimmed);
  const s = trimmed.slice(lead ? lead[0].length : 0);
  if (s === "") {
    return { ...NONE, raw: trimmed };
  }

  const two = /^in[\s-]+progress\b/i.exec(s);
  const token = two ?? /^[^\s(—–\-,;:.*_`]+/.exec(s);
  if (!token) {
    return { ...NONE, raw: trimmed, unknown: trimmed };
  }
  const wordText = token[0];
  const suffix = s.slice(wordText.length).replace(/^[*_`]+/, "");
  const note = noteOf(suffix);

  const lower = wordText.toLowerCase();
  let word: StatusWord | null = null;
  let legacy: string | null = null;
  if (two) {
    word = "In progress";
  } else if (lower === "draft") {
    word = "Draft";
  } else if (lower === "held") {
    word = "Held";
  } else if (lower === "implemented") {
    word = "Implemented";
  } else if (lower === "completed") {
    word = "Completed";
  } else if (LEGACY_COMPLETED.has(lower)) {
    word = "Completed";
    legacy = wordText;
  }
  return {
    word,
    legacy,
    unknown: word === null ? wordText : null,
    note,
    suffix,
    raw: trimmed,
  };
}

/** The note: what follows the separator (` — `, ` – `, ` - `, `,`, `;`, `:`) or a `(`-led remark. */
function noteOf(suffix: string): string | null {
  const t = suffix.trim();
  if (t === "") {
    return null;
  }
  const m = /^[—–\-,;:.]\s*([\s\S]*)$/.exec(t);
  const note = (m ? m[1] : t).trim();
  return note === "" ? null : note;
}

/** True for a status word that is past Draft (work has started or finished). */
export function isPastDraft(word: StatusWord | null): boolean {
  return (
    word === "In progress" || word === "Held" || word === "Implemented" || word === "Completed"
  );
}

/**
 * The status tasks.md implies. In order:
 * no tasks -> null; every task ticked -> Implemented; open tasks that are all `[HELD]` -> Held;
 * at least one ticked -> In progress; otherwise Draft.
 */
export function deriveStatus(tasks: TaskCompletion | null | undefined): StatusWord | null {
  if (!tasks || !(tasks.total > 0)) {
    return null;
  }
  const open = tasks.total - tasks.done;
  if (open <= 0) {
    return "Implemented";
  }
  if ((tasks.held ?? 0) >= open) {
    return "Held";
  }
  if (tasks.done > 0) {
    return "In progress";
  }
  return "Draft";
}
