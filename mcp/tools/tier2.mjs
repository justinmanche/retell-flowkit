import { z } from "zod";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { retellFetch } from "../http-client.mjs";
import { guardAuth } from "../auth.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptsDir = path.resolve(__dirname, "..", "..", "scripts");

const { lintFlowObject } = await import(
  path.join(scriptsDir, "retell-lint.mjs")
);

/**
 * Register Tier-2 tools (write API, requires RETELL_API_KEY).
 */
export function registerTier2(server, { apiKey, baseUrl }) {
  // --- retell_create_flow ---
  server.registerTool("retell_create_flow", {
    description:
      "Create a new Retell conversation flow via the API. " +
      "Lints the flow locally before sending to catch structural errors. " +
      "Returns the created flow's conversation_flow_id.",
    inputSchema: {
      flow: z.object({}).passthrough().describe("The flow JSON object to create"),
      skip_lint: z
        .boolean()
        .optional()
        .describe("Skip local lint before creating (default: false)")
    },
    annotations: { destructiveHint: false, readOnlyHint: false }
  }, async ({ flow, skip_lint }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    if (!skip_lint) {
      const lint = lintFlowObject(flow, { strictCycles: true });
      if (!lint.ok) {
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: false, lint_errors: lint.errors, lint_warnings: lint.warnings }, null, 2) }],
          isError: true
        };
      }
    }

    const res = await retellFetch("/create-conversation-flow", {
      method: "POST", body: flow, apiKey, baseUrl
    });

    if (!res.ok) {
      return { content: [{ type: "text", text: JSON.stringify({ ok: false, error: res.error }) }], isError: true };
    }

    const id = res.body?.conversation_flow_id || res.body?.conversationFlowId || res.body?.id;
    return {
      content: [{ type: "text", text: JSON.stringify({ ok: true, conversation_flow_id: id, flow: res.body }, null, 2) }]
    };
  });

  // --- retell_update_flow ---
  server.registerTool("retell_update_flow", {
    description:
      "Update an existing Retell conversation flow (PATCH semantics — only changed fields are sent). " +
      "Lints the update locally before sending. " +
      "Returns the updated flow.",
    inputSchema: {
      flow_id: z.string().describe("The conversation_flow_id to update"),
      flow: z.object({}).passthrough().describe("Partial flow object with fields to update"),
      version: z
        .number()
        .int()
        .optional()
        .describe("Version number to update (omit for latest draft)"),
      skip_lint: z
        .boolean()
        .optional()
        .describe("Skip local lint before updating (default: false)")
    },
    annotations: { destructiveHint: false, readOnlyHint: false }
  }, async ({ flow_id, flow, version, skip_lint }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    // Lint only if the update contains nodes + start_node_id (i.e., a full flow shape).
    if (!skip_lint && flow.nodes && flow.start_node_id) {
      const lint = lintFlowObject(flow, { strictCycles: true });
      if (!lint.ok) {
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: false, lint_errors: lint.errors, lint_warnings: lint.warnings }, null, 2) }],
          isError: true
        };
      }
    }

    const qs = version != null ? `?version=${version}` : "";
    const res = await retellFetch(`/update-conversation-flow/${flow_id}${qs}`, {
      method: "PATCH", body: flow, apiKey, baseUrl
    });

    if (!res.ok) {
      return { content: [{ type: "text", text: JSON.stringify({ ok: false, error: res.error }) }], isError: true };
    }

    return {
      content: [{ type: "text", text: JSON.stringify({ ok: true, flow: res.body }, null, 2) }]
    };
  });

  // --- retell_delete_flow ---
  server.registerTool("retell_delete_flow", {
    description:
      "Delete a Retell conversation flow. THIS IS IRREVERSIBLE. " +
      "You must set confirm=true to proceed. " +
      "Warning: deleting a flow that is assigned to an agent will break that agent.",
    inputSchema: {
      flow_id: z.string().describe("The conversation_flow_id to delete"),
      confirm: z.boolean().describe("Must be true to confirm deletion")
    },
    annotations: { destructiveHint: true, readOnlyHint: false }
  }, async ({ flow_id, confirm }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    if (!confirm) {
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: false, error: "Set confirm=true to delete this flow. This action is irreversible." }) }],
        isError: true
      };
    }

    const res = await retellFetch(`/delete-conversation-flow/${flow_id}`, {
      method: "DELETE", apiKey, baseUrl
    });

    if (!res.ok) {
      return { content: [{ type: "text", text: JSON.stringify({ ok: false, error: res.error }) }], isError: true };
    }

    return {
      content: [{ type: "text", text: JSON.stringify({ ok: true, deleted: flow_id }) }]
    };
  });

  // --- retell_deploy_flow ---
  server.registerTool("retell_deploy_flow", {
    description:
      "Deploy a conversation flow to a Retell voice agent. " +
      "Assigns the flow to the agent's response_engine. " +
      "Optionally publishes the agent to promote the draft to production.",
    inputSchema: {
      agent_id: z.string().describe("The agent_id to deploy the flow to"),
      flow_id: z.string().describe("The conversation_flow_id to assign"),
      version: z
        .number()
        .int()
        .optional()
        .describe("Flow version to deploy (omit for latest draft)"),
      publish: z
        .boolean()
        .optional()
        .describe("Also publish the agent after assigning the flow (default: false)")
    },
    annotations: { destructiveHint: false, readOnlyHint: false }
  }, async ({ agent_id, flow_id, version, publish }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    // Step 1: Assign the flow to the agent.
    const assignBody = {
      response_engine: {
        type: "conversation-flow",
        conversation_flow_id: flow_id,
        ...(version != null ? { version } : {})
      }
    };

    const assignRes = await retellFetch(`/update-agent/${agent_id}`, {
      method: "PATCH", body: assignBody, apiKey, baseUrl
    });

    if (!assignRes.ok) {
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: false, step: "assign", error: assignRes.error }) }],
        isError: true
      };
    }

    // Step 2: Optionally publish.
    if (publish) {
      const pubRes = await retellFetch(`/publish-agent/${agent_id}`, {
        method: "POST", apiKey, baseUrl
      });

      if (!pubRes.ok) {
        return {
          content: [{ type: "text", text: JSON.stringify({
            ok: false,
            step: "publish",
            error: pubRes.error,
            note: "Flow was assigned successfully but publish failed."
          }) }],
          isError: true
        };
      }

      return {
        content: [{ type: "text", text: JSON.stringify({
          ok: true,
          assigned: true,
          published: true,
          agent_id,
          flow_id
        }, null, 2) }]
      };
    }

    return {
      content: [{ type: "text", text: JSON.stringify({
        ok: true,
        assigned: true,
        published: false,
        agent_id,
        flow_id,
        note: "Flow assigned to agent. Use publish=true to promote to production."
      }, null, 2) }]
    };
  });
}
