/**
 * Pure unified-diff writer for ONE file whose change is a single contiguous region (which is all
 * the status fix ever produces). Lines keep their own EOL, so CRLF files and a missing final
 * newline round-trip: the output applies with `git apply`. Returns "" when nothing changed.
 */
export function unifiedDiff(path: string, oldText: string, newText: string, context = 3): string {
  if (oldText === newText) {
    return "";
  }
  const a = splitLines(oldText);
  const b = splitLines(newText);
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) {
    pre++;
  }
  let suf = 0;
  while (
    suf < a.length - pre &&
    suf < b.length - pre &&
    a[a.length - 1 - suf] === b[b.length - 1 - suf]
  ) {
    suf++;
  }
  const start = Math.max(0, pre - context);
  const endA = Math.min(a.length, a.length - suf + context);
  const endB = Math.min(b.length, b.length - suf + context);
  const body: string[] = [];
  const emit = (prefix: string, line: string): void => {
    const m = /(\r\n|\n|\r)$/.exec(line);
    if (m) {
      body.push(prefix + line);
    } else {
      body.push(`${prefix}${line}\n\\ No newline at end of file\n`);
    }
  };
  for (let i = start; i < pre; i++) {
    emit(" ", a[i]);
  }
  for (let i = pre; i < a.length - suf; i++) {
    emit("-", a[i]);
  }
  for (let i = pre; i < b.length - suf; i++) {
    emit("+", b[i]);
  }
  for (let i = a.length - suf; i < endA; i++) {
    emit(" ", a[i]);
  }
  const countA = endA - start;
  const countB = endB - start;
  const startA = countA > 0 ? start + 1 : start;
  const startB = countB > 0 ? start + 1 : start;
  return (
    `--- a/${path}\n+++ b/${path}\n@@ -${startA},${countA} +${startB},${countB} @@\n` +
    body.join("")
  );
}

/** Split into lines, each keeping its EOL (`\r\n`, `\n` or `\r`). No trailing empty element. */
function splitLines(text: string): string[] {
  return text.match(/[^\r\n]*(?:\r\n|\n|\r)|[^\r\n]+$/g) ?? [];
}
