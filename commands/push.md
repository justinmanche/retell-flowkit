---
description: Generate a new Retell conversation flow from a natural-language description or markdown spec and push it directly to Retell via API.
---

You are generating a Retell conversation flow and pushing it to Retell via API.

Input: "$ARGUMENTS"

Rules:
- Produce a valid flow JSON object in memory (do NOT write a local file).
- Avoid cycles unless explicitly requested.
- Ensure all node IDs are unique and all destinations exist.
- Include a start_node_id and ensure it points at an existing node.

Process:

0) **Detect input mode:**
   - If `$ARGUMENTS` starts with a file path ending in `.md` or `.flow.md`, this is **MARKDOWN MODE**. Read the file and proceed to step 0a.
   - Otherwise, this is **NATURAL LANGUAGE MODE**. Proceed to step 1.

0a) **MARKDOWN MODE** — Convert the `.flow.md` specification to a flow JSON object:
   - Read the markdown file at the given path.
   - Parse the YAML frontmatter (between `---` delimiters) for flow-level settings:
     - `start_speaker` -> `start_speaker`
     - `model` -> `model_choice` (object with `type`, `model`, `high_priority`)
     - `model_temperature` -> `model_temperature`
     - `global_prompt` -> `global_prompt`
     - `variables` -> `default_dynamic_variables`
     - `knowledge_base_ids` -> `knowledge_base_ids`
     - `tools` -> `tools`
     - `start_node` -> override for which node is the start (by name)
   - Parse each `## Node Name (type)` heading into a node object:
     - Generate the node `id` as snake_case from the name (lowercase, spaces to underscores, remove non-alphanumeric except underscores). Use an explicit `id:` line if present.
     - Set `name` to the heading text (before the parentheses).
     - Set `type` from the parenthetical value.
     - Blockquote lines (`> `) become `instruction.text`. If the blockquote starts with `(static)`, set `instruction.type` to `"static_text"`, otherwise `"prompt"`.
     - `Key: value` lines become node properties. Handle nested objects via indentation.
     - `global_condition:` becomes `global_node_setting.condition`.
   - Parse `### Transitions` sections into edges:
     - `- when: "quoted string" -> Target Node` becomes a prompt condition edge: `{ "id": "<auto>", "transition_condition": { "type": "prompt", "prompt": "<string>" }, "destination_node_id": "<target_id>" }`
     - `- when: var == "value"` (with operators) becomes an equation condition edge: `{ "id": "<auto>", "transition_condition": { "type": "equation", "equations": [...], "operator": "&&" }, "destination_node_id": "<target_id>" }`
     - `- always -> Target` becomes `always_edge`
     - `- skip_response -> Target` becomes `skip_response_edge`
     - `- else -> Target` becomes `else_edge`
     - `- on_success -> Target` becomes `success_edge` (sms nodes)
     - `- on_failure -> Target` becomes `failed_edge` (sms nodes)
     - `- on_transfer_fail -> Target` becomes the failure `edge` (transfer_call, agent_swap nodes)
   - Parse `### Variables` sections (for `extract_dynamic_variables` nodes) into a `variables` array:
     - `- name (type): "description"` becomes `{ "type": "<type>", "name": "<name>", "description": "<description>" }`
     - `examples:` sub-line adds `"examples"` array (string type)
     - `choices:` sub-line adds `"choices"` array (enum type)
   - Find `<!-- retell:raw -->` followed by a fenced JSON block — merge the JSON object into the current node.
   - Set `start_node_id` from the first node in the document, or from the `start_node` frontmatter key if present (resolve the name to its generated ID).
   - Generate unique edge IDs (e.g., `edge_<node_id>_<index>`).
   - Assemble the complete flow JSON object.
   - Proceed to step 2.

1) Propose a compact node/edge plan in plain English.
2) Use the `retell_lint_flow` MCP tool to validate the flow object before pushing.
3) If lint errors are returned, fix the flow and re-lint until it passes.
4) Use the `retell_create_flow` MCP tool to push the flow to Retell.
5) If the API returns an error, fix the flow and retry. If the same error persists after two attempts, stop and ask the user for guidance.
6) Report the new `conversation_flow_id` and briefly explain how the flow maps to the requested behavior.
7) Ask the user if they want to deploy the flow to a voice agent (using `retell_deploy_flow`).
