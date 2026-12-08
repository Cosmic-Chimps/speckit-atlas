# Release

This page is for maintainers. It is not published on the documentation site.

## Release notes: one file per change

Every change a user would notice adds one file to `changelog.d/`, in the same branch as the change.
Nobody edits `CHANGELOG.md` for a change: it holds only released sections and has no Unreleased
section. The rules for a file, and its headings (`### Added`, `### Changed`, `### Fixed`,
`### Security`, `### Upgrade`), are in [`changelog.d/README.md`](../../changelog.d/README.md).

`tools/release.sh` keeps the notes. `tools/release.sh unreleased` prints what the next release
would say, `check` fails on a bad file, and `prepare X.Y.Z` gathers the files into one
`## [X.Y.Z] - YYYY-MM-DD` section of `CHANGELOG.md` and deletes them. The script's header describes
every command, and `bash tools/changelog-test.sh` tests them.

## Make a release

Releases are made by the **Release** workflow (`.github/workflows/release.yml`), started by hand:
Actions, Release, Run workflow, version `X.Y.Z`. It:

1. runs the full CI gate on the commit,
2. prepares the changelog, bumps the version, and builds and verifies the `.vsix` and the npm
   tarball,
3. commits `chore(release): X.Y.Z`, tags `vX.Y.Z`, pushes both in one atomic push (with the deploy
   key, see below), and creates the GitHub release with both files attached,
4. publishes the npm package (`@cosmic-chimps/speckit-atlas`), then the VS Code Marketplace and
   Open VSX (the last two are skipped when the `marketplace` input is off).

The npm and marketplace jobs are separate, so a failure in one can be re-run without releasing
again. npm, the VS Code Marketplace and Open VSX all use trusted publishing (OIDC, no stored
token); the two stores accept only the `marketplace` environment. The workflow's header comment
lists the one-time setup.

### How the release pushes to `main`

`main` is protected by the ruleset "main protect" (a pull request with 1 approval, no force-push, no
deletion), and the **deploy key** "release workflow" is its only bypass. The built-in `GITHUB_TOKEN`
(read-only by default) can't push there. The `release` job runs in the environment `release`
(deployment branches: `main` only), which holds the deploy key's private half as the secret
`RELEASE_DEPLOY_KEY`:

- the job checks out with `persist-credentials: false` and installs with `npm ci --ignore-scripts`,
  so no push credential and no dependency install script is around while the build runs;
- only the "Push the commit and the tag" step reads the secret. It writes the key to a private temp
  dir, pins GitHub's SSH host keys, pushes `HEAD:main` and the tag atomically to the SSH URL, and
  removes the key when the step ends;
- the tag ruleset on `v*` forbids updating and deleting tags (creating one is allowed). A pushed tag
  stays, so a failed release is fixed by releasing the next version, never by retagging. The
  "Refuse an existing tag" step says so.

A push made with the deploy key starts workflows (one made with the built-in token doesn't), so after
a release `ci.yml` and `pages.yml` run on the new commit on `main`. If GitHub rotates its SSH host
keys, update the pinned `known_hosts` in the push step (`gh api meta` lists the current ones).

If a release is out but a store publish failed and re-running the job can't fix it, run the
workflow again with the same version and **stores_only** on. It publishes the `.vsix` of the
existing GitHub release to the two stores, after checking its build attestation, and does nothing
else.

The Claude Code plugin (`claude-plugin/`, listed by `.claude-plugin/marketplace.json`) is released
with the package: the workflow runs `tools/release.sh sync-plugin X.Y.Z`, which sets the version in
`plugin.json`, in the marketplace entry and in every `@X.Y.Z` pin of the npm package (`.mcp.json`,
and the npx fallback in the skill and the commands), and the release commit includes those files.
The pin names a version that npm gets a minute later, in the npm job, so for that minute the plugin
installed from `main` can't start its server. `test/contracts/claude-plugin.test.ts` fails when
the versions disagree or a mention of the package in the plugin has no pin.

The documentation site rebuilds after each successful release, so the Release notes page follows
each release.

## Package locally

```bash
npm run package      # the .vsix
npm run pack:npm     # the npm tarball (CLI + MCP server) → out/*.tgz
```
