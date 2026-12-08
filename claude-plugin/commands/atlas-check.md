---
description: Check every spec's status and structure with SpecKit Atlas and report the violations by spec
allowed-tools: Bash(speckit-atlas check:*), Bash(npx -y -p @cosmic-chimps/speckit-atlas@0.1.5 speckit-atlas check:*), Bash(command -v speckit-atlas)
---

Run the SpecKit Atlas checks on this project and report the result.

1. Run `speckit-atlas check --rule all --format text`. If `command -v speckit-atlas` finds nothing,
   run `npx -y -p @cosmic-chimps/speckit-atlas@0.1.5 speckit-atlas check --rule all --format text`
   instead. Run it from the project root. Exit code 1 means a violation, not a failure of the tool.
2. If every rule passes, say so in one line.
3. Otherwise report the violations grouped by spec, in plain words: what is wrong, what the
   status should be, and what the status line says now. Name the rule that failed.
4. Say that `/atlas-fix-status` prints the fix for status mismatches. Do not change any file.
