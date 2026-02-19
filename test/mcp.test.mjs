import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.join(__dirname, "..");
const fixturesDir = path.join(__dirname, "fixtures");

/**
 * Spawn the MCP server, perform a JSON-RPC handshake,
 * then run a sequence of method calls.
 * Returns an array of responses keyed by their request id.
 */
function withMcpServer(calls, { timeout = 2000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("node", [path.join(projectRoot, "mcp", "server.mjs")], {
      cwd: projectRoot,
      stdio: ["pipe", "pipe", "pipe"]
    });

    const responses = new Map();
    let buffer = "";

    child.stdout.on("data", (d) => {
      buffer += d.toString();
      // Parse newline-delimited JSON-RPC messages.
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id != null) responses.set(msg.id, msg);
        } catch {}
      }
    });

    function send(obj) { child.stdin.write(JSON.stringify(obj) + "\n"); }

    // Initialize handshake.
    send({
      jsonrpc: "2.0", id: "__init__", method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "test", version: "0.1" }
      }
    });

    setTimeout(() => {
      send({ jsonrpc: "2.0", method: "notifications/initialized" });
    }, 100);

    // Send each call with a short stagger.
    calls.forEach((call, i) => {
      setTimeout(() => send(call), 200 + i * 150);
    });

    const timer = setTimeout(() => {
      child.kill();
      resolve(responses);
    }, timeout);

    child.on("close", () => {
      clearTimeout(timer);
      resolve(responses);
    });
  });
}

// --- MCP Server tests ---

describe("MCP Server", () => {
  it("initializes with correct server info", async () => {
    const responses = await withMcpServer([]);
    const init = responses.get("__init__");
    assert.ok(init?.result);
    assert.equal(init.result.serverInfo.name, "retell-flowkit");
    assert.equal(init.result.serverInfo.version, "0.1.0");
  });

  it("lists all 16 tools", async () => {
    const responses = await withMcpServer([
      { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }
    ]);
    const toolsList = responses.get(1);
    assert.ok(toolsList?.result);
    const names = toolsList.result.tools.map(t => t.name).sort();
    assert.deepEqual(names, [
      "retell_check_status",
      "retell_create_agent",
      "retell_create_flow",
      "retell_delete_agent",
      "retell_delete_flow",
      "retell_deploy_flow",
      "retell_get_agent",
      "retell_get_flow",
      "retell_lint_file",
      "retell_lint_flow",
      "retell_list_agents",
      "retell_list_flows",
      "retell_list_voices",
      "retell_publish_agent",
      "retell_update_agent",
      "retell_update_flow"
    ]);
  });

  it("each tool has a description and inputSchema", async () => {
    const responses = await withMcpServer([
      { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }
    ]);
    const tools = responses.get(1).result.tools;
    for (const tool of tools) {
      assert.ok(tool.description, `${tool.name} should have description`);
      assert.ok(tool.inputSchema, `${tool.name} should have inputSchema`);
      assert.equal(tool.inputSchema.type, "object", `${tool.name} inputSchema should be object`);
    }
  });

  it("retell_lint_flow validates a good flow", async () => {
    const responses = await withMcpServer([
      {
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: {
          name: "retell_lint_flow",
          arguments: {
            flow: {
              start_node_id: "a",
              nodes: [
                { id: "a", type: "conversation", instruction: { type: "prompt", text: "Hello" }, next_node_id: "b" },
                { id: "b", type: "end" }
              ]
            }
          }
        }
      }
    ]);
    const res = responses.get(1);
    assert.ok(res?.result);
    const lint = JSON.parse(res.result.content[0].text);
    assert.equal(lint.ok, true);
    assert.equal(lint.stats.nodeCount, 2);
  });

  it("retell_lint_flow catches errors in a bad flow", async () => {
    const responses = await withMcpServer([
      {
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: {
          name: "retell_lint_flow",
          arguments: {
            flow: {
              start_node_id: "missing",
              nodes: [{ id: "a", next_node_id: "gone" }]
            }
          }
        }
      }
    ]);
    const res = responses.get(1);
    const lint = JSON.parse(res.result.content[0].text);
    assert.equal(lint.ok, false);
    assert.ok(lint.errors.length >= 2); // missing start ref + broken dest
  });

  it("retell_lint_file validates a fixture on disk", async () => {
    const responses = await withMcpServer([
      {
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: {
          name: "retell_lint_file",
          arguments: { path: path.join(fixturesDir, "valid-simple.json") }
        }
      }
    ]);
    const res = responses.get(1);
    const lint = JSON.parse(res.result.content[0].text);
    assert.equal(lint.ok, true);
  });

  it("retell_check_status reports tier availability", async () => {
    const responses = await withMcpServer([
      {
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: { name: "retell_check_status", arguments: {} }
      }
    ]);
    const res = responses.get(1);
    const status = JSON.parse(res.result.content[0].text);
    assert.equal(status.tiers.tier0.active, true);
    assert.ok(Array.isArray(status.tiers.tier0.tools));
    // tier1/tier2 depend on whether RETELL_API_KEY is set.
    assert.equal(typeof status.tiers.tier1.active, "boolean");
    assert.equal(typeof status.tiers.tier2.active, "boolean");
  });

  it("retell_create_agent rejects flow_object + flow_id together", async () => {
    const responses = await withMcpServer([
      {
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: {
          name: "retell_create_agent",
          arguments: {
            agent_name: "Test",
            voice_id: "v1",
            flow_object: { start_node_id: "a", nodes: [{ id: "a", type: "end" }] },
            flow_id: "existing123"
          }
        }
      }
    ]);
    const res = responses.get(1);
    const body = JSON.parse(res.result.content[0].text);
    assert.equal(body.ok, false);
    assert.ok(body.error.includes("flow_object OR flow_id"));
  });

  it("retell_delete_agent refuses without confirm=true", async () => {
    const responses = await withMcpServer([
      {
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: {
          name: "retell_delete_agent",
          arguments: { agent_id: "test123", confirm: false }
        }
      }
    ]);
    const res = responses.get(1);
    const body = JSON.parse(res.result.content[0].text);
    assert.equal(body.ok, false);
    assert.ok(body.error.includes("confirm"));
  });

  it("retell_update_agent rejects empty patch", async () => {
    const responses = await withMcpServer([
      {
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: {
          name: "retell_update_agent",
          arguments: { agent_id: "test123" }
        }
      }
    ]);
    const res = responses.get(1);
    const body = JSON.parse(res.result.content[0].text);
    assert.equal(body.ok, false);
    assert.ok(body.error.includes("Nothing to update"));
  });

  it("retell_delete_flow refuses without confirm=true", async () => {
    const responses = await withMcpServer([
      {
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: {
          name: "retell_delete_flow",
          arguments: { flow_id: "test123", confirm: false }
        }
      }
    ]);
    const res = responses.get(1);
    const body = JSON.parse(res.result.content[0].text);
    assert.equal(body.ok, false);
    assert.ok(body.error.includes("confirm"));
  });
});
