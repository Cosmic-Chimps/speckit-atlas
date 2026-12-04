#!/usr/bin/env bash
# Tests for the release notes commands of tools/release.sh (notes, issues, unreleased, prepare, commit, check, sync-plugin).
# Every scenario runs in a fresh temporary tree (mktemp -d) through the script's CHANGELOG and
# CHANGELOG_DIR overrides, so the real CHANGELOG.md and changelog.d/ are never touched. The release-path
# scenarios make a throwaway git repository there, with git's global and system settings left out.
# Exits 1 when any scenario fails. Ported from Caravana's tools/changelog-test.sh to Atlas's Keep a
# Changelog headings ("## [X.Y.Z] - YYYY-MM-DD").
#
#   bash tools/changelog-test.sh
set -uo pipefail

script="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/release.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# A git that ignores the machine's settings (signing, hooks, default branch) and has an author.
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@example.com
export GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@example.com

fails=0
total=0
out=""
code=0

pass() { total=$((total + 1)); echo "ok   $1"; }
fail() { total=$((total + 1)); fails=$((fails + 1)); echo "FAIL $1"; echo "     $2"; }

# A fresh tree: CHANGELOG.md with the intro and two released sections, and an empty changelog.d/
fresh() {
  rm -rf "$work/t"
  mkdir -p "$work/t/changelog.d"
  cat >"$work/t/CHANGELOG.md" <<'EOF'
# Changelog

Intro line.

## [0.2.0] - 2026-01-02

### Fixed
- Old fix.

## [0.1.0] - 2026-01-01

### Added (graph model)
- First thing.
EOF
  export CHANGELOG="$work/t/CHANGELOG.md" CHANGELOG_DIR="$work/t/changelog.d"
}

# run ARGS...: the script's output (both streams) in $out, its exit code in $code
run() {
  out="$("$script" "$@" 2>&1)"
  code=$?
}

expect_code() { # NAME WANTED
  if [ "$code" -eq "$2" ]; then pass "$1"; else fail "$1" "exit $code, wanted $2; output: $out"; fi
}

expect_has() { # NAME TEXT: $out contains TEXT
  case "$out" in
  *"$2"*) pass "$1" ;;
  *) fail "$1" "output lacks \"$2\"; output: $out" ;;
  esac
}

# A note file: frag NAME, the content on stdin
frag() { cat >"$CHANGELOG_DIR/$1"; }

two_fragments() {
  frag a-first.md <<'EOF'
### Added

- A one.
  continues here.
- A two.

### Fixed

- Fix from a.

### Upgrade

- Upgrade from a.
EOF
  # Bullets right under the heading (not prettier's style) work the same.
  frag b-second.md <<'EOF'
### Changed
- Change from b.

### Added
- B one.

### Fixed
- Fix from b.
EOF
  echo "A README that is never gathered." >"$CHANGELOG_DIR/README.md"
}

expected="### Added

- A one.
  continues here.
- A two.
- B one.

### Changed

- Change from b.

### Fixed

- Fix from a.
- Fix from b.

### Upgrade

- Upgrade from a."

# ---- prepare with two notes that share kinds
fresh
two_fragments
run prepare 0.3.0
expect_code "prepare with two notes succeeds" 0
if [ ! -e "$CHANGELOG_DIR/a-first.md" ] && [ ! -e "$CHANGELOG_DIR/b-second.md" ] && [ -f "$CHANGELOG_DIR/README.md" ]; then
  pass "prepare deletes the notes and keeps the README"
else
  fail "prepare deletes the notes and keeps the README" "left: $(ls "$CHANGELOG_DIR")"
fi
run notes 0.3.0
expect_code "notes reads the prepared version" 0
if [ "$out" = "$expected" ]; then
  pass "kinds in order, bullets in file-name order"
else
  fail "kinds in order, bullets in file-name order" "got: $out"
fi
head_lines="$(sed -n 1,7p "$CHANGELOG")"
case "$head_lines" in
"# Changelog

Intro line.

## [0.3.0] - $(date -u +%Y-%m-%d)

