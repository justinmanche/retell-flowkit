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
}
