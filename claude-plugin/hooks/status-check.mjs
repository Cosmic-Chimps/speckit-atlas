// The node half of the status hook: reads the hook input on stdin, and for an edit of
// specs/<id>/tasks.md or a spec file (spec.md or <name>.spec.md) runs the status-matches-tasks
// check and reports that spec's violation, if any. Output is the PostToolUse JSON: systemMessage (the user sees it) and
// additionalContext (Claude sees it). Read-only; exits 0 on every path.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const CHECK_TIMEOUT_MS = 5000;
// The files Atlas reads for a spec, directly in specs/<id>/: tasks.md, and the spec file, which is
// spec.md or else <name>.spec.md. <name>.tasks.md and anything deeper (contracts/x.md) are not read.
const SPEC_FILE = /(?:^|[\\/])specs[\\/]([^\\/]+)[\\/](?:tasks\.md|spec\.md|[^\\/]+\.spec\.md)$/;

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return;
  }
  const filePath = input?.tool_input?.file_path;
  if (typeof filePath !== "string") return;
  const match = SPEC_FILE.exec(filePath);
  if (!match) return;
  const specId = match[1];
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd;
  if (!root) return;

  const run = spawnSync(
    "speckit-atlas",
    ["check", "--rule", "status-matches-tasks", "--root", root],
    { encoding: "utf8", timeout: CHECK_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
  );
  // Exit 1 is a violation (stdout still holds the JSON); a spawn error, a timeout or a usage error
  // (2) leaves no usable result, and the hook stays silent.
  if (run.error || run.status === null || run.status > 1 || !run.stdout) return;

  // The CLI's versioned envelope: { schemaVersion, kind, data: { rule, ok, violations, details } }.
  let result;
  try {
    result = JSON.parse(run.stdout);
  } catch {
    return;
  }
  const hit = (result?.data?.details ?? []).find(
    (d) => d.rule === "status-matches-tasks" && d.specId === specId,
  );
  if (!hit) return;

  // hit.message already says what the status is and why it is wrong; hit.current (the whole line)
  // is not repeated, it can run to several lines of notes.
  const expected = hit.expected ? ` Expected: ${hit.expected}.` : "";
  const text =
    `SpecKit Atlas: ${specId}: ${hit.message}.${expected} Keep a spec's Status line current in the same ` +
    `commit that ticks tasks, and never write Completed (only the lead does). ` +
    `"speckit-atlas fix-status ${specId}" prints the fix (it only prints), or run ` +
    `/atlas-fix-status ${specId}.`;
  process.stdout.write(
    JSON.stringify({
      systemMessage: text,
      hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: text },
    }) + "\n",
  );
}

try {
  main();
} catch {
  // Never fail an edit because of the hook.
}
process.exit(0);
