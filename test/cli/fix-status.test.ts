import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { CheckResult, QueryResult, WorkspaceGraph } from "../../src/core/index.js";

// out/test/cli → repo root is three levels up.
const repo = path.resolve(__dirname, "../../..");
const CLI = path.join(repo, "dist", "cli.js");
const fixture = path.join(repo, "fixtures", "graph", "spec-status");

interface Out {
  status: number;
  stdout: string;
  stderr: string;
}
function cli(args: string[], cwd?: string): Out {
  const r = spawnSync("node", [CLI, ...args], { encoding: "utf8", cwd });
  return { status: r.status ?? -1, stdout: r.stdout, stderr: r.stderr };
}

/** Every file under `dir` (relative path -> bytes), ignoring `.git`. */
function snapshot(dir: string): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== ".git") {
          walk(p);
        }
      } else {
        out.set(path.relative(dir, p), fs.readFileSync(p));
      }
    }
  };
  walk(dir);
  return out;
}

/** A temp copy of the fixture as a git repository (so `git apply` works), committed. */
function tempRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-fix-status-"));
  fs.cpSync(fixture, dir, { recursive: true });
  const git = (...a: string[]): void => {
    execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], {
      cwd: dir,
      stdio: "ignore",
    });
  };
  git("init", "-q");
  git("config", "core.autocrlf", "false");
  git("add", "-A");
  git("commit", "-qm", "fixture");
  return dir;
}

function gitApply(dir: string, patch: string, ...flags: string[]): Out {
  const r = spawnSync("git", ["apply", ...flags], { cwd: dir, input: patch, encoding: "utf8" });
  return { status: r.status ?? -1, stdout: r.stdout, stderr: r.stderr };
}

