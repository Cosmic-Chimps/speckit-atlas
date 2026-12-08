import * as fs from "node:fs";
import * as path from "node:path";

/**
 * Confines a per-call `root` (untrusted: it comes from an MCP client) to the server's own
 * root, so a tool call can never point the read-only scan at another folder on the machine.
 * Platform layer: uses `node:fs` / `node:path` only to resolve real paths (read-only).
 */

export type ConfinedRoot = { ok: true; root: string } | { ok: false; message: string };

/**
 * The server's root as a real path (symlinks resolved). A directory that does not exist
 * falls back to the resolved path, so the server still starts and degrades as before.
 */
export function serverRootOf(root: string): string {
  const resolved = path.resolve(root);
  try {
    return fs.realpathSync.native(resolved);
  } catch {
    return resolved;
  }
}

/**
 * Resolve a requested root against `serverRoot` (already a real path) and refuse anything
 * that is not the server root itself or a folder inside it, including through a symlink.
 * Never throws.
 */
export function confineRoot(serverRoot: string, requested: unknown): ConfinedRoot {
  if (requested === undefined || requested === null) return { ok: true, root: serverRoot };
  if (typeof requested !== "string" || requested.trim() === "") {
    return { ok: false, message: "root must be a non-empty folder path (a string)." };
  }
  const resolved = path.resolve(serverRoot, requested);
  let real: string;
  try {
    real = fs.realpathSync.native(resolved);
  } catch {
    return { ok: false, message: `root "${requested}" was not found.` };
  }
  const rel = path.relative(serverRoot, real);
  const inside =
    rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
  if (!inside) {
    return {
      ok: false,
      message: `root "${requested}" is outside this server's root (${serverRoot}). The server only reads its own root; start another server with --root <that folder> to read it.`,
    };
  }
  return { ok: true, root: real };
}
