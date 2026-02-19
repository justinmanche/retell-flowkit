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

  // --- retell_create_agent ---
  server.registerTool("retell_create_agent", {
    description:
      "Create a new Retell voice agent, optionally with a new conversation flow. " +
      "If flow_object is provided, the flow is linted locally, created via API, and linked to the agent. " +
      "If flow_id is provided, the existing flow is linked instead. " +
      "Returns a steps audit trail for full transparency.",
    inputSchema: {
      agent_name: z.string().describe("Name for the new agent"),
      voice_id: z.string().describe("Voice ID to use for the agent"),
      flow_object: z.object({}).passthrough().optional()
        .describe("Flow JSON to create and link (mutually exclusive with flow_id)"),
      flow_id: z.string().optional()
        .describe("Existing conversation_flow_id to link (mutually exclusive with flow_object)"),
      flow_name: z.string().optional()
        .describe("Name for the new flow (default: 'Flow for {agent_name}')"),
      skip_lint: z.boolean().optional()
        .describe("Skip local lint of flow_object before creating (default: false)"),
      agent_config: z.object({}).passthrough().optional()
        .describe("Additional agent configuration fields (language, model, etc.)")
    },
    annotations: { destructiveHint: false, readOnlyHint: false }
  }, async ({ agent_name, voice_id, flow_object, flow_id, flow_name, skip_lint, agent_config }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    const steps = [];
    let createdFlowId = flow_id || null;

    // Step 1: Create flow if flow_object is provided
    if (flow_object) {
      if (flow_id) {
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: false, error: "Provide flow_object OR flow_id, not both." }) }],
          isError: true
        };
      }

      // Lint first
      if (!skip_lint) {
        const lint = lintFlowObject(flow_object, { strictCycles: true });
        steps.push({ step: "lint", ok: lint.ok, errors: lint.errors, warnings: lint.warnings });
        if (!lint.ok) {
          return {
            content: [{ type: "text", text: JSON.stringify({ ok: false, steps, error: "Flow lint failed. Fix errors before creating agent." }, null, 2) }],
            isError: true
          };
        }
      }

      // Create the flow
      const flowBody = { ...flow_object };
      if (flow_name) flowBody.name = flow_name;
      else if (!flowBody.name) flowBody.name = `Flow for ${agent_name}`;

      const flowRes = await retellFetch("/create-conversation-flow", {
        method: "POST", body: flowBody, apiKey, baseUrl
      });

      steps.push({ step: "create_flow", ok: flowRes.ok, ...(flowRes.ok ? { flow_id: flowRes.body?.conversation_flow_id } : { error: flowRes.error }) });

      if (!flowRes.ok) {
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: false, steps, error: "Failed to create flow." }, null, 2) }],
          isError: true
        };
      }

      createdFlowId = flowRes.body?.conversation_flow_id || flowRes.body?.conversationFlowId || flowRes.body?.id;
    }

    // Step 2: Create the agent
    const agentBody = {
      agent_name,
      voice_id,
      ...(agent_config || {}),
      ...(createdFlowId ? {
        response_engine: {
          type: "conversation-flow",
          conversation_flow_id: createdFlowId
        }
      } : {})
    };

    const agentRes = await retellFetch("/create-agent", {
      method: "POST", body: agentBody, apiKey, baseUrl
    });

    steps.push({ step: "create_agent", ok: agentRes.ok, ...(agentRes.ok ? { agent_id: agentRes.body?.agent_id } : { error: agentRes.error }) });

    if (!agentRes.ok) {
      // Attempt rollback: delete the flow we just created
      let orphanedFlowId = null;
      if (flow_object && createdFlowId) {
        const rollback = await retellFetch(`/delete-conversation-flow/${createdFlowId}`, {
          method: "DELETE", apiKey, baseUrl
        });
        steps.push({ step: "rollback_flow", ok: rollback.ok });
        if (!rollback.ok) orphanedFlowId = createdFlowId;
      }

      return {
        content: [{ type: "text", text: JSON.stringify({
          ok: false, steps, error: "Failed to create agent.",
          ...(orphanedFlowId ? { orphaned_flow_id: orphanedFlowId } : {})
        }, null, 2) }],
        isError: true
      };
    }

    return {
      content: [{ type: "text", text: JSON.stringify({
        ok: true,
        steps,
        agent_id: agentRes.body?.agent_id,
        flow_id: createdFlowId,
        agent: agentRes.body
      }, null, 2) }]
    };
  });

  // --- retell_delete_agent ---
  server.registerTool("retell_delete_agent", {
    description:
      "Delete a Retell voice agent. THIS IS IRREVERSIBLE. " +
      "You must set confirm=true to proceed. " +
      "By default also deletes the agent's linked conversation flow (cleanup_flow=true). " +
      "Returns a steps audit trail.",
    inputSchema: {
      agent_id: z.string().describe("The agent_id to delete"),
      cleanup_flow: z.boolean().optional()
        .describe("Also delete the agent's linked conversation flow (default: true)"),
      confirm: z.boolean().describe("Must be true to confirm deletion")
    },
    annotations: { destructiveHint: true, readOnlyHint: false }
  }, async ({ agent_id, cleanup_flow, confirm }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    if (!confirm) {
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: false, error: "Set confirm=true to delete this agent. This action is irreversible." }) }],
        isError: true
      };
    }

    const steps = [];
    const shouldCleanup = cleanup_flow !== false;

    // Step 1: Fetch agent to get linked flow ID
    let flowId = null;
    if (shouldCleanup) {
      const agentRes = await retellFetch(`/get-agent/${agent_id}`, {
        method: "GET", apiKey, baseUrl
      });
      steps.push({ step: "fetch_agent", ok: agentRes.ok });

      if (agentRes.ok) {
        flowId = agentRes.body?.response_engine?.conversation_flow_id || null;
      }
    }

    // Step 2: Delete the agent
    const deleteRes = await retellFetch(`/delete-agent/${agent_id}`, {
      method: "DELETE", apiKey, baseUrl
    });
    steps.push({ step: "delete_agent", ok: deleteRes.ok, ...(deleteRes.ok ? {} : { error: deleteRes.error }) });

    if (!deleteRes.ok) {
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: false, steps, error: "Failed to delete agent." }, null, 2) }],
        isError: true
      };
    }

    // Step 3: Optionally delete the linked flow
    let deletedFlowId = null;
    let orphanedFlowId = null;
    if (shouldCleanup && flowId) {
      const flowDelRes = await retellFetch(`/delete-conversation-flow/${flowId}`, {
        method: "DELETE", apiKey, baseUrl
      });
      steps.push({ step: "delete_flow", ok: flowDelRes.ok, flow_id: flowId });

      if (flowDelRes.ok) {
        deletedFlowId = flowId;
      } else {
        orphanedFlowId = flowId;
      }
    }

    return {
      content: [{ type: "text", text: JSON.stringify({
        ok: true,
        steps,
        deleted_agent_id: agent_id,
        ...(deletedFlowId ? { deleted_flow_id: deletedFlowId } : {}),
        ...(orphanedFlowId ? { orphaned_flow_id: orphanedFlowId } : {})
      }, null, 2) }]
    };
  });

  // --- retell_update_agent ---
  server.registerTool("retell_update_agent", {
    description:
      "Update an existing Retell voice agent and/or its conversation flow in one call. " +
      "If flow_patch is provided, it is linted locally BEFORE any API calls are made — " +
      "if lint fails, zero API calls happen. " +
      "Returns a steps audit trail with partial failure reporting.",
    inputSchema: {
      agent_id: z.string().describe("The agent_id to update"),
      agent_patch: z.object({}).passthrough().optional()
        .describe("Agent fields to PATCH (voice_id, language, model, etc.)"),
      flow_patch: z.object({}).passthrough().optional()
        .describe("Flow fields to PATCH (nodes, start_node_id, etc.) — linted before any API call"),
      flow_version: z.number().int().optional()
        .describe("Flow version to update (default: latest draft)"),
      skip_lint: z.boolean().optional()
        .describe("Skip local lint of flow_patch before updating (default: false)")
    },
    annotations: { destructiveHint: false, readOnlyHint: false }
  }, async ({ agent_id, agent_patch, flow_patch, flow_version, skip_lint }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    if (!agent_patch && !flow_patch) {
      return {
        content: [{ type: "text", text: JSON.stringify({ ok: false, error: "Provide agent_patch and/or flow_patch. Nothing to update." }) }],
        isError: true
      };
    }

    const steps = [];

    // Pre-validate: lint flow_patch before any API calls
    if (flow_patch && !skip_lint && flow_patch.nodes && flow_patch.start_node_id) {
      const lint = lintFlowObject(flow_patch, { strictCycles: true });
      steps.push({ step: "lint_flow", ok: lint.ok, errors: lint.errors, warnings: lint.warnings });
      if (!lint.ok) {
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: false, steps, error: "Flow lint failed. No API calls were made." }, null, 2) }],
          isError: true
        };
      }
    }

    let agentResult = null;
    let flowResult = null;
    let agentPatched = false;
    let flowPatched = false;

    // Step 1: Patch agent config if provided
    if (agent_patch) {
      const agentRes = await retellFetch(`/update-agent/${agent_id}`, {
        method: "PATCH", body: agent_patch, apiKey, baseUrl
      });
      steps.push({ step: "patch_agent", ok: agentRes.ok, ...(agentRes.ok ? {} : { error: agentRes.error }) });

      if (agentRes.ok) {
        agentPatched = true;
        agentResult = agentRes.body;
      } else {
        // If agent patch fails and we also have flow_patch, skip flow to avoid inconsistent state
        if (flow_patch) {
          steps.push({ step: "patch_flow", ok: false, skipped: true, reason: "Skipped because agent patch failed." });
        }
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: false, steps, error: "Failed to update agent." }, null, 2) }],
          isError: true
        };
      }
    }

    // Step 2: Patch flow if provided
    if (flow_patch) {
      // Resolve flow ID from agent
      let flowId = null;
      if (agentResult) {
        flowId = agentResult?.response_engine?.conversation_flow_id;
      } else {
        // Need to fetch agent to get flow ID
        const agentRes = await retellFetch(`/get-agent/${agent_id}`, {
          method: "GET", apiKey, baseUrl
        });
        steps.push({ step: "fetch_agent", ok: agentRes.ok });
        if (agentRes.ok) {
          flowId = agentRes.body?.response_engine?.conversation_flow_id;
          agentResult = agentRes.body;
        }
      }

      if (!flowId) {
        steps.push({ step: "patch_flow", ok: false, error: "Agent has no linked conversation flow." });
        return {
          content: [{ type: "text", text: JSON.stringify({
            ok: false,
            partial: agentPatched,
            steps,
            ...(agentPatched ? { agent_patched: true, flow_patched: false } : {}),
            error: "Agent has no linked conversation flow to patch."
          }, null, 2) }],
          isError: true
        };
      }

      const flowQs = flow_version != null ? `?version=${flow_version}` : "";
      const flowRes = await retellFetch(`/update-conversation-flow/${flowId}${flowQs}`, {
        method: "PATCH", body: flow_patch, apiKey, baseUrl
      });
      steps.push({ step: "patch_flow", ok: flowRes.ok, flow_id: flowId, ...(flowRes.ok ? {} : { error: flowRes.error }) });

      if (flowRes.ok) {
        flowPatched = true;
        flowResult = flowRes.body;
      } else if (agentPatched) {
        // Partial success: agent was patched but flow failed
        return {
          content: [{ type: "text", text: JSON.stringify({
            ok: false,
            partial: true,
            steps,
            agent_patched: true,
            flow_patched: false,
            agent: agentResult,
            error: "Agent was updated but flow patch failed."
          }, null, 2) }],
          isError: true
        };
      } else {
        return {
          content: [{ type: "text", text: JSON.stringify({ ok: false, steps, error: "Failed to update flow." }, null, 2) }],
          isError: true
        };
      }
    }

    return {
      content: [{ type: "text", text: JSON.stringify({
        ok: true,
        steps,
        agent_patched: agentPatched,
        flow_patched: flowPatched,
        ...(agentResult ? { agent: agentResult } : {}),
        ...(flowResult ? { flow: flowResult } : {})
      }, null, 2) }]
    };
  });

  // --- retell_publish_agent ---
  server.registerTool("retell_publish_agent", {
    description:
      "Publish a Retell voice agent, promoting the current draft to production. " +
      "This makes the agent's latest configuration and flow live for callers.",
    inputSchema: {
      agent_id: z.string().describe("The agent_id to publish")
    },
    annotations: { destructiveHint: false, readOnlyHint: false }
  }, async ({ agent_id }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    const res = await retellFetch(`/publish-agent/${agent_id}`, {
      method: "POST", apiKey, baseUrl
    });

    if (!res.ok) {
      return { content: [{ type: "text", text: JSON.stringify({ ok: false, error: res.error }) }], isError: true };
    }

    return {
      content: [{ type: "text", text: JSON.stringify({ ok: true, agent_id, published: true }, null, 2) }]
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
