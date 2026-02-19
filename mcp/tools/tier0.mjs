import { z } from "zod";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptsDir = path.resolve(__dirname, "..", "..", "scripts");

// Dynamic import so paths resolve correctly regardless of cwd.
const { lintFlowObject, lintFile } = await import(
  path.join(scriptsDir, "retell-lint.mjs")
);

function formatResult(lint) {
  return JSON.stringify(lint, null, 2);
}

/**
 * Register Tier-0 tools (no credentials required).
 */
export function registerTier0(server, { apiKey }) {
  // --- retell_lint_flow ---
  server.registerTool("retell_lint_flow", {
    description:
      "Validate a Retell conversation flow JSON object in memory. " +
      "Use this BEFORE writing a flow to disk to catch structural errors early " +
      "(missing start_node_id, broken references, cycles, unreachable nodes, invalid node types, missing required properties). " +
      "Returns { ok, errors, warnings, stats }.",
    inputSchema: {
      flow: z.object({}).passthrough().describe("The flow JSON object to validate"),
      strict_cycles: z
        .boolean()
        .optional()
        .describe("Treat cycles as errors (default: true)"),
      strict_types: z
        .boolean()
        .optional()
        .describe("Validate node types and required properties (default: true)")
    }
  }, async ({ flow, strict_cycles, strict_types }) => {
    const strictCycles = strict_cycles ?? true;
    const strictNodeTypes = strict_types ?? true;
    const result = lintFlowObject(flow, { strictCycles, strictNodeTypes });
    return { content: [{ type: "text", text: formatResult(result) }] };
  });

  // --- retell_lint_file ---
  server.registerTool("retell_lint_file", {
    description:
      "Validate a Retell conversation flow JSON file on disk. " +
      "Reads the file, parses JSON, and runs structural validation. " +
      "Returns { ok, errors, warnings, stats }.",
    inputSchema: {
      path: z.string().describe("Absolute path to the flow JSON file")
    }
  }, async ({ path: filePath }) => {
    const result = await lintFile(filePath);
    return { content: [{ type: "text", text: formatResult(result) }] };
  });

  // --- retell_check_status ---
  server.registerTool("retell_check_status", {
    description:
      "Check which retell-flowkit tool tiers are active. " +
      "Tier 0 (lint) is always available. " +
      "Tier 1 (list/get flows, agents, and voices) and Tier 2 (create/update/delete/deploy) " +
      "require RETELL_API_KEY. Returns active tiers and setup instructions.",
    inputSchema: {}
  }, async () => {
    const hasKey = !!apiKey;
    const tiers = {
      tier0: { active: true, tools: ["retell_lint_flow", "retell_lint_file", "retell_check_status"] },
      tier1: {
        active: hasKey,
        tools: ["retell_list_flows", "retell_get_flow", "retell_list_agents", "retell_get_agent", "retell_list_voices"],
        ...(hasKey ? {} : { reason: "RETELL_API_KEY not set" })
      },
      tier2: {
        active: hasKey,
        tools: ["retell_create_flow", "retell_update_flow", "retell_delete_flow", "retell_deploy_flow", "retell_create_agent", "retell_delete_agent", "retell_update_agent", "retell_publish_agent"],
        ...(hasKey ? {} : { reason: "RETELL_API_KEY not set" })
      }
    };
    const setup = hasKey
      ? "All tiers active."
      : "To enable API tools, add RETELL_API_KEY to ~/.claude/retell-flowkit.env and restart Claude Code.";

    const result = { tiers, setup };
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  });
}
