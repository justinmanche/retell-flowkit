---
description: Generate a new Retell conversation flow from a natural-language description and push it directly to Retell via API.
---

You are generating a Retell conversation flow and pushing it to Retell via API.

Input: "$ARGUMENTS"

Rules:
- Everything in the input is the flow description.
- Produce a valid flow JSON object in memory (do NOT write a local file).
- Avoid cycles unless explicitly requested.
- Ensure all node IDs are unique and all destinations exist.
- Include a start_node_id and ensure it points at an existing node.

Process:
1) Propose a compact node/edge plan in plain English.
2) Use the `retell_lint_flow` MCP tool to validate the flow object before pushing.
3) If lint errors are returned, fix the flow and re-lint until it passes.
4) Use the `retell_create_flow` MCP tool to push the flow to Retell.
5) If the API returns an error, fix the flow and retry. If the same error persists after two attempts, stop and ask the user for guidance.
6) Report the new `conversation_flow_id` and briefly explain how the flow maps to the requested behavior.
7) Ask the user if they want to deploy the flow to a voice agent (using `retell_deploy_flow`).

