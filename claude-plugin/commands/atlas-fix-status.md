---
description: Show the diff that makes spec Status lines match their tasks.md (prints only; applies nothing until you say so)
argument-hint: "[spec-id ...]"
allowed-tools: Bash(speckit-atlas fix-status:*), Bash(npx -y -p @cosmic-chimps/speckit-atlas@0.1.5 speckit-atlas fix-status:*), Bash(command -v speckit-atlas)
---

Show the SpecKit Atlas status fix for this project, and stop.

1. Run `speckit-atlas fix-status $ARGUMENTS` from the project root. If `command -v speckit-atlas`
   finds nothing, run
   `npx -y -p @cosmic-chimps/speckit-atlas@0.1.5 speckit-atlas fix-status $ARGUMENTS` instead.
   It prints a unified diff and writes nothing. No arguments means every spec.
2. Show the diff. If it is empty, say that every status already matches its tasks.
3. Anything Atlas reports on stderr (for example an inline status it cannot patch) is for the user
   to edit by hand: pass it on.
4. **Stop here.** Apply the diff (`speckit-atlas fix-status $ARGUMENTS | git apply`) only if the
   user tells you to, in this session. Never write `Completed`: only the lead does.
