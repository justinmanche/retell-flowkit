import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesDir = path.join(__dirname, "fixtures");

const { lintFlowObject, lintFile } = await import(
  path.join(__dirname, "..", "scripts", "retell-lint.mjs")
);

async function loadFixture(name) {
  const raw = await readFile(path.join(fixturesDir, name), "utf8");
  return JSON.parse(raw);
}

// --- lintFlowObject unit tests ---

describe("lintFlowObject", () => {
  it("passes a valid simple flow", async () => {
    const flow = await loadFixture("valid-simple.json");
    const result = lintFlowObject(flow);
    assert.equal(result.ok, true);
    assert.equal(result.errors.length, 0);
    assert.equal(result.stats.nodeCount, 4);
    assert.equal(result.stats.edgeCount, 3);
    assert.equal(result.stats.cycleCount, 0);
  });

  it("passes a valid minimal flow (single end node)", async () => {
    const flow = await loadFixture("valid-minimal.json");
    const result = lintFlowObject(flow);
    assert.equal(result.ok, true);
    assert.equal(result.errors.length, 0);
    assert.equal(result.stats.nodeCount, 1);
  });

  it("errors on non-object root", async () => {
    const result = lintFlowObject([1, 2, 3]);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("Root must be a JSON object")));
  });

  it("errors on null root", () => {
    const result = lintFlowObject(null);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("Root must be a JSON object")));
  });

  it("errors on missing start_node_id", async () => {
    const flow = await loadFixture("missing-start-node-id.json");
    const result = lintFlowObject(flow);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("start_node_id")));
  });

  it("errors on missing nodes array", async () => {
    const flow = await loadFixture("missing-nodes.json");
    const result = lintFlowObject(flow);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("nodes")));
  });

  it("errors on broken destination reference", async () => {
    const flow = await loadFixture("broken-destination.json");
    const result = lintFlowObject(flow, { strictNodeTypes: false });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("does_not_exist")));
  });

  it("errors on duplicate node ID", async () => {
    const flow = await loadFixture("duplicate-id.json");
    const result = lintFlowObject(flow);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("Duplicate")));
  });

  it("errors on 3-node cycle (strict mode)", async () => {
    const flow = await loadFixture("cycle-3-node.json");
    const result = lintFlowObject(flow, { strictCycles: true, strictNodeTypes: false });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("Cycle detected")));
    assert.ok(result.errors.some(e => e.message.includes("remove the transition")));
  });

  it("warns on 3-node cycle (non-strict mode)", async () => {
    const flow = await loadFixture("cycle-3-node.json");
    const result = lintFlowObject(flow, { strictCycles: false, strictNodeTypes: false });
    assert.equal(result.ok, true);
    assert.ok(result.warnings.some(w => w.message.includes("Cycle detected")));
  });

  it("warns on self-loop", async () => {
    const flow = await loadFixture("self-loop.json");
    const result = lintFlowObject(flow, { strictCycles: false, strictNodeTypes: false });
    assert.ok(result.warnings.some(w => w.message.includes("Self-loop")));
  });

  it("warns on unreachable node", async () => {
    const flow = await loadFixture("unreachable-node.json");
    const result = lintFlowObject(flow);
    assert.ok(result.warnings.some(w => w.message.includes("Unreachable")));
    assert.ok(result.warnings.some(w => w.message.includes("orphan")));
  });

  it("errors when start_node_id not in nodes", async () => {
    const flow = await loadFixture("start-node-not-in-nodes.json");
    const result = lintFlowObject(flow);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes('"missing"')));
  });

  it("finds deeply nested destination_node_id refs", () => {
    const flow = {
      start_node_id: "a",
      nodes: [
        {
          id: "a",
          nested: { deep: { conditions: [{ destination_node_id: "b" }] } }
        },
        { id: "b", type: "end" }
      ]
    };
    const result = lintFlowObject(flow, { strictNodeTypes: false });
    assert.equal(result.ok, true);
    assert.equal(result.stats.edgeCount, 1);
  });

  it("warns on non-terminal node with no outgoing transitions", () => {
    const flow = {
      start_node_id: "a",
      nodes: [
        { id: "a", type: "question" }
      ]
    };
    const result = lintFlowObject(flow, { strictNodeTypes: false });
    assert.ok(result.warnings.some(w => w.message.includes("no outgoing")));
  });
});

// --- node type validation tests ---

describe("node type validation", () => {
  it("errors on unrecognized node type", () => {
    const flow = {
      start_node_id: "a",
      nodes: [{ id: "a", type: "start" }]
    };
    const result = lintFlowObject(flow);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("unrecognized type")));
  });

  it("errors on missing type field", () => {
    const flow = {
      start_node_id: "a",
      nodes: [{ id: "a" }]
    };
    const result = lintFlowObject(flow);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes('missing a "type" field')));
  });

  it("errors on missing required property", () => {
    const flow = {
      start_node_id: "a",
      nodes: [{ id: "a", type: "function" }]
    };
    const result = lintFlowObject(flow);
    assert.ok(result.errors.some(e => e.message.includes('missing required property "tool_id"')));
  });

  it("passes with valid types and required props", () => {
    const flow = {
      start_node_id: "a",
      nodes: [
        {
          id: "a",
          type: "conversation",
          instruction: { type: "prompt", text: "Hello." },
          next_node_id: "b"
        },
        { id: "b", type: "end" }
      ]
    };
    const result = lintFlowObject(flow);
    assert.equal(result.ok, true);
  });

  it("downgrades to warnings with strictNodeTypes:false", () => {
    const flow = {
      start_node_id: "a",
      nodes: [{ id: "a", type: "bogus_type" }]
    };
    const result = lintFlowObject(flow, { strictNodeTypes: false });
    assert.equal(result.ok, true);
    assert.ok(result.warnings.some(w => w.message.includes("unrecognized type")));
  });

  it("accepts all 13 valid types", () => {
    const validTypes = [
      "conversation", "end", "function", "transfer_call", "press_digit",
      "branch", "sms", "extract_dynamic_variables", "agent_swap", "mcp",
      "component", "bridge_transfer", "cancel_transfer"
    ];
    for (const type of validTypes) {
      const flow = {
        start_node_id: "a",
        nodes: [{ id: "a", type }]
      };
      const result = lintFlowObject(flow, { strictNodeTypes: false });
      assert.ok(
        !result.errors.some(e => e.message.includes("unrecognized type")) &&
        !result.warnings.some(w => w.message.includes("unrecognized type")),
        `Type "${type}" should be recognized`
      );
    }
  });
});

// --- lintFile tests ---

describe("lintFile", () => {
  it("lints a valid fixture file", async () => {
    const result = await lintFile(path.join(fixturesDir, "valid-simple.json"));
    assert.equal(result.ok, true);
  });

  it("returns error for non-existent file", async () => {
    const result = await lintFile("/tmp/does-not-exist-retell.json");
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("Could not read")));
  });

  it("returns error for invalid JSON", async () => {
    const result = await lintFile(path.join(fixturesDir, "not-an-object.json"));
    assert.equal(result.ok, false);
    assert.ok(result.errors.some(e => e.message.includes("Root must be a JSON object")));
  });
});
