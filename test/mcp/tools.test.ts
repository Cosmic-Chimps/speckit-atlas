import { test } from "node:test";
import assert from "node:assert/strict";
import * as path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type {
  CheckResult,
  QueryResult,
  SpecRelationships,
  SpecsForFile,
  WorkspaceGraph,
} from "../../src/core/index.js";

const repo = path.resolve(__dirname, "../../..");
const MCP = path.join(repo, "dist", "mcp.js");
const demo = path.join(repo, "fixtures", "graph", "render-demo");
const malformed = path.join(repo, "fixtures", "graph", "malformed");
const agentNoise = path.join(repo, "fixtures", "graph", "agent-noise");

async function withClient<T>(root: string, fn: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client({ name: "test", version: "1.0.0" }, { capabilities: {} });
  const transport = new StdioClientTransport({ command: "node", args: [MCP, "--root", root] });
  await client.connect(transport);
  try {
    return await fn(client);
  } finally {
    await client.close();
  }
}

function envelope(res: unknown): QueryResult {
  const content = (res as { content: { type: string; text: string }[] }).content;
  return JSON.parse(content[0].text) as QueryResult;
}

test("MCP-1: lists exactly the six tools", async () => {
  await withClient(demo, async (c) => {
    const { tools } = await c.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), [
      "atlas_check",
      "atlas_graph",
      "atlas_orphans",
      "atlas_spec_relationships",
      "atlas_specs_for_file",
      "atlas_status_summary",
    ]);
    // The reverse-lookup tool requires a path.
    const sff = tools.find((t) => t.name === "atlas_specs_for_file");
    assert.deepEqual(sff?.inputSchema.required, ["path"]);
  });
});

test("MCP-2: atlas_graph returns the model envelope", async () => {
  await withClient(demo, async (c) => {
    const env = envelope(await c.callTool({ name: "atlas_graph", arguments: {} }));
    assert.equal(env.schemaVersion, 1);
    assert.equal(env.kind, "graph");
    assert.equal((env.data as WorkspaceGraph).projects[0].nodes.length, 3);
  });
});

test("MCP-3: atlas_spec_relationships — found + unknown id", async () => {
  await withClient(demo, async (c) => {
    const ok = envelope(
      await c.callTool({ name: "atlas_spec_relationships", arguments: { specId: "001-alpha" } }),
    );
    assert.equal((ok.data as SpecRelationships).found, true);
    const miss = envelope(
      await c.callTool({ name: "atlas_spec_relationships", arguments: { specId: "999-nope" } }),
    );
    assert.equal((miss.data as SpecRelationships).found, false);
  });
});

test("MCP-5 / feature 013: atlas_specs_for_file returns the reverse-lookup envelope (parity)", async () => {
  await withClient(demo, async (c) => {
    const env = envelope(
      await c.callTool({
        name: "atlas_specs_for_file",
        arguments: { path: "src/core/graph/heuristics.ts" },
      }),
    );
    assert.equal(env.kind, "file");
    const d = env.data as SpecsForFile;
    assert.equal(d.path, "src/core/graph/heuristics.ts");
    assert.ok(d.matches.some((m) => m.specId === "001-alpha" && m.matchKind === "exact"));
  });
});

test("MCP-4: atlas_check returns { ok, violations } without exiting the server", async () => {
  await withClient(malformed, async (c) => {
    const env = envelope(
      await c.callTool({ name: "atlas_check", arguments: { rule: "no-orphans" } }),
    );
    const cr = env.data as CheckResult;
    assert.equal(cr.ok, false);
    assert.ok(cr.violations.length >= 1);
    // server still responsive after a check
    const again = envelope(await c.callTool({ name: "atlas_orphans", arguments: {} }));
    assert.equal(again.kind, "orphans");
  });
});

test("MCP-7: atlas_check with an unknown rule is an isError result; server stays up", async () => {
  await withClient(demo, async (c) => {
    const res = (await c.callTool({ name: "atlas_check", arguments: { rule: "nope" } })) as {
      isError?: boolean;
      content: { type: string; text: string }[];
    };
    assert.equal(res.isError, true);
    assert.equal(res.content[0].text, 'Unknown rule "nope". Known rules: no-orphans');
    // The schema documents the known rules for the client.
    const check = (await c.listTools()).tools.find((t) => t.name === "atlas_check");
    const rule = (check?.inputSchema.properties as Record<string, { description?: string }>).rule;
    assert.match(rule.description ?? "", /no-orphans/);
    // The known rule and the server are unaffected.
    const ok = envelope(
      await c.callTool({ name: "atlas_check", arguments: { rule: "no-orphans" } }),
    );
    assert.equal((ok.data as CheckResult).ok, true);
  });
});

test("MCP-8: options.specToCode:false drops codeReferences and specs_for_file matches", async () => {
  await withClient(agentNoise, async (c) => {
    const refs = (env: QueryResult): number =>
      (env.data as WorkspaceGraph).projects
        .flatMap((p) => p.nodes)
        .filter((n) => n.codeReferences !== undefined).length;
    const matches = async (options?: object): Promise<number> =>
      (
        envelope(
          await c.callTool({
            name: "atlas_specs_for_file",
            arguments: { path: "src/a.ts", ...(options ? { options } : {}) },
          }),
        ).data as SpecsForFile
      ).matches.length;

    assert.ok(refs(envelope(await c.callTool({ name: "atlas_graph", arguments: {} }))) > 0);
    assert.equal(await matches(), 1);

    const off = { specToCode: false };
    const g = envelope(await c.callTool({ name: "atlas_graph", arguments: { options: off } }));
    assert.equal(refs(g), 0);
    assert.equal(await matches(off), 0);

    const tools = (await c.listTools()).tools;
    const opt = tools[0].inputSchema.properties as Record<
      string,
      { properties: Record<string, { description?: string }> }
    >;
    assert.match(opt.options.properties.specToCode.description ?? "", /Default true/);
    assert.match(opt.options.properties.slugMentions.description ?? "", /Default true/);
    assert.match(opt.options.properties.sharedEntities.description ?? "", /Default true/);
  });
});

test("MCP-6: bare-number edges are opt-in; spec warnings are relevance-filtered", async () => {
  await withClient(agentNoise, async (c) => {
    const bare = (env: QueryResult): number =>
      (env.data as WorkspaceGraph).projects
        .flatMap((p) => p.edges)
        .filter((e) => e.heuristic === "bare-number").length;
    assert.equal(bare(envelope(await c.callTool({ name: "atlas_graph", arguments: {} }))), 0);
    assert.equal(
      bare(
        envelope(
          await c.callTool({ name: "atlas_graph", arguments: { options: { bareNumbers: true } } }),
        ),
      ),
      1,
    );
    const tools = (await c.listTools()).tools;
    const opt = tools[0].inputSchema.properties as Record<
      string,
      { properties: Record<string, { description?: string }> }
    >;
    assert.match(opt.options.properties.bareNumbers.description ?? "", /Opt-in risky tier/);

    const warnCodes = (env: QueryResult): string[] => env.warnings.map((w) => w.code);
    const other = envelope(
      await c.callTool({ name: "atlas_spec_relationships", arguments: { specId: "001-a" } }),
    );
    assert.ok(!warnCodes(other).includes("ambiguous-number"));
    const dup = envelope(
      await c.callTool({ name: "atlas_spec_relationships", arguments: { specId: "003-x" } }),
    );
    assert.ok(warnCodes(dup).includes("ambiguous-number"));
    const graph = envelope(await c.callTool({ name: "atlas_graph", arguments: {} }));
    assert.ok(warnCodes(graph).includes("ambiguous-number"));
  });
});
