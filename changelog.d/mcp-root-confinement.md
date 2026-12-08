### Security

- **MCP: the `root` argument can no longer leave the server's root** (GitHub issue #20). Every tool
  took an optional `root` that could point the read-only scan at any folder on the machine. It can
  now only name a folder inside the server's `--root` (relative to it, or absolute); anything
  outside, including through a symlink, is refused with a tool error.

### Upgrade

- MCP: a client that passed a `root` outside the server's `--root` now gets an error. Start a
  server with `--root <that folder>` for each repository you want to read.
