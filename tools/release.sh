#!/usr/bin/env bash
# Keeps SpecKit Atlas's release notes: CHANGELOG.md holds the released sections, changelog.d/ the
# notes of the next release, one file per change. Ported from Caravana's tools/release.sh, minus its
# build and signing parts: Atlas builds its .vsix and npm tarball in .github/workflows/release.yml.
#
#   tools/release.sh notes VERSION      print VERSION's section of CHANGELOG.md, without its heading
#   tools/release.sh issues VERSION     print the GitHub issue numbers VERSION's section names, one per
#                                       line, ascending (may print nothing)
#   tools/release.sh unreleased         print what the next release would say, gathered from
#                                       changelog.d/ (may print nothing)
#   tools/release.sh prepare VERSION    gather changelog.d/*.md into "## [VERSION] - <today, UTC>" in
#                                       CHANGELOG.md and delete the files
#   tools/release.sh commit VERSION     stage CHANGELOG.md and changelog.d/ (deletions included) and
#                                       commit what is staged as "chore(release): VERSION"
#   tools/release.sh check              fail on a bad file in changelog.d/ or an Unreleased section
#
#   CHANGELOG       path of the changelog (default: CHANGELOG.md at the repository root)
#   CHANGELOG_DIR   the notes directory (default: changelog.d at the repository root)
#
# Notes are not written in CHANGELOG.md. Each change adds one file in changelog.d/ (its README.md says
# how; the README is never gathered), so two branches never edit the same lines, and a branch merged or
# rebased after a release can't put its notes inside the released section, which a shared
# "## [Unreleased]" heading allowed without a conflict. A file holds "### Added", "### Changed",
# "### Fixed", "### Security" and "### Upgrade" subsections of "- " bullets (continuation lines
# indented). Blank lines are ignored, so "### Added" may be followed by a blank line (prettier's
# style) or by the bullets directly.
#
# VERSION is X.Y.Z, without a leading "v". CHANGELOG.md uses the Keep a Changelog heading
# "## [X.Y.Z] - YYYY-MM-DD". The bare "## X.Y.Z - date" form is read too.
#
# notes prints the lines under "## [VERSION] - date" up to the next "## ", blank lines trimmed at both
# ends. The release workflow publishes that as the GitHub release's notes. It fails when the section is
# missing or empty, so no release goes out with nothing to say.
#
# issues reads that same section and prints the numbers of the GitHub issues it names, once each. An
# issue is named only as "GitHub issue #N" or "GitHub issues #N, #M and #K" (a list joined by ", "
# and/or " and "); a bare "#12" elsewhere is not one. Bullets wrap, so the section's white space is
# joined into single spaces first. The release workflow closes each of them with a "Fixed in vX.Y.Z"
# comment.
#
# prepare writes one "## [VERSION] - <date>" section above the newest released one (below the intro):
# one subsection per kind (Added, Changed, Fixed, Security, Upgrade, in that order), each kind's bullets
# in the files' name order and then their order in the file. It deletes the files it gathered. It
# refuses when changelog.d/ has no notes, when check fails, and when VERSION already has a section, and
# then changes nothing.
#
# commit is what the release workflow runs after prepare: it stages CHANGELOG.md and changelog.d/ with
# "git add -A" so the deleted notes are committed too, or the next release would gather them again, and
# commits whatever is staged (the workflow stages package.json and package-lock.json first), so run it
# on a clean checkout.
#
# check names the file and line of a note with a bad name, an empty file, a heading that isn't one of
# the five kinds, an empty subsection, or text that isn't a bullet. It also fails when CHANGELOG.md has
# an Unreleased section ("## [Unreleased]" or "## Unreleased"): a branch started before this rule
# brings it back when merged. It reads only the notes and that one rule: the headings of released
# sections (for instance "### Added (graph model)") are never checked.
#
# tools/changelog-test.sh tests all of these commands.
set -euo pipefail

# Files come in name order, the same on every system.
export LC_COLLATE=C

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
changelog="${CHANGELOG:-$root/CHANGELOG.md}"
fragdir="${CHANGELOG_DIR:-$root/changelog.d}"

kinds="Added Changed Fixed Security Upgrade"

usage() {
  echo "usage: tools/release.sh notes VERSION | issues VERSION | unreleased | prepare VERSION | commit VERSION | check" >&2
  exit 2
}

