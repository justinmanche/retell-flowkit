---
description: Manage Retell voice agents — create, fix, delete, or list agents and their flows as a single unit.
---

You are managing a Retell voice agent and its conversation flow as a unified entity.

Input: "$ARGUMENTS"

Analyze the input and determine which operation the user wants:

## Operation: CREATE
Trigger: input contains "create", "new", "build", "make", "set up", or "generate" + agent-related context.

1) Extract agent details from the input: name, purpose, industry, voice preferences.
2) **Voice selection** — resolve a voice_id interactively:
   a) Call `retell_list_voices` to get available voices.
   b) Optionally call `retell_list_agents` to see which voices are already in use (suggest the most-used voice as default).
   c) Present the top voice options via **AskUserQuestion** with format: "Ella — Female, American (ElevenLabs)". Include 3-4 options plus a gender/accent filter option.
   d) NEVER ask the user for a raw voice_id.
3) Design the conversation flow based on the described purpose. Use the retell-flow-architect skill if available, otherwise design nodes directly.
4) Use `retell_lint_flow` to validate the flow JSON before creation.
5) Use `retell_create_agent` with the flow_object to create both agent and flow in one operation.
6) Report the created agent_id, flow_id, and a summary of the flow structure.
7) Suggest 2-3 next steps (e.g., "Test the agent", "Publish to production", "Adjust the flow").

## Operation: FIX / UPDATE
Trigger: input contains "fix", "update", "change", "modify", "adjust", "repair", "broken", "not working", or describes a behavioral issue.

1) Resolve the agent:
   - If input contains a UUID-format agent_id, use it directly. If `retell_get_agent` returns an error, fall through to name search.
   - If input contains a name, use `retell_list_agents(filter_name=<name>)`.
   - If no name or UUID, call `retell_list_agents()` to list all, then present via **AskUserQuestion** with numbered list.
   - If multiple matches, present via **AskUserQuestion** with numbered list.
   - If no matches, report the issue and list available agents.
   - **Orphaned-flow fallback**: if a UUID looks like a flow_id and `retell_get_agent` fails, try `retell_get_flow` instead — the user may have a flow without an agent.
   - NEVER ask the user for a raw agent_id or flow_id.
2) Use `retell_get_agent` (with include_flow=true) to fetch the full agent + flow.
3) **Diagnose** — determine if the issue is:
   - A **flow problem** (wrong node logic, missing transitions, incorrect branching, bad prompts) → fix the flow.
   - A **config problem** (wrong voice, wrong model, wrong language) → fix agent config.
   - **Both** → fix both.
4) **Change preview** — describe the proposed changes via **AskUserQuestion** before applying. Show what will change and why, with "Apply changes" / "Modify approach" / "Cancel" options.
5) Make the minimal set of changes to satisfy the user's request.
6) Use `retell_lint_flow` to validate any flow changes.
7) Use `retell_update_flow` to push flow changes, and/or `retell_update_agent` for config changes.
8) Summarize what changed and how it addresses the user's issue.
9) Suggest 2-3 next steps.

## Operation: DELETE
Trigger: input contains "delete", "remove", or "destroy".

1) Resolve the agent (same resolution as FIX above, including NEVER asking for raw IDs).
2) Use `retell_get_agent` to confirm the agent details.
3) **Always confirm via AskUserQuestion** before deleting. Show:
   - Agent name
   - Full agent_id
   - Linked flow_id
   - Options: "Yes, delete agent and flow" / "Yes, delete agent only (keep flow)" / "Cancel"
4) Once confirmed, use `retell_delete_agent` with confirm=true and cleanup_flow=true (or false if user chose to keep the flow).
5) Report what was deleted.

## Operation: LIST
Trigger: input contains "list", "show", "all agents", "what agents", or is a general query about agents.

1) Use `retell_list_agents` (with filter_name if a search term is provided).
2) Present the results as a table: agent name, agent_id, voice_id, linked flow_id.
3) After presenting the table, offer next actions via **AskUserQuestion**: "Inspect an agent" / "Fix an agent" / "Create a new agent" / "Done".

## General Rules
- When in doubt about the operation, ask the user to clarify.
- Always confirm before destructive operations (delete, overwrite).
- Treat agent + flow as one logical entity in all summaries.
- If any API call fails, report the error clearly and suggest next steps.
- NEVER ask the user for raw IDs (agent_id, flow_id, voice_id) — always resolve via list+search.
