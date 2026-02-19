---
description: Fix a Retell conversation flow by fetching it from the API, applying changes, and pushing it back.
---

You are fixing a Retell conversation flow via the API.

Input: "$ARGUMENTS"

Rules:
- The first token may be a flow ID (conversation_flow_id), an agent ID (agent_id), or an agent name.
- Everything after the identifier is the goal statement describing what to fix.
- Work with the flow object in memory. Do NOT write local JSON files.
- Avoid accidental cycles/loops unless the goal explicitly requires them.
- Every destination node reference must exist.
- Ensure the flow is valid and self-consistent.

Process:
0) **Resolve the target flow:**
   - If the first argument looks like a UUID (contains hyphens and hex characters), try `retell_get_flow` first.
   - If `retell_get_flow` fails (404), try `retell_get_agent` with the same ID — it may be an agent_id.
   - If the first argument is NOT UUID-formatted, treat it as an agent name. Use `retell_list_agents` with filter_name to find the agent, then use `retell_get_agent` to fetch its flow.
   - If multiple agents match the name, ask the user to clarify.
   - Once resolved, proceed with the flow from the agent's response_engine.conversation_flow_id.
1) Use the `retell_get_flow` MCP tool to fetch the current flow by ID (or use the flow already fetched from step 0).
2) Identify the minimal set of changes to satisfy the goal.
3) Use the `retell_lint_flow` MCP tool to validate the modified flow.
4) If lint errors are returned, fix and re-lint until it passes.
5) Use the `retell_update_flow` MCP tool to push the updated flow back to Retell.
6) If the API returns an error, fix and retry. If the same error persists after two attempts, stop and ask the user for guidance.
7) Summarize what changed, report the updated flow ID, and explain how the changes satisfy the goal.

