import type {
  ArtifactPresence,
  TaskCompletion,
  FeatureFacts,
  FeatureInput,
  Reference,
  Warning,
} from "../model/types.js";
import {
  extractBareNumbers,
  extractCodeReferences,
  extractEntities,
  extractLinks,
} from "./heuristics.js";
import { findStatus } from "./statusLine.js";

/**
 * Parse ONE feature into node attributes + unresolved outbound references. Pure and
 * total: never throws; any failure degrades to a warning. Uses only the feature's
 * provided file contents (no I/O). Resolution against siblings happens in
 * buildProjectGraph.
 */
export function parseFeature(input: FeatureInput): FeatureFacts {
  const id = typeof input?.id === "string" ? input.id : "";
  const number = typeof input?.number === "string" ? input.number : null;
  const warnings: Warning[] = [];
  const files: Record<string, string> =
    input && typeof input.files === "object" && input.files ? input.files : {};
  const artifacts: string[] = Array.isArray(input?.artifacts)
    ? input.artifacts.filter((a): a is string => typeof a === "string")
    : [];

  // Spec file resolution: spec.md, else the single <name>.spec.md, else none (+ a warning).
  const resolved = resolveSpecFile(files, artifacts);
  if (resolved.ambiguous.length > 1) {
    warnings.push({
      code: "ambiguous-spec-file",
      message: `Feature "${id}" has no spec.md and several *.spec.md files (${resolved.ambiguous.join(", ")}); none was used.`,
      featureId: id,
    });
  }
  const base = toCompleteness(artifacts);
  // A plain spec.md keeps the artifact-list answer (unchanged); a <name>.spec.md also counts.
  const completeness: ArtifactPresence = {
    ...base,
    spec: resolved.name === "spec.md" ? base.spec : resolved.name !== null,
  };
  let specFile: string | undefined;
  if (resolved.name !== null && typeof input?.dir === "string" && input.dir !== "") {
    specFile = `${input.dir.replace(/\\/g, "/").replace(/\/+$/, "")}/${resolved.name}`;
  }

  let title = id;
  let status: string | null = null;
  let statusInline = false;
  let taskCompletion: TaskCompletion | null = null;
  let references: Reference[] = [];
  // Feature 009: the scannable text buildProjectGraph uses for sibling-aware slug matching.
  let mentionText = "";

  try {
    const spec = resolved.name !== null ? fileByName(files, resolved.name) : "";
    const tasks = fileByName(files, "tasks.md");
    const dataModel = fileByName(files, "data-model.md");
    const allText = Object.values(files).join("\n");
    mentionText = allText;

    title = extractTitle(spec) ?? id;
    const found = findStatus(spec);
    status = found ? found.value : null;
    statusInline = found?.inline === true;
    taskCompletion = extractTaskCompletion(tasks);

    // Slug-mention edges are produced sibling-aware in buildProjectGraph (feature 009),
    // not extracted here — so no numbering-scheme assumption leaks into extraction.
    references = [
      ...extractLinks(allText),
      ...extractBareNumbers(allText),
      ...extractCodeReferences(allText),
      ...(dataModel ? extractEntities(dataModel) : []),
    ];
  } catch {
    warnings.push({
      code: "parse-error",
      message: `Could not fully parse feature "${id}"; using partial data.`,
      featureId: id,
    });
  }

  return {
    id,
    number,
    title,
    status,
    taskCompletion,
    completeness,
    ...(specFile !== undefined ? { specFile } : {}),
    ...(statusInline ? { statusInline: true as const } : {}),
    references,
    warnings,
    mentionText,
  };
}

/** Last path segment of an adapter file key or artifact name. */
function baseName(key: string): string {
  return key.replace(/\\/g, "/").split("/").pop() ?? key;
}

/**
 * Which file is this feature's spec? `spec.md` when present; otherwise the single `<name>.spec.md`
 * (created by companion tools); with several of those, none (`ambiguous` lists them, sorted).
 * Candidates come from the file keys and from artifact names (`x.spec.md` or `x.spec`).
 */
function resolveSpecFile(
  files: Record<string, string>,
  artifacts: readonly string[],
): { name: string | null; ambiguous: string[] } {
  const hasPlain =
    Object.keys(files).some((k) => baseName(k) === "spec.md") ||
    artifacts.some((a) => a.toLowerCase().replace(/\.md$/, "") === "spec");
  if (hasPlain) {
    return { name: "spec.md", ambiguous: [] };
  }
  const candidates = new Set<string>();
  const consider = (raw: string): void => {
    const b = baseName(raw);
    const name = /\.spec$/.test(b) ? `${b}.md` : b;
    if (/^.+\.spec\.md$/.test(name)) {
      candidates.add(name);
    }
  };
  Object.keys(files).forEach(consider);
  artifacts.forEach(consider);
  const list = [...candidates].sort();
  return list.length === 1 ? { name: list[0], ambiguous: [] } : { name: null, ambiguous: list };
}

const ARTIFACT_KEYS: Record<keyof ArtifactPresence, string[]> = {
  spec: ["spec"],
  plan: ["plan"],
  tasks: ["tasks"],
  research: ["research"],
  dataModel: ["data-model", "datamodel", "dataModel"],
  quickstart: ["quickstart"],
  contracts: ["contracts"],
  checklists: ["checklists"],
};

function toCompleteness(artifacts: readonly string[]): ArtifactPresence {
  const set = new Set(artifacts.map((a) => a.toLowerCase().replace(/\.md$/, "")));
  const has = (key: keyof ArtifactPresence): boolean =>
    ARTIFACT_KEYS[key].some((name) => set.has(name.toLowerCase()));
  return {
    spec: has("spec"),
    plan: has("plan"),
    tasks: has("tasks"),
    research: has("research"),
    dataModel: has("dataModel"),
    quickstart: has("quickstart"),
    contracts: has("contracts"),
    checklists: has("checklists"),
  };
}

/** Look up a file by basename (adapter keys may be relative paths). */
function fileByName(files: Record<string, string>, name: string): string {
  if (typeof files[name] === "string") {
    return files[name];
  }
  for (const [key, value] of Object.entries(files)) {
    if (key.replace(/\\/g, "/").split("/").pop() === name && typeof value === "string") {
      return value;
    }
  }
  return "";
}

function extractTitle(spec: string): string | null {
  const m = spec.match(/^#\s+(?:Feature Specification:\s*)?(.+?)\s*$/m);
  return m ? m[1].trim() : null;
}

/** The status value: its own line, else an inline header status (see statusLine.ts). */
export function extractStatus(spec: string): string | null {
  return findStatus(spec)?.value ?? null;
}

function extractTaskCompletion(tasks: string): TaskCompletion | null {
  if (!tasks) {
    return null;
  }
  let done = 0;
  let open = 0;
  let held = 0;
  for (const line of tasks.split(/\r\n|\n|\r/)) {
    if (/^\s*-\s*\[[xX]\]/.test(line)) {
      done++;
    } else if (/^\s*-\s*\[ \]/.test(line)) {
      open++;
      if (line.includes("[HELD]")) {
        held++;
      }
    }
  }
  const total = done + open;
  if (total === 0) {
    return null;
  }
  // `held` is additive and omitted when 0 so existing outputs stay byte-identical.
  return held > 0 ? { done, total, held } : { done, total };
}
