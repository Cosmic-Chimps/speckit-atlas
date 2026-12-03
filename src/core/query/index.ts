/** Public surface of the pure query layer (feature 004). */
export type {
  QueryKind,
  QueryScope,
  SpecRelationships,
  StatusRow,
  StatusSummary,
  Orphans,
  CheckResult,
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
  runCheck,
  KNOWN_CHECK_RULES,
  unknownRuleMessage,
} from "./queries.js";
export { warningsFor, statusGroup } from "./relevance.js";
export { toEnvelope, sortWorkspaceGraph, sortProjectGraph } from "./envelope.js";
export { formatText } from "./format.js";
