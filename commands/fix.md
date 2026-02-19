---
description: Fix a Retell conversation flow by fetching it from the API, applying changes, and pushing it back.
---

You are fixing a Retell conversation flow via the API.

Input: "$ARGUMENTS"

Rules:
- Treat the first token as the flow ID (conversation_flow_id) to fetch from Retell.
- Everything after the flow ID is the goal statement describing what to fix.
- Work with the flow object in memory. Do NOT write local JSON files.
- Avoid accidental cycles/loops unless the goal explicitly requires them.
- Every destination node reference must exist.
- Ensure the flow is valid and self-consistent.

Process:
1) Use the `retell_get_flow` MCP tool to fetch the current flow by ID.
2) Identify the minimal set of changes to satisfy the goal.
3) Use the `retell_lint_flow` MCP tool to validate the modified flow.
4) If lint errors are returned, fix and re-lint until it passes.
5) Use the `retell_update_flow` MCP tool to push the updated flow back to Retell.
6) If the API returns an error, fix and retry. If the same error persists after two attempts, stop and ask the user for guidance.
7) Summarize what changed, report the updated flow ID, and explain how the changes satisfy the goal.

