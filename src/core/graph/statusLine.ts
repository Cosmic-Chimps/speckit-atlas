/**
 * Locating a spec's `**Status**:` value. Pure and total.
 *
 * - A line that starts with `**Status**:` is the status wherever it is in the file (first wins).
 * - Failing that, an *inline* status in the header metadata (the lines between the H1 and the first
 *   `## ` heading) is accepted, e.g. `**Created**: 2026-11-26 · **Status**: Draft, for review`. Its
 *   value runs to the next ` · **` / ` | **` separator, or to the end of the line. Body prose in
 *   later sections never matches.
 */
export interface FoundStatus {
  /** The status value as written (trimmed). */
  readonly value: string;
  /** True when the status sits inside another line rather than starting its own. */
  readonly inline: boolean;
  /** 0-based line index of the line holding it. */
  readonly line: number;
}

const OWN_LINE = /^\s*\*\*Status\*\*:\s*(.+?)\s*$/m;
const INLINE = /^(?!\s*\*\*Status\*\*)\s*\S[^\n]*?\*\*Status\*\*:\s*(.+?)(?=\s+[·|]\s+\*\*|\s*$)/;

export function findStatus(spec: string): FoundStatus | null {
  if (typeof spec !== "string" || spec === "") {
    return null;
  }
  const own = OWN_LINE.exec(spec);
  if (own) {
    const at = own.index + own[0].indexOf("**Status**");
    return {
      value: own[1].trim(),
      inline: false,
      line: spec.slice(0, at).split(/\r\n|\n|\r/).length - 1,
    };
  }
  const lines = spec.split(/\r\n|\n|\r/);
  const h1 = lines.findIndex((l) => /^#\s/.test(l));
  for (let i = h1 + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) {
      break;
    }
    const m = INLINE.exec(lines[i]);
    if (m && m[1].trim() !== "") {
      return { value: m[1].trim(), inline: true, line: i };
    }
  }
  return null;
}
