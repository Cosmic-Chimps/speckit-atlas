/**
 * Public surface of the pure domain core (the contracts/core-api.md contract).
 * Consumers (the extension adapters, a future CLI, CI checks) import only from here.
 * This module and everything it re-exports is free of vscode/DOM/Node dependencies.
 */

export type {
  WorkspaceRoot,
  Warning,
  DetectionResult,
  MapViewState,
  MapViewModel,
  // Graph model (feature 002)
  ArtifactPresence,
  FeatureInput,
  ProjectSnapshot,
  ReferenceKind,
  Reference,
  FeatureFacts,
  SpecNode,
  EdgeTier,
  RelationEdge,
  ProjectGraph,
  WorkspaceGraph,
  GraphOptions,
  TaskCompletion,
} from "./model/types.js";

export {
  detectRoot,
  detectRoots,
  SIGNAL_DOT_SPECIFY,
  SIGNAL_SPECS_SPEC,
} from "./detection/detect.js";
export { buildMapViewModel } from "./model/viewModel.js";
export {
  parseFeature,
  extractStatus,
  findStatus,
  buildProjectGraph,
  buildWorkspaceGraph,
  DEFAULT_GRAPH_OPTIONS,
} from "./graph/index.js";

// Query layer (feature 004)
export type {
  QueryKind,
  QueryScope,
  SpecRelationships,
  StatusRow,
  StatusSummary,
  Orphans,
  CheckResult,
  CheckDetail,
  CheckRuleName,
  StatusWord,
  ParsedStatus,
  StatusFixPlan,
  MatchKind,
  RelatedSpec,
  SpecsForFile,
  QueryResult,
} from "./query/index.js";
export {
  getGraph,
  graphEnvelope,
  specRelationships,
  specsForFile,
  statusSummary,
  orphans,
  runCheck,
  resolveCheckRules,
  KNOWN_CHECK_RULES,
  CHECK_ALL_RULES,
  unknownRuleMessage,
  STATUS_WORDS,
  parseStatusLine,
  deriveStatus,
  isPastDraft,
  planStatusFix,
  unifiedDiff,
  warningsFor,
  statusGroup,
  toEnvelope,
  formatText,
} from "./query/index.js";
export { normalizeWorkspacePath } from "./path.js";
