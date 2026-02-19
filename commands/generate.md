---
description: Interactively design a Retell conversation flow and save a detailed markdown specification.
---

You are designing a Retell conversation flow interactively and saving the result as a `.flow.md` markdown specification.

Input: "$ARGUMENTS"

Rules:
- If arguments contain a description, extract as much context as possible (business name, industry, purpose) before asking questions.
- Ask questions one at a time using AskUserQuestion. Offer sensible defaults.
- Skip questions whose answers are already clear from the input.
- Apply professional receptionist domain knowledge for intelligent defaults.
- Save the final specification as a `.flow.md` file in the `./flows/` directory.
- Do NOT push to Retell — the user will do that separately with `/retell-flowkit:push`.

Process:

1) **Scope Discovery** — Analyze `$ARGUMENTS` for industry, business name, hours, and purpose. Ask only what is missing:
   - Business name (always mandatory — cannot be defaulted).
   - Industry/business type if not stated: dental, medical, legal, real estate, general business, or other.
   - Primary purpose if not stated: appointment scheduling, call routing, information & FAQ, message taking, or full receptionist.

2) **Flow Structure** — For flows with multiple paths (full receptionist, call routing):
   - Ask for routing destinations (departments/people) with phone numbers if known.
   - Ask about after-hours handling if not stated (take message, transfer to on-call, same behavior, not needed).
   - For medical/dental: ask about emergency handling (transfer to on-call, instruct 911, both, no special handling).
   - For scheduling flows: ask how appointments should be booked (Cal.com, custom API, just collect preferences).

3) **Node Details** — Only ask targeted questions where defaults are insufficient:
   - Custom greeting wording (skip unless user has specific brand language).
   - Provider/staff names for medical/dental/legal.
   - Intake information fields (standard, minimal, or custom).
   - SMS notifications for message-taking flows (default: off).

4) **Flow Design** — Using gathered requirements, design the node graph:
   - Apply the industry template as a structural starting point.
   - Always start with a greeting node that states the business name.
   - Always include a global escalation node (caller asks for a human).
   - Always end paths with an "anything else?" node before the farewell.
   - Use warm transfer for live people, cold transfer for queues/voicemail.
   - Include error recovery (2 retries then escalate) in conversation nodes.
   - Include after-hours handling if business hours were specified.
   - Ensure forward progression with explicit end states. No accidental cycles.

5) **Markdown Generation** — Produce the `.flow.md` specification:
   - Use the format defined in the retell-flow-generator agent.
   - YAML frontmatter for flow-level settings (start_speaker, model, global_prompt, variables).
   - `## Node Name (type)` headings for each node.
   - Blockquotes for instruction/prompt text.
   - `### Transitions` sections with `- when:` conditions and `->` destinations.
   - `### Variables` sections for extract_dynamic_variables nodes.
   - Key-value properties for node-specific settings.

6) **Save and Report**:
   - Create the `./flows/` directory if it does not exist.
   - Write the specification to `./flows/<slugified-business-name>.flow.md`.
   - Report the file path and a brief summary: node count, main routing paths, node types used.
   - Tell the user: "Review and edit the markdown, then run `/retell-flowkit:push ./flows/<name>.flow.md` to push it to Retell."