# A version is X.Y.Z: what npm, the VS Code Marketplace and Open VSX all take (no pre-release suffix).
check_version() {
  [[ "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
    { echo "release: version $1 isn't X.Y.Z" >&2; exit 2; }
}

# The lines under the heading "## [NAME]" (or "## NAME"), then the end of the line or " - date",
# up to the next "## ", blank lines at either end trimmed.
section() {
  awk -v v="$1" '
    /^## / { on = (($2 == v || $2 == "[" v "]") && (NF == 2 || $3 == "-")); next }
    on' "$changelog" | sed -e '/./,$!d' | sed -e ':a' -e '/^\n*$/{$d;N;ba' -e '}'
}

# The note files, one path per line, in name order; README.md is never one of them.
fragment_files() {
  local f
  for f in "$fragdir"/*.md; do
    [ -f "$f" ] || continue
    [ "${f##*/}" = "README.md" ] || printf '%s\n' "$f"
  done
}

# What the notes say, one "### Kind" subsection per kind that has bullets, a blank line after the
# heading (prettier's style, which CI's format check holds CHANGELOG.md to). Blank lines inside the
# notes are dropped, so the bullets of every file run together.
gather() {
  local kind chunk first=1
  for kind in $kinds; do
    chunk="$(fragment_files | while IFS= read -r f; do
      awk -v k="$kind" '
        /^###[[:space:]]/ { on = ($2 == k && NF == 2); next }
        /^#/ { on = 0; next }
        on && /[^[:space:]]/ { print }' "$f"
    done)"
    [ -n "$chunk" ] || continue
    if [ "$first" -eq 0 ]; then echo; fi
    first=0
    printf '### %s\n\n%s\n' "$kind" "$chunk"
  done
}

notes() {
  local version="$1" text
  check_version "$version"
  text="$(section "$version")"
  if [ -z "$text" ]; then
    echo "release: CHANGELOG.md has no section \"## [$version] - <date>\", or it is empty" >&2
    # The usual cause: the notes are still in changelog.d/. Say how to fix it.
    if [ -n "$(fragment_files)" ]; then
      echo "release: run \"tools/release.sh prepare $version\" first" >&2
    fi
    exit 1
  fi
  printf '%s\n' "$text"
}

# issues VERSION: the GitHub issue numbers VERSION's notes name, ascending, once each. notes exits 1 for
# a missing section, so this does too; a section that names none prints nothing.
issues() {
  local text phrases
  text="$(notes "$1" | tr -s '[:space:]' ' ')"
  phrases="$(printf '%s\n' "$text" |
    grep -oE 'GitHub issues? #[0-9]+((, and | and |, )#[0-9]+)*' || true)"
  [ -n "$phrases" ] || return 0
  printf '%s\n' "$phrases" | grep -oE '#[0-9]+' | tr -d '#' | sort -un
}

unreleased() {
  gather
}

# Problems with the notes and with CHANGELOG.md, one per line as "release: file:line: what" (or
# "release: file: what"), on stdout. Prints nothing when all is well.
problems() {
  local f name dir
  dir="${fragdir##*/}"
  if [ -d "$fragdir" ]; then
    for f in "$fragdir"/* "$fragdir"/.[!.]*; do
      [ -e "$f" ] || continue
      name="${f##*/}"
      [ "$name" != "README.md" ] || continue
      if ! [[ "$name" =~ ^[a-z0-9.-]+\.md$ ]] || [[ "$name" == .* ]] || [ ! -f "$f" ]; then
        echo "release: $dir/$name: bad name; use lowercase letters, digits, dots and dashes, then .md (a file, not a folder)"
        continue
      fi
      awk -v p="release: $dir/$name" '
        function bad(msg) { printf "%s:%d: %s\n", p, NR, msg }
        function endsub() { if (cur != "" && !bullets) printf "%s:%d: subsection \"%s\" has no bullets\n", p, subline, cur }
        /[^[:space:]]/ { text = 1 }
        /^#/ {
          endsub()
          if ($0 ~ /^### (Added|Changed|Fixed|Security|Upgrade)[[:space:]]*$/) { cur = $2; subline = NR; bullets = 0 }
          else { bad("heading \"" $0 "\" is not one of ### Added, ### Changed, ### Fixed, ### Security, ### Upgrade"); cur = "x"; bullets = 1 }
          next
        }
        !/[^[:space:]]/ { next }
        cur == "" { bad("text outside a subsection (start with ### Added, ### Changed, ### Fixed, ### Security or ### Upgrade)"); next }
        /^- / { bullets = 1; next }
        /^[[:space:]]/ && bullets { next }
        { bad("text that is not a \"- \" bullet or an indented continuation line"); bullets = 1 }
        END {
          endsub()
          if (!text) printf "%s: empty file\n", p
        }' "$f"
    done
  fi
  if [ -f "$changelog" ]; then
    # "## [Unreleased]" and "## Unreleased", in any case, with or without text after it.
    if awk 'tolower($0) ~ /^##[ \t]+\[?unreleased\]?([ \t]|$)/ { found = 1 } END { exit !found }' "$changelog"; then
      echo "release: CHANGELOG.md has an Unreleased section; notes now live in changelog.d/. Move its bullets into a new changelog.d/<name>.md (one \"### Added/Changed/Fixed/Security/Upgrade\" subsection per kind) and delete the section."
    fi
  fi
  return 0
}

