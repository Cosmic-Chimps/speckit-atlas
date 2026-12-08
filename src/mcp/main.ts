import { parseArgs } from "node:util";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { KNOWN_CHECK_RULES, resolveCheckRules, unknownRuleMessage } from "../core/index.js";
import type { GraphOptions, QueryKind } from "../core/index.js";
import { confineRoot, serverRootOf } from "../platform/confineRoot.js";
import { runQuery } from "../platform/runQuery.js";

/**
 * `speckit-atlas-mcp` — local MCP server (stdio transport ONLY: no network, offline) over
 * the same shared core + read-only node:fs scan as the CLI. Read-only, no telemetry.
 */

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: { root: { type: "string" } },
  allowPositionals: true,
});
// The server only reads this folder (a real path); a per-call `root` may only narrow to inside it.
const SERVER_ROOT = serverRootOf(values.root ?? process.cwd());

const KNOWN_RULES = KNOWN_CHECK_RULES.join(", ");

const OPTIONS_SCHEMA = {
  type: "object",
  description: "Heuristic toggles (defaults per the model).",
  properties: {
    slugMentions: { type: "boolean", description: "Slug-mention edges. Default true." },
    sharedEntities: { type: "boolean", description: "Shared-entity edges. Default true." },
    bareNumbers: {
      type: "boolean",
      description: "Opt-in risky tier (bare feature numbers); default false.",
    },
    specToCode: {
      type: "boolean",
      description:
        "Spec->code layer (source-file references; feeds atlas_specs_for_file). Default true.",
    },
  },
} as const;
const COMMON = {
  root: {
    type: "string",
    description:
      "A folder inside the server's root, relative to it or absolute (default: the server's root). A root outside the server's root is refused.",
  },
  projectId: { type: "string", description: "Scope to one project." },
  options: OPTIONS_SCHEMA,
};

interface ToolDef {
  readonly name: string;
  readonly kind: QueryKind;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

const TOOLS: readonly ToolDef[] = [
  {
    name: "atlas_graph",
    kind: "graph",
    description: "The spec-relationship graph for a project (or all).",
    inputSchema: { type: "object", properties: { ...COMMON } },
  },
  {
    name: "atlas_spec_relationships",
    kind: "spec",
    description: "A spec's dependsOn / dependedOnBy with tier/weight/evidence.",
    inputSchema: {
      type: "object",
      required: ["specId"],
      properties: { specId: { type: "string" }, ...COMMON },
    },
  },
  {
    name: "atlas_specs_for_file",
    kind: "file",
    description:
      "Which spec(s) reference/relate to a source file (reverse traceability). Derived from spec artifacts (feature 011), no git.",
    inputSchema: {
      type: "object",
      required: ["path"],
      properties: {
        path: { type: "string", description: "File path relative to the workspace root." },
        ...COMMON,
      },
    },
  },
  {
    name: "atlas_status_summary",
    kind: "status",
    description: "Implementation-status / completeness summary.",
    inputSchema: { type: "object", properties: { ...COMMON } },
  },
  {
    name: "atlas_orphans",
    kind: "orphans",
    description: "Specs with no relationships.",
    inputSchema: { type: "object", properties: { ...COMMON } },
  },
  {
    name: "atlas_check",
    kind: "check",
    description: `Evaluate one rule, a comma-separated list, or "all" (every rule except no-orphans); default no-orphans. Returns { ok, violations, details } (plus per-rule results for several rules). Status rules compare each spec's **Status** with what its tasks.md implies; violations read "<spec-id>: <what is wrong>; expected <Status>". An unknown rule is an error (known rules: ${KNOWN_RULES}, all). Read-only: there is no fix tool; the CLI's fix-status prints a diff.`,
    inputSchema: {
      type: "object",
      properties: {
        rule: {
          type: "string",
          description: `Rule(s) to check: one, a comma-separated list, or "all" (every rule except no-orphans). Known rules: ${KNOWN_RULES}, all. Default no-orphans.`,
        },
        ...COMMON,
      },
    },
  },
];

/** Injected by esbuild (`define`) from package.json; absent when run unbundled (e.g. tsc out/). */
declare const __ATLAS_VERSION__: string | undefined;
const VERSION = typeof __ATLAS_VERSION__ === "string" ? __ATLAS_VERSION__ : "0.0.0-dev";

const server = new Server(
  { name: "speckit-atlas", version: VERSION },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
  })),
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const tool = TOOLS.find((t) => t.name === req.params.name);
  if (!tool) {
    return { isError: true, content: [{ type: "text", text: `Unknown tool: ${req.params.name}` }] };
  }
  const args = (req.params.arguments ?? {}) as {
    root?: unknown; // untrusted: only a string is a root (see confineRoot)
    projectId?: string | null;
    specId?: string;
    path?: string;
    rule?: string;
    options?: Partial<GraphOptions>;
  };
  if (tool.kind === "check" && args.rule !== undefined) {
    const { unknown } = resolveCheckRules(String(args.rule));
    if (unknown.length > 0) {
      return {
        isError: true,
        content: [{ type: "text", text: unknownRuleMessage(unknown[0]) }],
      };
    }
  }
  const confined = confineRoot(SERVER_ROOT, args.root);
  if (!confined.ok) {
    return { isError: true, content: [{ type: "text", text: confined.message }] };
  }
  const result = runQuery({
    root: confined.root,
    kind: tool.kind,
    specId: args.specId,
    path: args.path,
    rule: args.rule,
    projectId: args.projectId ?? null,
    options: args.options,
  });
  return { content: [{ type: "text", text: JSON.stringify(result) }] };
});

async function main(): Promise<void> {
  await server.connect(new StdioServerTransport());
}
void main();
