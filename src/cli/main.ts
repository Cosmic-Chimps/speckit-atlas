import { parseArgs } from "node:util";
import {
  formatText,
  KNOWN_CHECK_RULES,
  resolveCheckRules,
  unknownRuleMessage,
  type GraphOptions,
  type QueryKind,
} from "../core/index.js";
import { planFixStatus } from "../platform/fixStatus.js";
import { runQuery } from "../platform/runQuery.js";

/**
 * `speckit-atlas` — headless CLI over the shared core + read-only node:fs scan.
 * JSON by default (the contract); `--format text` for humans. `check` exits 1 on failure; usage
 * errors (including an unknown `--rule`) exit 2. `fix-status` prints a unified diff of the Status
 * lines to fix on stdout (summary on stderr) and never writes a file: you apply the diff.
 * Read-only, offline, no telemetry.
 */
const RULES = KNOWN_CHECK_RULES.join(", ");
const USAGE = `speckit-atlas <command> [options]

commands:
  graph                     the whole graph (all projects, or --project)
  spec <spec-id>            a spec's dependsOn / dependedOnBy
  specs-for-file <path>     which spec(s) reference a source file (reverse traceability)
  status                    implementation-status / completeness summary
  orphans                   isolated specs
  check [--rule <rules>]    evaluate rules; exit 1 on failure, exit 2 on an unknown rule
  fix-status [spec-id ...]  print a unified diff that fixes Status lines to match tasks.md
                            (never writes; apply it yourself, from the repo root:
                            speckit-atlas fix-status | git apply)

options:
  --root <dir>              workspace root (default: cwd)
  --project <id>            scope to one project
  --format json|text        output format (default: json)
  --rule <rules>            check rule(s): one, a comma-separated list, or "all" (every rule
                            except no-orphans). Default: no-orphans.
                            Known rules: ${RULES}, all
  heuristics, on by default (turn off): --no-slug-mentions --no-shared-entities --no-spec-to-code
  heuristics, off by default (opt in):   --bare-numbers
    --bare-numbers is the risky tier that links specs mentioning a bare feature number.
    --no-spec-to-code drops the spec -> code layer, so specs-for-file finds no matches.
    --slug-mentions, --shared-entities and --spec-to-code are accepted for compatibility
    (they are already on).
`;

export function run(argv: readonly string[]): number {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        root: { type: "string" },
        project: { type: "string" },
        format: { type: "string", default: "json" },
        rule: { type: "string", default: "no-orphans" },
        "slug-mentions": { type: "boolean" },
        "no-slug-mentions": { type: "boolean" },
        "shared-entities": { type: "boolean" },
        "no-shared-entities": { type: "boolean" },
        "bare-numbers": { type: "boolean" },
        "spec-to-code": { type: "boolean" },
        "no-spec-to-code": { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n\n${USAGE}`);
    return 2;
  }

  const { values, positionals } = parsed;
  if (values.help || positionals.length === 0) {
    process.stdout.write(USAGE);
    return values.help ? 0 : 2;
  }

  const command = positionals[0];
  if (command === "fix-status") {
    return runFixStatus(values.root ?? process.cwd(), values.project ?? null, positionals.slice(1));
  }
  const kinds: Record<string, QueryKind> = {
    graph: "graph",
    spec: "spec",
    "specs-for-file": "file",
    status: "status",
    orphans: "orphans",
    check: "check",
  };
  const kind = kinds[command];
  if (!kind) {
    process.stderr.write(`Unknown command "${command}"\n\n${USAGE}`);
    return 2;
  }
  if (kind === "spec" && !positionals[1]) {
    process.stderr.write(`"spec" requires a <spec-id>\n\n${USAGE}`);
    return 2;
  }
  if (kind === "file" && !positionals[1]) {
    process.stderr.write(`"specs-for-file" requires a <path>\n\n${USAGE}`);
    return 2;
  }

  if (kind === "check") {
    const { unknown } = resolveCheckRules(values.rule ?? "");
    if (unknown.length > 0) {
      process.stderr.write(`${unknownRuleMessage(unknown[0])}\n\n${USAGE}`);
      return 2;
    }
  }

  const options: Partial<GraphOptions> = {
    ...(values["no-slug-mentions"] ? { slugMentions: false } : {}),
    ...(values["slug-mentions"] ? { slugMentions: true } : {}),
    ...(values["no-shared-entities"] ? { sharedEntities: false } : {}),
    ...(values["shared-entities"] ? { sharedEntities: true } : {}),
    ...(values["bare-numbers"] ? { bareNumbers: true } : {}),
    ...(values["spec-to-code"] ? { specToCode: true } : {}),
    ...(values["no-spec-to-code"] ? { specToCode: false } : {}),
  };

  const result = runQuery({
    root: values.root ?? process.cwd(),
    kind,
    specId: positionals[1],
    path: positionals[1],
    rule: values.rule,
    projectId: values.project ?? null,
    options,
  });

  const output = values.format === "text" ? formatText(result) : JSON.stringify(result, null, 2);
  process.stdout.write(output + "\n");

  // Only `check` failures (and usage errors above) produce a nonzero exit.
  if (result.kind === "check" && result.data && (result.data as { ok: boolean }).ok === false) {
    return 1;
  }
  return 0;
}

/**
 * `fix-status`: stdout carries ONLY a unified diff (so `fix-status | git apply` works; empty when
 * there is nothing to fix); the summary and every report-only line go to stderr. Writes nothing.
 */
function runFixStatus(root: string, projectId: string | null, specIds: readonly string[]): number {
  const { entries, unknownIds } = planFixStatus({ root, projectId, specIds });
  if (unknownIds.length > 0) {
    process.stderr.write(`Unknown spec id: ${unknownIds.join(", ")}\n\n${USAGE}`);
    return 2;
  }
  const changed = entries.filter((e) => e.diff !== "");
  const notes: string[] = [];
  for (const e of entries) {
    const why = e.plan.report ?? (e.plan.action === "report" ? e.plan.reason : null);
    if (why) {
      notes.push(`  report  ${e.specId}: ${why}`);
    }
  }
  process.stdout.write(changed.map((e) => e.diff).join(""));
  const lines = [
    `fix-status: ${changed.length} Status line(s) to fix, ${notes.length} reported, ${entries.length} spec(s) checked. Nothing was written.`,
    ...changed.map((e) => `  fix     ${e.specId}: ${e.file}: ${e.plan.reason}`),
    ...notes,
  ];
  if (changed.length > 0) {
    lines.push("Apply from the repository root:  speckit-atlas fix-status | git apply");
  }
  process.stderr.write(lines.join("\n") + "\n");
  return 0;
}

// Bin entry.
// exitCode (not process.exit) so piped stdout >64 KB is flushed before the process ends.
process.exitCode = run(process.argv.slice(2));
