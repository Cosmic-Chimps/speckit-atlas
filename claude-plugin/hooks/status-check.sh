#!/usr/bin/env bash
# SpecKit Atlas status hook (PostToolUse on Edit|Write|MultiEdit). After an edit of a spec's
# tasks.md or spec.md, warns when the spec's **Status**: line no longer matches its tasks.
# Never blocks, never writes a file: every path ends in exit 0.
#
# This wrapper is the cheap part. The hook input (JSON) arrives on stdin; most edits are not a
# spec file, so it looks for "specs/" in the raw text first and leaves without starting node.
# It also leaves, silently, when the speckit-atlas CLI or node is missing: it never uses npx
# (a download in the middle of an edit is not acceptable). status-check.mjs does the rest.
input="$(cat)"
case "$input" in
*specs/*) ;;
*) exit 0 ;;
esac
command -v speckit-atlas >/dev/null 2>&1 || exit 0
command -v node >/dev/null 2>&1 || exit 0
printf '%s' "$input" | node "$(dirname "${BASH_SOURCE[0]}")/status-check.mjs" 2>/dev/null
exit 0
