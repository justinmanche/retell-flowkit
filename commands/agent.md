---
description: Manage Retell voice agents — create, fix, delete, or list agents and their flows as a single unit.
---

You are managing a Retell voice agent and its conversation flow as a unified entity.

Input: "$ARGUMENTS"

Analyze the input and determine which operation the user wants:

## Operation: CREATE
Trigger: input contains "create", "new", "build", "make", "set up", or "generate" + agent-related context.

1) Extract agent details from the input: name, purpose, industry, voice preferences.
2) If a voice_id is not specified, use `retell_list_agents` to see what voices are in use across existing agents, then suggest one. If no agents exist, ask the user for a voice_id.
3) Design the conversation flow based on the described purpose. Use the retell-flow-architect skill if available, otherwise design nodes directly.
4) Use `retell_lint_flow` to validate the flow JSON before creation.
5) Use `retell_create_agent` with the flow_object to create both agent and flow in one operation.
6) Report the created agent_id, flow_id, and a summary of the flow structure.

## Operation: FIX / UPDATE
Trigger: input contains "fix", "update", "change", "modify", "adjust", "repair", "broken", "not working", or describes a behavioral issue.

1) Resolve the agent:
   - If input contains a UUID-format agent_id, use it directly.
   - Otherwise, use `retell_list_agents` with filter_name to find the agent by name.
   - If multiple matches, ask the user to clarify.
   - If no matches, report the issue and list available agents.
2) Use `retell_get_agent` (with include_flow=true) to fetch the full agent + flow.
3) **Diagnose** — determine if the issue is:
   - A **flow problem** (wrong node logic, missing transitions, incorrect branching, bad prompts) → fix the flow.
   - A **config problem** (wrong voice, wrong model, wrong language) → fix agent config.
   - **Both** → fix both.
4) Make the minimal set of changes to satisfy the user's request.
5) Use `retell_lint_flow` to validate any flow changes.
6) Use `retell_update_flow` to push flow changes, and/or `retell_deploy_flow` with agent_config patches for config changes.
7) Summarize what changed and how it addresses the user's issue.

## Operation: DELETE
Trigger: input contains "delete", "remove", or "destroy".

1) Resolve the agent (same resolution as FIX above).
2) Use `retell_get_agent` to confirm the agent details.
3) **Always ask the user to confirm** before deleting. Show the agent name, ID, and linked flow ID.
4) Once confirmed, use `retell_delete_agent` with confirm=true and cleanup_flow=true.
5) Report what was deleted.

## Operation: LIST
Trigger: input contains "list", "show", "all agents", "what agents", or is a general query about agents.

1) Use `retell_list_agents` (with filter_name if a search term is provided).
2) Present the results as a table: agent name, agent_id, voice_id, linked flow_id.
3) Offer to inspect any specific agent for more detail.

## General Rules
- When in doubt about the operation, ask the user to clarify.
- Always confirm before destructive operations (delete, overwrite).
- Treat agent + flow as one logical entity in all summaries.
- If any API call fails, report the error clearly and suggest next steps.
