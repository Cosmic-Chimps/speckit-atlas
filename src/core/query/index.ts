/** Public surface of the pure query layer (feature 004). */
export type {
  QueryKind,
  QueryScope,
  SpecRelationships,
  StatusRow,
  StatusSummary,
  Orphans,
  CheckResult,
  CheckDetail,
  MatchKind,
  RelatedSpec,
  SpecsForFile,
  QueryResult,
} from "./types.js";
export {
  getGraph,
  graphEnvelope,
  specRelationships,
  specsForFile,
  statusSummary,
  orphans,
} from "./queries.js";
export {
  runCheck,
  resolveCheckRules,
  KNOWN_CHECK_RULES,
  CHECK_ALL_RULES,
  unknownRuleMessage,
  type CheckRuleName,
} from "./checks.js";
export {
  STATUS_WORDS,
  parseStatusLine,
  deriveStatus,
  isPastDraft,
  type StatusWord,
  type ParsedStatus,
} from "./status.js";
export { planStatusFix, type StatusFixPlan } from "./statusFix.js";
export { unifiedDiff } from "./diff.js";
export { warningsFor, statusGroup } from "./relevance.js";
export { toEnvelope, sortWorkspaceGraph, sortProjectGraph } from "./envelope.js";
export { formatText } from "./format.js";
