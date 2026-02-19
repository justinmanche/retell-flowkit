#!/usr/bin/env node

// Redirect console.log to stderr so stdout is reserved for MCP JSON-RPC.
const origLog = console.log;
console.log = (...args) => console.error(...args);

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadCredentials } from "./auth.mjs";
import { registerTier0 } from "./tools/tier0.mjs";
import { registerTier1 } from "./tools/tier1.mjs";
import { registerTier2 } from "./tools/tier2.mjs";

const creds = loadCredentials();

const server = new McpServer({
  name: "retell-flowkit",
  version: "0.1.0"
});

// Tier 0: always available (local lint, status check).
registerTier0(server, creds);

// Tier 1 + 2: only registered when RETELL_API_KEY is present.
if (creds.apiKey) {
  registerTier1(server, creds);
  registerTier2(server, creds);
  console.error("retell-flowkit MCP: all tiers active (API key found)");
} else {
  console.error(
    "retell-flowkit MCP: Tier-0 only (no RETELL_API_KEY). " +
    "Add it to ~/.claude/retell-flowkit.env and restart to enable API tools."
  );
}

const transport = new StdioServerTransport();
await server.connect(transport);

console.error("retell-flowkit MCP: server started");
