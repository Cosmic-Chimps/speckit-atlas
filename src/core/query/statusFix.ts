import { findStatus } from "../graph/statusLine.js";
import type { TaskCompletion } from "../model/types.js";
import { isPastDraft, type ParsedStatus, type StatusWord } from "./status.js";

/**
 * Pure planning of a `**Status**:` fix for one spec file. It decides and builds the new text; it
 * performs no I/O and never writes (the CLI prints a diff and the user applies it).
 *
 * - action `none`: nothing to change (`report` may still carry a note for the user);
 * - `replace`: rewrite the existing Status line; `insert`: add one where Spec Kit's template puts it;
 * - `report`: a spec the tool must not touch (Completed, no usable line); `reason` says why.
 */
export interface StatusFixPlan {
  readonly action: "none" | "replace" | "insert" | "report";
  /** The full new file text for `replace` / `insert`. */
  readonly newText?: string;
  /** 1-based line of the replaced / inserted Status line in `newText`. */
  readonly line?: number;
  readonly reason: string;
  /** A message for the user even when `action` is `none` (e.g. no tasks but status past Draft). */
  readonly report?: string;
}

interface Line {
  text: string;
  eol: string;
}

const STATUS_LINE = /^(\s*\*\*Status\*\*:)(\s*)(.+?)(\s*)$/;
const META_LINE = /^\s*\*\*[^*\n]+?\*\*\s*:|^\s*\*\*[^*\n]+?:\*\*/;

/**
 * Plan the fix. `derived` is the status tasks.md implies (null: no tasks). It is the target;
 * `Completed` is never written, and a spec already Completed (or a legacy Completed word) is
 * never changed. An existing note is kept only when the canonical word stays the same.
 */
export function planStatusFix(
  specText: string,
  current: ParsedStatus,
  derived: StatusWord | null,
  tasks?: TaskCompletion | null,
): StatusFixPlan {
  if (derived === null) {
    return {
      action: "none",
      reason: "no tasks to derive a status from",
      ...(isPastDraft(current.word)
        ? { report: `status is ${shown(current)} but there are no tasks` }
        : {}),
    };
  }
  if (current.word === "Completed") {
    if (derived === "Implemented") {
      return current.legacy
        ? {
            action: "report",
            reason: `legacy word '${current.legacy}' read as Completed; the lead should write Completed`,
          }
        : { action: "none", reason: "Completed and every task is ticked" };
    }
    const open = tasks ? tasks.total - tasks.done : 0;
    return {
      action: "report",
      reason: `Completed but ${open === 1 ? "1 task is" : `${open > 0 ? open : "some"} tasks are`} open — for the lead`,
    };
  }

  const lines = splitLines(specText);
  if (current.raw === null) {
    return insertStatus(lines, derived);
  }

  const found = findStatus(specText);
  if (found?.inline) {
    // A status inside a header metadata line: never rewritten (the line holds other metadata).
    return current.word === derived
      ? { action: "none", reason: `inline status already ${derived}` }
      : {
          action: "report",
          reason: `inline status on line ${found.line + 1} says ${
            current.word === null ? (current.unknown ?? current.raw) : shown(current)
          }; expected ${derived} — edit by hand (that line also holds other metadata)`,
        };
  }
  const idx = lines.findIndex((l) => STATUS_LINE.test(l.text));
  if (idx < 0) {
    return { action: "report", reason: "could not locate the Status line to rewrite" };
  }
  const m = STATUS_LINE.exec(lines[idx].text) as RegExpExecArray;
  const [, prefix, space, value, trailing] = m;
  let newValue: string;
  if (current.word === derived) {
    if (value.startsWith(derived) && !/^[A-Za-z]/.test(value.slice(derived.length))) {
      return { action: "none", reason: `already ${derived}` };
    }
    newValue = derived + current.suffix; // same word: normalise it, keep the note as written
  } else {
    newValue = derived;
  }
  const next = [...lines];
  next[idx] = { text: `${prefix}${space}${newValue}${trailing}`, eol: lines[idx].eol };
  return {
    action: "replace",
    newText: join(next),
    line: idx + 1,
    reason:
      current.word === null
        ? `unrecognised status word '${current.unknown ?? current.raw}' -> ${derived}`
        : current.word === derived
          ? `normalise "${current.raw}" to ${derived}`
          : `${shown(current)} -> ${derived}`,
  };
}