### Added") pass "the new section sits right after the intro, dated today (UTC)" ;;
*) fail "the new section sits right after the intro, dated today (UTC)" "top: $head_lines" ;;
esac
if grep -q '^\[0.3.0\] \[0.2.0\] \[0.1.0\] $' < <(grep '^## ' "$CHANGELOG" | awk '{ print $2 }' | tr '\n' ' '); then
  pass "the new section is above the released ones"
else
  fail "the new section is above the released ones" "$(grep '^## ' "$CHANGELOG")"
fi
if grep -q -B1 '^## \[0.2.0\]' "$CHANGELOG" && [ "$(grep -B1 '^## \[0.2.0\]' "$CHANGELOG" | head -1)" = "" ]; then
  pass "a blank line separates the new section from the next one"
else
  fail "a blank line separates the new section from the next one" "$(cat "$CHANGELOG")"
fi
if grep -q 'First thing.' < <(sed -n '/^## \[0.2.0\]/,$p' "$CHANGELOG") && grep -q '^- Old fix.$' "$CHANGELOG"; then
  pass "released sections are untouched"
else
  fail "released sections are untouched" "released text is missing"
fi
run prepare 0.3.0
expect_code "prepare refuses a version that already has a section" 1
fresh
two_fragments
run prepare 0.2.0
expect_code "prepare refuses an existing released version too" 1
run check
expect_code "check passes after a refused prepare (nothing was deleted)" 0
if [ -f "$CHANGELOG_DIR/a-first.md" ]; then pass "a refused prepare keeps the notes"; else fail "a refused prepare keeps the notes" "a-first.md is gone"; fi
run prepare not-a-version
expect_code "prepare refuses a bad version" 2

# ---- prepare with none
fresh
before="$(cat "$CHANGELOG")"
run prepare 0.3.0
expect_code "prepare with no notes is refused" 1
expect_has "the refusal says there are no notes in changelog.d" "no notes in changelog.d"
if [ "$(cat "$CHANGELOG")" = "$before" ]; then pass "a refused prepare leaves CHANGELOG.md as it was"; else fail "a refused prepare leaves CHANGELOG.md as it was" "changed"; fi
echo "only a readme" >"$CHANGELOG_DIR/README.md"
run prepare 0.3.0
expect_code "a README alone is no notes" 1
rm -rf "$CHANGELOG_DIR"
run prepare 0.3.0
expect_code "a missing changelog.d is no notes" 1

# ---- prepare refuses a broken note
fresh
frag bad.md <<'EOF'
### Added
- Fine.

### Misc
- Not a kind.
EOF
before="$(cat "$CHANGELOG")"
run prepare 0.3.0
expect_code "prepare refuses a note that check would fail" 1
if [ "$(cat "$CHANGELOG")" = "$before" ] && [ -f "$CHANGELOG_DIR/bad.md" ]; then pass "and changes nothing"; else fail "and changes nothing" "files changed"; fi

# ---- unreleased
fresh
run unreleased
expect_code "unreleased with no notes succeeds" 0
if [ -z "$out" ]; then pass "unreleased prints nothing with no notes"; else fail "unreleased prints nothing with no notes" "output: $out"; fi
two_fragments
run unreleased
expect_code "unreleased with notes succeeds" 0
if [ "$out" = "$expected" ]; then pass "unreleased prints what prepare would write"; else fail "unreleased prints what prepare would write" "got: $out"; fi
if [ -f "$CHANGELOG_DIR/a-first.md" ]; then pass "unreleased deletes nothing"; else fail "unreleased deletes nothing" "notes gone"; fi