test("FS-1: dry run prints only a unified diff on stdout, the summary on stderr, and writes nothing", () => {
  const dir = tempRepo();
  try {
    const before = snapshot(dir);
    const out = cli(["fix-status", "--root", dir]);
    assert.equal(out.status, 0);
    // stdout is nothing but diff: every line is a header, hunk, context, change or marker.
    assert.match(out.stdout, /^--- a\/specs\/001-all-ticked-draft\/spec\.md\n\+\+\+ b\/specs\//);
    for (const line of out.stdout.split("\n")) {
      assert.match(line, /^(--- a\/|\+\+\+ b\/|@@ |[ +\\-]|$)/, JSON.stringify(line));
    }
    assert.match(out.stdout, /^@@ -\d+,\d+ \+\d+,\d+ @@$/m);
    // summary + report-only lines go to stderr
    assert.match(out.stderr, /Nothing was written/);
    assert.match(
      out.stderr,
      /report {2}004-completed-open: Completed but 1 task is open — for the lead/,
    );
    assert.match(out.stderr, /report {2}006-legacy-done: legacy word 'Done'/);
    assert.match(out.stderr, /report {2}017-no-spec-file: no spec file/);
    assert.match(out.stderr, /git apply/);
    assert.match(
      out.stderr,
      /report {2}018-inline-mismatch: inline status on line 4 says Draft; expected In progress — edit by hand \(that line also holds other metadata\)/,
    );
    assert.doesNotMatch(out.stdout, /018-inline-mismatch|019-inline-match/);
    // Completed / legacy Completed specs never appear in the diff
    assert.doesNotMatch(out.stdout, /004-completed-open|005-completed-done|006-legacy-done/);
    assert.doesNotMatch(out.stdout, /^\+.*Completed/m);
    // the tree is untouched
    assert.deepEqual(snapshot(dir), before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("FS-2: the diff passes `git apply --check`, then applies and changes only the Status lines", () => {
  const dir = tempRepo();
  try {
    const before = snapshot(dir);
    const patch = cli(["fix-status", "--root", dir]).stdout;
    assert.equal(gitApply(dir, patch, "--check").status, 0, "git apply --check");
    assert.deepEqual(snapshot(dir), before, "--check changes nothing");

    assert.equal(gitApply(dir, patch).status, 0, "git apply");
    const after = snapshot(dir);
    const changed: string[] = [];
    for (const [file, bytes] of before) {
      if (!after.get(file)?.equals(bytes)) {
        changed.push(file);
      }
    }
    assert.deepEqual(after.size, before.size, "no file added or removed");
    assert.deepEqual(changed.sort(), [
      "specs/001-all-ticked-draft/spec.md",
      "specs/002-all-ticked-no-status/spec.md",
      "specs/003-implemented-open/spec.md",
      "specs/008-held-not-held/spec.md",
      "specs/009-inprogress-casing/spec.md",
      "specs/012-slug-spec/slug-spec.spec.md",
      "specs/013-crlf/spec.md",
      "specs/014-no-final-newline/spec.md",
      "specs/015-bare-no-status/spec.md",
      "specs/016-unknown-word/spec.md",
      "specs/020-body-looks-inline/spec.md",
    ]);

    // Only Status lines differ (a line-level compare on LF-normalised text; one inserted
    // line may be a blank separator in the bare spec).
    const lines = (b: Buffer): string[] => b.toString("utf8").replace(/\r/g, "").split("\n");
    for (const file of changed) {
      const a = lines(before.get(file) as Buffer);
      const b = lines(after.get(file) as Buffer);
      const added = b.filter((l, i) => a[i] !== l && !a.includes(l));
      for (const l of added) {
        assert.ok(l === "" || /^\*\*Status\*\*: /.test(l), `${file}: unexpected line ${l}`);
      }
      const removed = a.filter((l) => !b.includes(l));
      for (const l of removed) {
        assert.match(l, /^\*\*Status\*\*: /, `${file}: unexpected removal`);
      }
    }
    const text = (f: string): string => (after.get(f) as Buffer).toString("utf8");
    assert.match(
      text("specs/009-inprogress-casing/spec.md"),
      /\*\*Status\*\*: In progress — wiring up {2}\n/,
    );
    assert.match(text("specs/001-all-ticked-draft/spec.md"), /\*\*Status\*\*: Implemented {2}\n/);
    assert.match(
      text("specs/002-all-ticked-no-status/spec.md"),
      /Created\*\*: 2026-01-01 {2}\n\*\*Status\*\*: Implemented {2}\n/,
    );
    // CRLF preserved: every line ending in the CRLF spec is still CRLF
    assert.ok(!/(^|[^\r])\n/.test(text("specs/013-crlf/spec.md")));
    assert.match(text("specs/013-crlf/spec.md"), /\*\*Status\*\*: Implemented\r\n/);
    // missing final newline preserved
    assert.equal(
      text("specs/014-no-final-newline/spec.md").endsWith("**Status**: In progress"),
      true,
    );
    // the already-Completed / legacy specs are byte-identical
    for (const f of ["004-completed-open", "005-completed-done", "006-legacy-done"]) {
      assert.ok(
        (after.get(`specs/${f}/spec.md`) as Buffer).equals(
          before.get(`specs/${f}/spec.md`) as Buffer,
        ),
      );
    }

    // After applying, the fix is a fixed point and the status rules have only Completed-lead items left.
    const again = cli(["fix-status", "--root", dir]);
    assert.equal(again.stdout, "");
    assert.equal(again.status, 0);
    const matches = JSON.parse(
      cli(["check", "--rule", "status-matches-tasks,status-present", "--root", dir]).stdout,
    ) as QueryResult;
    const cr = matches.data as CheckResult;
    assert.ok(
      cr.violations.every((v) =>
        /004-completed-open|006-legacy-done|017-no-spec-file|018-inline-mismatch/.test(v),
      ),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("FS-3: spec ids narrow the diff; --project is accepted; an unknown id exits 2", () => {
  const dir = tempRepo();
  try {
    const one = cli(["fix-status", "012-slug-spec", "--root", dir]);
    assert.equal(one.status, 0);
    assert.match(one.stdout, /^--- a\/specs\/012-slug-spec\/slug-spec\.spec\.md\n/);
    assert.equal(one.stdout.match(/^--- a\//gm)?.length, 1);
    assert.equal(gitApply(dir, one.stdout, "--check").status, 0);

    const completed = cli(["fix-status", "004-completed-open", "--root", dir]);
    assert.equal(completed.status, 0);
    assert.equal(completed.stdout, "", "Completed spec: empty diff");
    assert.match(completed.stderr, /Completed but 1 task is open — for the lead/);

    const bad = cli(["fix-status", "999-nope", "--root", dir]);
    assert.equal(bad.status, 2);
    assert.equal(bad.stdout, "");
    assert.match(bad.stderr, /Unknown spec id: 999-nope/);
    const mixed = cli(["fix-status", "012-slug-spec", "999-nope", "--root", dir]);
    assert.equal(mixed.status, 2);
    assert.equal(mixed.stdout, "");

    // --apply does not exist: the tool never writes.
    const apply = cli(["fix-status", "--apply", "--root", dir]);
    assert.equal(apply.status, 2);
    assert.equal(apply.stdout, "");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("FS-3b: an inline header status is reported on stderr with an empty diff, and the file is untouched", () => {
  const dir = tempRepo();
  try {
    const before = snapshot(dir);
    for (const id of ["018-inline-mismatch", "019-inline-match"]) {
      const out = cli(["fix-status", id, "--root", dir]);
      assert.equal(out.status, 0);
      assert.equal(out.stdout, "", `${id}: no diff`);
    }
    const mismatch = cli(["fix-status", "018-inline-mismatch", "--root", dir]);
    assert.match(
      mismatch.stderr,
      /018-inline-mismatch: inline status on line 4 says Draft; expected In progress — edit by hand/,
    );
    assert.match(mismatch.stderr, /0 Status line\(s\) to fix, 1 reported/);
    assert.match(
      cli(["fix-status", "019-inline-match", "--root", dir]).stderr,
      /0 Status line\(s\) to fix, 0 reported/,
    );
    assert.deepEqual(snapshot(dir), before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("FS-4: run from the repo root without --root (cwd) pipes straight into git apply", () => {
  const dir = tempRepo();
  try {
    const patch = cli(["fix-status"], dir).stdout;
    assert.ok(patch.length > 0);
    assert.equal(gitApply(dir, patch).status, 0);
    assert.equal(cli(["fix-status"], dir).stdout, "");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("FS-5: check --rule all / lists on the fixture; the exit code is 1 and unknown names exit 2", () => {
  const all = cli(["check", "--rule", "all", "--root", fixture]);
  assert.equal(all.status, 1);
  const env = JSON.parse(all.stdout) as QueryResult;
  const d = env.data as CheckResult;
  assert.equal(d.rule, "all");
  assert.equal(d.results?.length, 4);
  assert.ok(d.violations.every((v) => /^\[[a-z-]+\] /.test(v)));
  assert.ok(
    d.violations.includes(
      "[has-tasks] 010-no-tasks-implemented: status is Implemented but there is no tasks.md; expected tasks.md with at least one task",
    ),
  );

  const list = JSON.parse(
    cli(["check", "--rule", "unique-numbers,has-tasks", "--root", fixture]).stdout,
  ) as QueryResult;
  assert.equal((list.data as CheckResult).results?.length, 2);
  const single = JSON.parse(
    cli(["check", "--rule", "unique-numbers", "--root", fixture]).stdout,
  ) as QueryResult;
  assert.equal((single.data as CheckResult).results, undefined);
  assert.equal((single.data as CheckResult).violations.length, 2);

  const bad = cli(["check", "--rule", "unique-numbers,bogus", "--root", fixture]);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /^Unknown rule "bogus"\. Known rules: .*, all\n/);
  assert.equal(
    cli(["check", "--rule", "all", "--root", path.join(repo, "fixtures", "graph", "render-demo")])
      .status,
    1,
  );
});

test("FS-6: spec-file fallback shows in `graph` (specFile) and `check status-present`", () => {
  const fallback = path.join(repo, "fixtures", "graph", "spec-file-fallback");
  const g = JSON.parse(cli(["graph", "--root", fallback]).stdout) as QueryResult;
  const nodes = (g.data as WorkspaceGraph).projects[0].nodes;
  const single = nodes.find((n) => n.id === "002-single");
  assert.equal(single?.specFile, "specs/002-single/a-name.spec.md");
  assert.equal(single?.title, "Single companion file");
  const c = cli(["check", "--rule", "status-present", "--root", fallback]);
  assert.equal(c.status, 1);
  assert.deepEqual((JSON.parse(c.stdout).data as CheckResult).violations, [
    "003-ambiguous: no spec file used (several *.spec.md and no spec.md)",
  ]);
});
