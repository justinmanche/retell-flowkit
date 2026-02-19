import { z } from "zod";
import { retellFetch } from "../http-client.mjs";
import { guardAuth } from "../auth.mjs";

/**
 * Register Tier-1 tools (read-only API, requires RETELL_API_KEY).
 */
export function registerTier1(server, { apiKey, baseUrl }) {
  // --- retell_list_flows ---
  server.registerTool("retell_list_flows", {
    description:
      "List Retell conversation flows in your account. " +
      "Returns an array of flow summaries with IDs and names. " +
      "Supports pagination via cursor for large accounts (max 1000 per page).",
    inputSchema: {
      limit: z
        .number()
        .int()
        .min(1)
        .max(1000)
        .optional()
        .describe("Max flows to return (default: 50, max: 1000)"),
      cursor: z
        .string()
        .optional()
        .describe("Pagination cursor from a previous response")
    }
  }, async ({ limit, cursor }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (cursor) params.set("pagination_key", cursor);

    const qs = params.toString();
    const res = await retellFetch(
      `/list-conversation-flows${qs ? `?${qs}` : ""}`,
      { method: "GET", apiKey, baseUrl }
    );

    if (!res.ok) {
      return { content: [{ type: "text", text: JSON.stringify({ ok: false, error: res.error }) }], isError: true };
    }

    const flows = Array.isArray(res.body) ? res.body : res.body?.conversation_flows ?? res.body;
    return { content: [{ type: "text", text: JSON.stringify({ ok: true, flows }, null, 2) }] };
  });

  // --- retell_get_flow ---
  server.registerTool("retell_get_flow", {
    description:
      "Get a specific Retell conversation flow by ID. " +
      "Returns the full flow JSON including all nodes and transitions. " +
      "Optionally specify a version number to get a historical version.",
    inputSchema: {
      flow_id: z.string().describe("The conversation_flow_id to retrieve"),
      version: z
        .number()
        .int()
        .optional()
        .describe("Version number to retrieve (omit for latest draft)")
    }
  }, async ({ flow_id, version }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    const qs = version != null ? `?version=${version}` : "";
    const res = await retellFetch(
      `/get-conversation-flow/${flow_id}${qs}`,
      { method: "GET", apiKey, baseUrl }
    );

    if (!res.ok) {
      return { content: [{ type: "text", text: JSON.stringify({ ok: false, error: res.error }) }], isError: true };
    }

    return { content: [{ type: "text", text: JSON.stringify({ ok: true, flow: res.body }, null, 2) }] };
  });

  // --- retell_list_agents ---
  server.registerTool("retell_list_agents", {
    description:
      "List Retell voice agents in your account. " +
      "Returns agent summaries including agent_id, agent_name, voice_id, and response_engine. " +
      "Use filter_name to search by name (case-insensitive substring match, client-side). " +
      "Supports pagination via cursor for large accounts.",
    inputSchema: {
      filter_name: z.string().optional().describe("Filter agents by name (case-insensitive substring match)"),
      limit: z.number().int().min(1).max(1000).optional().describe("Max agents to return (default: 50, max: 1000)"),
      cursor: z.string().optional().describe("Pagination cursor from a previous response")
    }
  }, async ({ filter_name, limit, cursor }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (cursor) params.set("pagination_key", cursor);

    const qs = params.toString();
    const res = await retellFetch(
      `/list-agents${qs ? `?${qs}` : ""}`,
      { method: "GET", apiKey, baseUrl }
    );

    if (!res.ok) {
      return { content: [{ type: "text", text: JSON.stringify({ ok: false, error: res.error }) }], isError: true };
    }

    let agents = Array.isArray(res.body) ? res.body : res.body?.agents ?? res.body;

    // Client-side name filtering
    if (filter_name && Array.isArray(agents)) {
      const needle = filter_name.toLowerCase();
      agents = agents.filter(a => (a.agent_name || "").toLowerCase().includes(needle));
    }

    return { content: [{ type: "text", text: JSON.stringify({ ok: true, agents }, null, 2) }] };
  });

  // --- retell_list_voices ---
  server.registerTool("retell_list_voices", {
    description:
      "List available Retell voices. " +
      "Returns voice options with name, gender, accent, and provider. " +
      "Use this to help users pick a voice when creating an agent — " +
      "NEVER ask users for a raw voice_id.",
    inputSchema: {
      filter_gender: z
        .enum(["male", "female"])
        .optional()
        .describe("Filter by gender"),
      filter_provider: z
        .string()
        .optional()
        .describe("Filter by provider (e.g. 'elevenlabs', 'openai')")
    }
  }, async ({ filter_gender, filter_provider }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    const res = await retellFetch(
      "/list-voices",
      { method: "GET", apiKey, baseUrl }
    );

    if (!res.ok) {
      return { content: [{ type: "text", text: JSON.stringify({ ok: false, error: res.error }) }], isError: true };
    }

    let voices = Array.isArray(res.body) ? res.body : res.body?.voices ?? res.body;

    if (filter_gender && Array.isArray(voices)) {
      const g = filter_gender.toLowerCase();
      voices = voices.filter(v => (v.gender || "").toLowerCase() === g);
    }
    if (filter_provider && Array.isArray(voices)) {
      const p = filter_provider.toLowerCase();
      voices = voices.filter(v => (v.provider || "").toLowerCase().includes(p));
    }

    // Return only the fields callers need
    const trimmed = Array.isArray(voices)
      ? voices.map(v => ({
          voice_id: v.voice_id,
          voice_name: v.voice_name,
          provider: v.provider,
          gender: v.gender,
          accent: v.accent ?? null,
          age: v.age ?? null,
          preview_audio_url: v.preview_audio_url ?? null
        }))
      : voices;

    return { content: [{ type: "text", text: JSON.stringify({ ok: true, voices: trimmed }, null, 2) }] };
  });

  // --- retell_get_agent ---
  server.registerTool("retell_get_agent", {
    description:
      "Get a Retell voice agent by ID, optionally including its full conversation flow. " +
      "When include_flow is true (default), fetches the agent and then fetches the " +
      "linked conversation flow in a single logical call. " +
      "Returns both agent config and flow JSON for review or modification.",
    inputSchema: {
      agent_id: z.string().describe("The agent_id to retrieve"),
      include_flow: z.boolean().optional().describe("Embed full flow JSON in response (default: true)"),
      flow_version: z.number().int().optional().describe("Flow version to fetch (default: latest draft)")
    }
  }, async ({ agent_id, include_flow, flow_version }) => {
    const authErr = guardAuth();
    if (authErr) return { content: [{ type: "text", text: JSON.stringify(authErr) }], isError: true };

    const agentRes = await retellFetch(
      `/get-agent/${agent_id}`,
      { method: "GET", apiKey, baseUrl }
    );

    if (!agentRes.ok) {
      return { content: [{ type: "text", text: JSON.stringify({ ok: false, error: agentRes.error }) }], isError: true };
    }

    const agent = agentRes.body;
    const result = { ok: true, agent };

    // Optionally fetch the linked conversation flow
    const shouldIncludeFlow = include_flow !== false;
    if (shouldIncludeFlow) {
      const flowId = agent?.response_engine?.conversation_flow_id;
      if (flowId) {
        const flowQs = flow_version != null ? `?version=${flow_version}` : "";
        const flowRes = await retellFetch(
          `/get-conversation-flow/${flowId}${flowQs}`,
          { method: "GET", apiKey, baseUrl }
        );
        if (flowRes.ok) {
          result.flow = flowRes.body;
        } else {
          result.flow = null;
          result.flow_fetch_error = flowRes.error || `Failed to fetch flow ${flowId}`;
        }
      } else {
        result.flow = null;
        result.flow_note = "Agent does not use a conversation-flow response engine.";
      }
    }

    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  });
}
