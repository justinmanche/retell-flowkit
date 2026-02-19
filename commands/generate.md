---
description: Generate a new Retell conversation flow JSON file at the given path from a natural-language description.
---

You are generating a Retell conversation flow JSON file.

Input: "$ARGUMENTS"

Rules:
- Treat the first token that ends with ".json" as the output file path to create.
- Everything after the file path is the flow description.
- Produce valid JSON. No markdown fences. No commentary inside the JSON.
- Avoid cycles unless explicitly requested.
- Ensure all node IDs are unique and all destinations exist.
- Include a start_node_id and ensure it points at an existing node.

Process:
1) Propose a compact node/edge plan in plain English.
2) Write the JSON file.
3) If you receive lint feedback, correct the file until errors are gone.
4) If the same error persists after applying a fix, stop, report the remaining errors, and ask the user for guidance.
5) Briefly explain how the file maps to the requested behavior.