# ---- notes
fresh
two_fragments
run notes 0.3.0
expect_code "notes on a version with no section fails" 1
expect_has "and points to prepare while notes wait in changelog.d" "tools/release.sh prepare 0.3.0"
run notes 0.2.0
expect_code "notes on a released version works" 0
if [ "$out" = "### Fixed
- Old fix." ]; then pass "notes prints the section without its heading"; else fail "notes prints the section without its heading" "got: $out"; fi

# ---- issues
fresh
run issues 0.2.0
expect_code "issues with no issue named succeeds" 0
if [ -z "$out" ]; then pass "issues prints nothing when no issue is named"; else fail "issues prints nothing when no issue is named" "output: $out"; fi

cat >"$CHANGELOG" <<'EOF'
# Changelog

## [0.4.0] - 2026-02-01

### Fixed
- **One.** (GitHub issue #53) A fix.

## [0.3.0] - 2026-01-15

### Fixed
- **Three.** Fixes GitHub issues #9, #12 and #10 together.
- **Wrapped.** The phrase breaks across lines (GitHub issue
  #44) as bullets do.
- **Twice.** (GitHub issue #12) Named again, and a bare #7 is not an issue.

## [0.2.0] - 2026-01-02

### Fixed
- Old fix, bare #7 only.
EOF
run issues 0.4.0
expect_code "issues with one issue named succeeds" 0
if [ "$out" = "53" ]; then pass "issues prints the one number"; else fail "issues prints the one number" "got: $out"; fi
run issues 0.3.0
expect_code "issues with a list, a wrapped phrase and a repeat succeeds" 0
if [ "$out" = "9
10
12
44" ]; then
  pass "issues reads a list with and, a wrapped phrase, ascending and once each"
else
  fail "issues reads a list with and, a wrapped phrase, ascending and once each" "got: $out"
fi
case "$out" in
*7*) fail "issues ignores a bare #7" "got: $out" ;;
*) pass "issues ignores a bare #7" ;;
esac
run issues 0.2.0
expect_code "issues on a section with only a bare #7 succeeds" 0
if [ -z "$out" ]; then pass "and prints nothing"; else fail "and prints nothing" "got: $out"; fi
run issues 9.9.9
expect_code "issues on a version with no section fails" 1

# ---- check passes
fresh
run check
expect_code "check passes with no notes" 0
two_fragments
run check
expect_code "check passes with good notes and a README" 0
printf '### Added\n- Fine.\n' >"$CHANGELOG_DIR/019.5-create-without-deploy.md"
run check
expect_code "check takes a feature number with a dot in the name" 0

# ---- check fails
fresh
frag bad-kind.md <<'EOF'
### Added
- Fine.

### Misc
- Not a kind.
EOF
run check
expect_code "check fails on a heading that is not one of the five kinds" 1
expect_has "and names the file and the line" "changelog.d/bad-kind.md:4"

fresh
frag stray.md <<'EOF'
Some words first.

### Added
- Fine.
EOF
run check
expect_code "check fails on text outside a subsection" 1
expect_has "and names the file and the line (outside)" "changelog.d/stray.md:1"

fresh
frag stray2.md <<'EOF'
### Added
- Fine.
A line that is not a bullet.
EOF
run check
expect_code "check fails on text that is not a bullet" 1
expect_has "and names the file and the line (not a bullet)" "changelog.d/stray2.md:3"

fresh
frag title.md <<'EOF'
# A title

### Added
- Fine.
EOF
run check
expect_code "check fails on a title heading" 1
expect_has "and names the file and the line (title)" "changelog.d/title.md:1"

fresh
frag empty-section.md <<'EOF'
### Added

### Fixed
- Fine.
EOF
run check
expect_code "check fails on a subsection with no bullets" 1
expect_has "and names the line of the subsection" "changelog.d/empty-section.md:1"

fresh
: >"$CHANGELOG_DIR/empty.md"
run check
expect_code "check fails on an empty file" 1
expect_has "and names the file" "changelog.d/empty.md: empty file"

fresh
printf '\n\n' >"$CHANGELOG_DIR/blank.md"
run check
expect_code "check fails on a file of only blank lines" 1

fresh
printf '### Added\n- Fine.\n' >"$CHANGELOG_DIR/Bad_Name.md"
run check
expect_code "check fails on a bad name (capitals and an underscore)" 1
expect_has "and names the file (bad name)" "changelog.d/Bad_Name.md: bad name"

fresh
printf '### Added\n- Fine.\n' >"$CHANGELOG_DIR/notes.txt"
run check
expect_code "check fails on a file that is not .md" 1
expect_has "and names the file (not .md)" "changelog.d/notes.txt: bad name"

fresh
printf '### Added\n- Fine.\n' >"$CHANGELOG_DIR/.hidden.md"
run check
expect_code "check fails on a hidden file" 1

# ---- check fails on a stale Unreleased section (a branch started before the switch, merged after it)
unreleased_message='CHANGELOG.md has an Unreleased section; notes now live in changelog.d/. Move its bullets into a new changelog.d/<name>.md (one "### Added/Changed/Fixed/Security/Upgrade" subsection per kind) and delete the section.'

fresh
cat >"$CHANGELOG" <<'EOF'
# Changelog

Intro line.

## [Unreleased]

### Added

- A bullet from an old branch.

## [0.2.0] - 2026-01-02

### Fixed
- Old fix.
EOF
run check
expect_code "check fails on a ## [Unreleased] section with bullets" 1
expect_has "and says what to do" "release: $unreleased_message"

fresh
cat >"$CHANGELOG" <<'EOF'
# Changelog

Intro line.

## [Unreleased]

## [0.2.0] - 2026-01-02

### Fixed
- Old fix.
EOF
run check
expect_code "check fails on a ## [Unreleased] heading alone" 1
expect_has "and says what to do (heading alone)" "release: $unreleased_message"

fresh
cat >"$CHANGELOG" <<'EOF'
# Changelog

Intro line.

## Unreleased

### Added
- Bare heading.

## [0.2.0] - 2026-01-02

### Fixed
- Old fix.
EOF
run check
expect_code "check fails on a bare ## Unreleased section" 1
expect_has "and says what to do (bare heading)" "release: $unreleased_message"

fresh
printf '\n## [Unreleased]\n' >>"$CHANGELOG"
run check
expect_code "check fails on a ## [Unreleased] heading that is the last line" 1

fresh
printf '\n## [unreleased] - soon\n' >>"$CHANGELOG"
run check
expect_code "check fails on a lowercase [unreleased] heading with text after it" 1

fresh
printf '\nAn unreleased change is mentioned here.\n\n### Unreleased things\n' >>"$CHANGELOG"
run check
expect_code "check ignores the word unreleased outside a ## heading" 0

# ---- check leaves the released sections alone
fresh
cat >"$CHANGELOG" <<'EOF'
# Changelog

Intro line.

## [0.2.0] - 2026-01-02

### Added (graph model)

- Old style heading.

### Added (extension scaffold)

### Fixed, sort of
- Other.

### Whatever
EOF
run check
expect_code "check does not validate the headings of released sections" 0

fresh
two_fragments
run prepare 0.3.0
expect_code "prepare works on a tree that has no Unreleased section" 0
run check
expect_code "check passes after prepare" 0

fresh
echo "- stray" >>"$CHANGELOG"
printf '### Added\n- Fine.\n' >"$CHANGELOG_DIR/ok.md"
run prepare 0.3.0
expect_code "prepare works when CHANGELOG.md has trailing text" 0

fresh
cat >"$CHANGELOG" <<'EOF'
# Changelog

Intro line.
EOF
printf '### Added\n- The very first.\n' >"$CHANGELOG_DIR/ok.md"
run prepare 0.1.0
expect_code "prepare works on a changelog with no released section yet" 0
run notes 0.1.0
if [ "$out" = "### Added

- The very first." ]; then pass "and its notes read back"; else fail "and its notes read back" "got: $out"; fi

# ---- the prepared section: Keep a Changelog heading, below the intro, above the newest release
fresh
printf '### Fixed\n\n- Only fix.\n' >"$CHANGELOG_DIR/ok.md"
run prepare 1.2.3
expect_code "prepare writes a section for 1.2.3" 0
if grep -qx "## \[1.2.3\] - $(date -u +%Y-%m-%d)" "$CHANGELOG"; then pass "the heading is ## [X.Y.Z] - YYYY-MM-DD, dated today (UTC)"; else fail "the heading is ## [X.Y.Z] - YYYY-MM-DD, dated today (UTC)" "$(head -8 "$CHANGELOG")"; fi
if ! grep -q '^## 1.2.3' "$CHANGELOG"; then pass "no bare-version heading is written"; else fail "no bare-version heading is written" "found"; fi
run notes 1.2.3
if [ "$out" = "### Fixed

- Only fix." ]; then pass "notes extracts the bracketed section's body"; else fail "notes extracts the bracketed section's body" "got: $out"; fi
run notes 0.1.0
if [ "$out" = "### Added (graph model)
- First thing." ]; then pass "notes reads a released section with an old style subsection"; else fail "notes reads a released section with an old style subsection" "got: $out"; fi
run notes 1.2
expect_code "notes refuses a version that isn't X.Y.Z" 2
run notes v1.2.3
expect_code "notes refuses a leading v (the workflow strips it)" 2
run notes 1.2.3-rc.1
expect_code "notes refuses a pre-release suffix" 2

# A section in the bare "## X.Y.Z - date" form is read, and counts as existing for prepare.
fresh
printf '\n## 0.9.0 - 2025-05-05\n\n### Fixed\n- Bare form.\n' >>"$CHANGELOG"
run notes 0.9.0
if [ "$out" = "### Fixed
- Bare form." ]; then pass "notes also reads a bare ## X.Y.Z - date section"; else fail "notes also reads a bare ## X.Y.Z - date section" "got: $out"; fi
printf '### Added\n- Fine.\n' >"$CHANGELOG_DIR/ok.md"
run prepare 0.9.0
expect_code "prepare refuses a version whose bare-form section exists" 1

# ---- the release path, in a git repository (.github/workflows/release.yml)
# repo: a fresh tree committed on main, with the two notes and the README tracked.
repo() {
  fresh
  two_fragments
  printf '{ "version": "0.2.0" }\n' >"$work/t/package.json"
  git -C "$work/t" init -q -b main
  git -C "$work/t" add -A
  git -C "$work/t" commit -q -m "start"
}

# A dispatched run: prepare on main's tip, stage the version files, commit, tag.
repo
run prepare 0.3.0
expect_code "release: prepare in the checkout" 0
printf '{ "version": "0.3.0" }\n' >"$work/t/package.json"
git -C "$work/t" add package.json
run commit 0.3.0
expect_code "release: commit succeeds" 0
expect_has "release: commit says what it committed" "chore(release): 0.3.0"
if [ -z "$(git -C "$work/t" status --porcelain)" ]; then pass "release: nothing is left uncommitted"; else fail "release: nothing is left uncommitted" "$(git -C "$work/t" status --porcelain)"; fi
if [ "$(git -C "$work/t" ls-files changelog.d)" = "changelog.d/README.md" ]; then
  pass "release: the release commit deletes the notes and keeps the README"
else
  fail "release: the release commit deletes the notes and keeps the README" "tracked: $(git -C "$work/t" ls-files changelog.d)"
fi
if [ "$(git -C "$work/t" log -1 --format=%s)" = "chore(release): 0.3.0" ]; then pass "release: the commit message names the version"; else fail "release: the commit message names the version" "$(git -C "$work/t" log -1 --format=%s)"; fi
if [ "$(git -C "$work/t" show HEAD:package.json)" = '{ "version": "0.3.0" }' ]; then pass "release: the files staged before commit are in the same commit"; else fail "release: the files staged before commit are in the same commit" "package.json not in HEAD"; fi
if [ "$(git -C "$work/t" show --name-only --format= HEAD | grep . | LC_ALL=C sort | tr '\n' ' ')" = "CHANGELOG.md changelog.d/a-first.md changelog.d/b-second.md package.json " ]; then
  pass "release: the commit holds exactly the changelog, the deleted notes and the version file"
else
  fail "release: the commit holds exactly the changelog, the deleted notes and the version file" "$(git -C "$work/t" show --name-only --format= HEAD)"
fi
git -C "$work/t" tag v0.3.0
run prepare 0.4.0
expect_code "release: the next release doesn't gather the same notes again" 1
expect_has "release: and says there is nothing to release" "no notes in changelog.d"
run commit 0.3.0
expect_code "commit with nothing new succeeds" 0
expect_has "commit with nothing new says so" "nothing new to commit"
if [ "$(git -C "$work/t" rev-list --count HEAD)" = 2 ]; then pass "commit with nothing new makes no commit"; else fail "commit with nothing new makes no commit" "$(git -C "$work/t" log --oneline)"; fi

# A note added after the release is the next release's alone.
printf '### Fixed\n- A later fix.\n' >"$CHANGELOG_DIR/later.md"
run unreleased
if [ "$out" = "### Fixed

- A later fix." ]; then pass "release: the next release has only newer notes"; else fail "release: the next release has only newer notes" "got: $out"; fi

# commit leaves unrelated files alone, even when modified.
repo
run prepare 0.3.0
echo "scratch" >"$work/t/scratch.txt"
printf '{ "version": "0.2.0", "x": 1 }\n' >"$work/t/package.json"
run commit 0.3.0
if [ "$(git -C "$work/t" show --name-only --format= HEAD | grep . | LC_ALL=C sort | tr '\n' ' ')" = "CHANGELOG.md changelog.d/a-first.md changelog.d/b-second.md " ]; then
  pass "commit takes only the changelog and changelog.d/, not other changes"
else
  fail "commit takes only the changelog and changelog.d/, not other changes" "$(git -C "$work/t" show --name-only --format= HEAD)"
fi

# ---- sync-plugin: the Claude Code plugin's three version strings follow the release
plugin_tree() {
  rm -rf "$work/p"
  mkdir -p "$work/p/plugin/.claude-plugin" "$work/p/plugin/commands" "$work/p/plugin/skills/speckit-atlas" "$work/p/.claude-plugin"
  cat >"$work/p/plugin/.claude-plugin/plugin.json" <<'EOF2'
{
  "name": "speckit-atlas",
  "version": "0.1.3",
  "keywords": ["a", "b"]
}
EOF2
  cat >"$work/p/.claude-plugin/marketplace.json" <<'EOF2'
{
  "name": "cosmic-chimps",
  "plugins": [
    {
      "name": "speckit-atlas",
      "source": "./claude-plugin",
      "version": "0.1.3"
    }
  ]
}
EOF2
  cat >"$work/p/plugin/.mcp.json" <<'EOF2'
{
  "mcpServers": {
    "speckit-atlas": {
      "command": "npx",
      "args": ["-y", "-p", "@cosmic-chimps/speckit-atlas@0.1.3", "speckit-atlas-mcp", "--root", "${CLAUDE_PROJECT_DIR}"]
    }
  }
}
EOF2
  cat >"$work/p/plugin/commands/one.md" <<'EOF2'
---
allowed-tools: Bash(npx -y -p @cosmic-chimps/speckit-atlas@0.1.3 speckit-atlas check:*)
---
Run `npx -y -p @cosmic-chimps/speckit-atlas@0.1.3 speckit-atlas check`.
EOF2
  cat >"$work/p/plugin/commands/two.md" <<'EOF2'
Run `npx -y -p @cosmic-chimps/speckit-atlas@0.1.3 speckit-atlas fix-status`.
EOF2
  cat >"$work/p/plugin/skills/speckit-atlas/SKILL.md" <<'EOF2'
No CLI: `npx -y -p @cosmic-chimps/speckit-atlas@0.1.3 speckit-atlas check --rule all`.
EOF2
  export PLUGIN_DIR="$work/p/plugin" MARKETPLACE="$work/p/.claude-plugin/marketplace.json"
}

plugin_tree
run sync-plugin 0.2.0
expect_code "sync-plugin succeeds" 0
expect_has "sync-plugin says the version" "Claude Code plugin is version 0.2.0"
if grep -q '"version": "0.2.0"' "$PLUGIN_DIR/.claude-plugin/plugin.json"; then pass "sync-plugin sets plugin.json"; else fail "sync-plugin sets plugin.json" "$(cat "$PLUGIN_DIR/.claude-plugin/plugin.json")"; fi
if grep -q '"version": "0.2.0"' "$MARKETPLACE"; then pass "sync-plugin sets the marketplace entry"; else fail "sync-plugin sets the marketplace entry" "$(cat "$MARKETPLACE")"; fi
if grep -q '"@cosmic-chimps/speckit-atlas@0.2.0"' "$PLUGIN_DIR/.mcp.json"; then pass "sync-plugin sets the pin in .mcp.json"; else fail "sync-plugin sets the pin in .mcp.json" "$(cat "$PLUGIN_DIR/.mcp.json")"; fi
if grep -q '"@cosmic-chimps/speckit-atlas@0.2.0"' "$PLUGIN_DIR/.mcp.json" &&
  [ "$(grep -c '@cosmic-chimps/speckit-atlas@0.2.0 speckit-atlas' "$PLUGIN_DIR/commands/one.md")" = 2 ] &&
  grep -q '@cosmic-chimps/speckit-atlas@0.2.0 speckit-atlas fix-status' "$PLUGIN_DIR/commands/two.md" &&
  grep -q '@cosmic-chimps/speckit-atlas@0.2.0 speckit-atlas check' "$PLUGIN_DIR/skills/speckit-atlas/SKILL.md"; then pass "sync-plugin sets every pin: commands (both lines) and the skill"; else fail "sync-plugin sets every pin: commands (both lines) and the skill" "$(grep -r speckit-atlas@ "$work/p")"; fi
if grep -rq '0.1.3' "$work/p"; then fail "sync-plugin leaves no old version" "$(grep -r 0.1.3 "$work/p")"; else pass "sync-plugin leaves no old version"; fi
if grep -q '"keywords": \["a", "b"\]' "$PLUGIN_DIR/.claude-plugin/plugin.json" && grep -q '"--root", "${CLAUDE_PROJECT_DIR}"' "$PLUGIN_DIR/.mcp.json"; then pass "sync-plugin keeps the files' formatting"; else fail "sync-plugin keeps the files' formatting" "$(cat "$PLUGIN_DIR/.mcp.json")"; fi
run sync-plugin 0.2.0
expect_code "sync-plugin twice is fine" 0

plugin_tree
run sync-plugin 1.0
expect_code "sync-plugin refuses a version that isn't X.Y.Z" 2
if grep -q '0.1.3' "$PLUGIN_DIR/.mcp.json"; then pass "and changes nothing"; else fail "and changes nothing" "$(cat "$PLUGIN_DIR/.mcp.json")"; fi

plugin_tree
sed -i.bak 's/speckit-atlas@0.1.3/speckit-atlas/' "$PLUGIN_DIR/.mcp.json"
run sync-plugin 0.2.0
expect_code "sync-plugin fails when .mcp.json has no pin" 1
if grep -q '"version": "0.1.3"' "$PLUGIN_DIR/.claude-plugin/plugin.json"; then pass "and writes none of the files"; else fail "and writes none of the files" "$(cat "$PLUGIN_DIR/.claude-plugin/plugin.json")"; fi

plugin_tree
sed -i.bak 's/speckit-atlas@0.1.3/speckit-atlas/' "$PLUGIN_DIR/commands/two.md"
run sync-plugin 0.2.0
expect_code "sync-plugin fails when a command has no pin" 1
expect_has "and names the command" "commands/two.md has no @0.2.0 pin"
if grep -q '"version": "0.1.3"' "$PLUGIN_DIR/.claude-plugin/plugin.json" && grep -q 'speckit-atlas@0.1.3' "$PLUGIN_DIR/commands/one.md"; then pass "and writes none of the files (command)"; else fail "and writes none of the files (command)" "$(grep -r 'version\|@' "$work/p")"; fi

plugin_tree
sed -i.bak 's/speckit-atlas@0.1.3/speckit-atlas/' "$PLUGIN_DIR/skills/speckit-atlas/SKILL.md"
run sync-plugin 0.2.0
expect_code "sync-plugin fails when the skill has no pin" 1

plugin_tree
rm "$PLUGIN_DIR"/commands/*.md
run sync-plugin 0.2.0
expect_code "sync-plugin fails when there are no commands" 1

plugin_tree
rm "$MARKETPLACE"
run sync-plugin 0.2.0
expect_code "sync-plugin fails when a file is missing" 1
unset PLUGIN_DIR MARKETPLACE

echo
if [ "$fails" -eq 0 ]; then
  echo "changelog-test: all $total checks passed"
else
  echo "changelog-test: $fails of $total checks failed" >&2
  exit 1
fi
