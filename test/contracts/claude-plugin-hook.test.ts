import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

// The Claude Code plugin's status hook (claude-plugin/hooks/status-check.mjs): which edited files
// trigger the check, and what it prints. A fake `speckit-atlas` on PATH stands in for the CLI: it
// records its arguments and prints a `check` envelope with one status-matches-tasks violation, for
// the spec 114-foo only, and exits 1 as the real one does on a violation.

// out/test/contracts → repo root is three levels up.
const repoRoot = path.resolve(__dirname, "../../..");
const hook = path.join(repoRoot, "claude-plugin", "hooks", "status-check.mjs");

const BAD = "114-foo";
const GOOD = "115-bar";
const PROJECT = "/work/project";

let dir: string;
let argsFile: string;

before(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "atlas-hook-"));
  argsFile = path.join(dir, "args.json");
  const envelope = {
    schemaVersion: 1,
    kind: "check",
    data: {
      rule: "status-matches-tasks",
      ok: false,
      violations: [`${BAD}: status is Draft but all 3 tasks are ticked; expected Implemented`],
      details: [
        {
          rule: "status-matches-tasks",
          specId: BAD,
          message: "status is Draft but all 3 tasks are ticked",
          expected: "Implemented",
          current: "Draft",
        },
      ],
    },
    warnings: [],
  };
  const shim = path.join(dir, "speckit-atlas");
  writeFileSync(
    shim,
    `#!/usr/bin/env node
require("node:fs").writeFileSync(${JSON.stringify(argsFile)}, JSON.stringify(process.argv.slice(2)));
process.stdout.write(${JSON.stringify(JSON.stringify(envelope))});
process.exit(1);
`,
  );
  chmodSync(shim, 0o755);
});

after(() => rmSync(dir, { recursive: true, force: true }));

function runHook(filePath: string) {
  const input = JSON.stringify({
    hook_event_name: "PostToolUse",
    tool_name: "Edit",
    cwd: PROJECT,
    tool_input: { file_path: filePath },
  });
  const run = spawnSync(process.execPath, [hook], {
    input,
    encoding: "utf8",
    // The shim first, and node's own folder so its `#!/usr/bin/env node` finds node.
    env: {
      PATH: [dir, path.dirname(process.execPath), "/usr/bin", "/bin"].join(path.delimiter),
      CLAUDE_PROJECT_DIR: PROJECT,
    },
  });
  return run;
}

function assertFires(file: string, specId: string) {
  const run = runHook(file);
  assert.equal(run.status, 0, `exit code for ${file}`);
  const out = JSON.parse(run.stdout);
  assert.match(out.systemMessage, new RegExp(specId));
  assert.match(out.systemMessage, /Expected: Implemented/);
  assert.equal(out.hookSpecificOutput.hookEventName, "PostToolUse");
  assert.match(out.hookSpecificOutput.additionalContext, new RegExp(specId));
}

function assertSilent(file: string) {
  const run = runHook(file);
  assert.equal(run.status, 0, `exit code for ${file}`);
  assert.equal(run.stdout, "", `no output for ${file}`);
}

test("HK-1: <slug>.spec.md directly in specs/<id>/ fires", () => {
  assertFires(`${PROJECT}/specs/${BAD}/foo.spec.md`, BAD);
});

test("HK-2: tasks.md and spec.md fire", () => {
  assertFires(`${PROJECT}/specs/${BAD}/tasks.md`, BAD);
  assertFires(`${PROJECT}/specs/${BAD}/spec.md`, BAD);
});

test("HK-3: the CLI is run on the project folder with the status rule only", () => {
  runHook(`${PROJECT}/specs/${BAD}/tasks.md`);
  assert.deepEqual(JSON.parse(readFileSync(argsFile, "utf8")), [
    "check",
    "--rule",
    "status-matches-tasks",
    "--root",
    PROJECT,
  ]);
});

test("HK-4: a deeper file is silent (contracts/x.md, contracts/x.spec.md)", () => {
  assertSilent(`${PROJECT}/specs/${BAD}/contracts/x.md`);
  assertSilent(`${PROJECT}/specs/${BAD}/contracts/x.spec.md`);
});

test("HK-5: <slug>.tasks.md is silent (Atlas reads only tasks.md)", () => {
  assertSilent(`${PROJECT}/specs/${BAD}/foo.tasks.md`);
});

test("HK-6: other files are silent (plan.md, a source file, a file named like a spec elsewhere)", () => {
  assertSilent(`${PROJECT}/specs/${BAD}/plan.md`);
  assertSilent(`${PROJECT}/src/foo.ts`);
  assertSilent(`${PROJECT}/docs/spec.md`);
});

test("HK-7: a spec with no violation is silent", () => {
  assertSilent(`${PROJECT}/specs/${GOOD}/tasks.md`);
  assertSilent(`${PROJECT}/specs/${GOOD}/bar.spec.md`);
});

test("HK-8: unusable input still exits 0 with no output", () => {
  const run = spawnSync(process.execPath, [hook], { input: "not json", encoding: "utf8" });
  assert.equal(run.status, 0);
  assert.equal(run.stdout, "");
});