function shown(p: ParsedStatus): string {
  return p.legacy ?? p.word ?? p.raw ?? "";
}

function insertStatus(lines: Line[], derived: StatusWord): StatusFixPlan {
  const h1 = lines.findIndex((l) => /^#\s+\S/.test(l.text));
  if (h1 < 0) {
    return { action: "report", reason: "no title heading to place a Status line under" };
  }
  const fileEol = lines.find((l) => l.eol !== "")?.eol ?? "\n";

  // The metadata block: the first run of `**Key**: value` lines after the H1.
  let bs = h1 + 1;
  while (bs < lines.length && lines[bs].text.trim() === "") {
    bs++;
  }
  let be = bs;
  while (be < lines.length && META_LINE.test(lines[be].text)) {
    be++;
  }
  const hasBlock = be > bs;

  const next = [...lines];
  let at: number; // index the new line takes
  let hard = false;
  let extra: "none" | "blank-before" | "blank-after" | "blank-both" = "none";
  if (hasBlock) {
    const block = lines.slice(bs, be);
    const named = (key: string): number =>
      block.findIndex((l) =>
        new RegExp(`^\\s*\\*\\*${key}(\\*\\*\\s*:|:\\*\\*)`, "i").test(l.text),
      );
    const created = named("Created");
    const branch = named("Feature Branch");
    at = created >= 0 ? bs + created + 1 : branch >= 0 ? bs + branch + 1 : bs;
    const style = / {2,}$/.test(block[0].text);
    hard = style && at < be; // not the last line of the block: keep the block's hard breaks
  } else {
    const nextLine = lines[h1 + 1];
    if (!nextLine) {
      at = h1 + 1;
      extra = "blank-before";
    } else if (nextLine.text.trim() === "") {
      at = h1 + 2;
      extra = at < lines.length ? "blank-after" : "none";
    } else {
      at = h1 + 1;
      extra = "blank-both";
    }
  }

  // The new line's EOL follows the line it comes after; a last line without EOL gains the file's.
  const ref = next[at - 1];
  let eol = ref.eol !== "" ? ref.eol : fileEol;
  let newEol = eol;
  if (at === lines.length && ref.eol === "") {
    next[at - 1] = { text: ref.text, eol: fileEol };
    newEol = "";
    eol = fileEol;
  }
  const status: Line = { text: `**Status**: ${derived}${hard ? "  " : ""}`, eol: newEol };
  const added: Line[] = [];
  if (extra === "blank-both") {
    added.push({ text: "", eol }, status, { text: "", eol });
  } else if (extra === "blank-after") {
    added.push(status, { text: "", eol });
  } else if (extra === "blank-before") {
    added.push({ text: "", eol }, status);
  } else {
    added.push(status);
  }
  next.splice(at, 0, ...added);
  const lineNo = at + 1 + (added[0] === status ? 0 : 1);
  return {
    action: "insert",
    newText: join(next),
    line: lineNo,
    reason: `no Status line -> ${derived}`,
  };
}

function splitLines(text: string): Line[] {
  const out: Line[] = [];
  for (const m of text.matchAll(/([^\r\n]*)(\r\n|\n|\r|$)/g)) {
    if (m[0] === "" && m.index === text.length) {
      break;
    }
    out.push({ text: m[1], eol: m[2] });
  }
  return out;
}

function join(lines: readonly Line[]): string {
  return lines.map((l) => l.text + l.eol).join("");
}
