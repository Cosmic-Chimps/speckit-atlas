import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { confineRoot, serverRootOf } from "../../src/platform/confineRoot.js";

// Temp dirs live in the OS temp dir, never in the repo.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-confine-"));
const base = path.join(tmp, "base");
const rootDir = path.join(base, "root");
const sub = path.join(rootDir, "sub");
const sibling = path.join(base, "root-other");
const outside = path.join(base, "outside");
for (const d of [sub, sibling, outside]) fs.mkdirSync(d, { recursive: true });
const root = serverRootOf(rootDir);

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function assertOk(r: ReturnType<typeof confineRoot>, expected: string): void {
  assert.deepEqual(r, { ok: true, root: expected });
}
function assertRefused(r: ReturnType<typeof confineRoot>, pattern: RegExp): void {
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.message, pattern);
}

test("undefined and null use the server root", () => {
  assertOk(confineRoot(root, undefined), root);
  assertOk(confineRoot(root, null), root);
});

test('"." is the server root', () => {
  assertOk(confineRoot(root, "."), root);
});

test("a relative subfolder resolves against the server root, not the cwd", () => {
  assertOk(confineRoot(root, "sub"), fs.realpathSync.native(sub));
});

test("an absolute subfolder is allowed", () => {
  assertOk(confineRoot(root, sub), fs.realpathSync.native(sub));
});

test("the server root given as an absolute path is allowed", () => {
  assertOk(confineRoot(root, rootDir), root);
});

test("../ is refused", () => {
  assertRefused(confineRoot(root, ".."), /outside this server's root/);
  assertRefused(confineRoot(root, "../outside"), /outside this server's root/);
});

test("an absolute path outside is refused", () => {
  assertRefused(confineRoot(root, outside), /outside this server's root/);
});

test("a sibling that shares the root's name as a prefix is refused", () => {
  assertRefused(confineRoot(root, sibling), /outside this server's root/);
  assertRefused(confineRoot(root, "../root-other"), /outside this server's root/);
});

test(
  "a symlink inside the root that points outside is refused",
  { skip: process.platform === "win32" },
  () => {
    fs.symlinkSync(outside, path.join(rootDir, "link"), "dir");
    assertRefused(confineRoot(root, "link"), /outside this server's root/);
  },
);

test("a nonexistent folder gives a not-found error without a stack", () => {
  const r = confineRoot(root, "nope");
  assertRefused(r, /not found/);
  if (!r.ok) assert.doesNotMatch(r.message, /\n\s+at /);
});

test("an empty or non-string root is an error", () => {
  assertRefused(confineRoot(root, ""), /non-empty/);
  assertRefused(confineRoot(root, "   "), /non-empty/);
  assertRefused(confineRoot(root, 42), /non-empty/);
  assertRefused(confineRoot(root, {}), /non-empty/);
});

test(
  "serverRootOf resolves symlinks in the server root itself",
  { skip: process.platform === "win32" },
  () => {
    const linked = path.join(tmp, "linked-root");
    fs.symlinkSync(rootDir, linked, "dir");
    const real = serverRootOf(linked);
    assert.equal(real, root);
    // A subfolder still works when the server was started through the symlink.
    assertOk(confineRoot(real, "sub"), fs.realpathSync.native(sub));
    assertOk(confineRoot(real, path.join(linked, "sub")), fs.realpathSync.native(sub));
  },
);

test("serverRootOf falls back to the resolved path for a missing directory", () => {
  const missing = path.join(tmp, "does-not-exist");
  assert.equal(serverRootOf(missing), path.resolve(missing));
});