check() {
  local out
  out="$(problems)"
  if [ -n "$out" ]; then
    printf '%s\n' "$out" >&2
    exit 1
  fi
  echo "release: changelog.d/ and CHANGELOG.md are in order"
}

prepare() {
  local version="$1" date tmp body out
  check_version "$version"
  if awk -v v="$version" '/^## / && ($2 == v || $2 == "[" v "]") { found = 1 } END { exit !found }' "$changelog"; then
    echo "release: CHANGELOG.md already has a section for $version" >&2
    exit 1
  fi
  if [ -z "$(fragment_files)" ]; then
    echo "release: no notes in changelog.d ($fragdir): nothing to release" >&2
    exit 1
  fi
  out="$(problems)"
  if [ -n "$out" ]; then
    printf '%s\n' "$out" >&2
    echo "release: fix these before releasing" >&2
    exit 1
  fi
  date="$(date -u +%Y-%m-%d)"
  tmp="$(mktemp)"
  body="$(mktemp)"
  gather >"$body"
  if ! [ -s "$body" ]; then
    rm -f "$tmp" "$body"
    echo "release: no notes in changelog.d ($fragdir): nothing to release" >&2
    exit 1
  fi
  # Above the newest released section (below the intro); with none yet, at the end.
  awk -v v="$version" -v d="$date" -v bodyfile="$body" '
    function put(   line) {
      print "## [" v "] - " d
      print ""
      while ((getline line < bodyfile) > 0) print line
      close(bodyfile)
    }
    !done && /^## / { put(); print ""; done = 1 }
    { print }
    END { if (!done) { print ""; put() } }' "$changelog" >"$tmp"
  cat "$tmp" >"$changelog"
  fragment_files | while IFS= read -r f; do rm -f "$f"; done
  rm -f "$tmp" "$body"
  echo "CHANGELOG.md: changelog.d/ is now \"## [$version] - $date\""
}

commit_release() {
  local version="$1"
  check_version "$version"
  # Each path from its own folder, so the repository is the one that holds it. -A stages the
  # deleted notes as well as the rewritten changelog.
  (cd "$(dirname "$changelog")" && git add -A -- "${changelog##*/}")
  (cd "$(dirname "$fragdir")" && git add -A -- "${fragdir##*/}")
  # Ask the index, so a deleted file counts as a change.
  if (cd "$(dirname "$changelog")" && git diff --cached --quiet); then
    echo "release: CHANGELOG.md and changelog.d/ have nothing new to commit"
    return 0
  fi
  (cd "$(dirname "$changelog")" && git commit -q -m "chore(release): $version")
  echo "release: committed chore(release): $version"
}

case "${1:-}" in
notes)
  [ $# -eq 2 ] || usage
  notes "$2"
  ;;
issues)
  [ $# -eq 2 ] || usage
  issues "$2"
  ;;
unreleased)
  [ $# -eq 1 ] || usage
  unreleased
  ;;
prepare)
  [ $# -eq 2 ] || usage
  prepare "$2"
  ;;
commit)
  [ $# -eq 2 ] || usage
  commit_release "$2"
  ;;
check)
  [ $# -eq 1 ] || usage
  check
  ;;
*) usage ;;
esac
