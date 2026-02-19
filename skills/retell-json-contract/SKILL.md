---
name: retell-json-contract
description: Enforces strict Retell conversation flow JSON discipline (valid JSON only, structural coherence, no accidental cycles, correct references). Use whenever creating or editing Retell conversation flows or Retell workflow JSON.
---

When working with Retell conversation flow JSON:

- Treat JSON validity as non-negotiable. Never output trailing commas, unquoted keys, or partial fragments.
- Work with flows via the Retell API using MCP tools. Do not write flow JSON to local files.
- Always lint with retell_lint_flow before pushing to catch structural errors early.
- Maintain strict referential integrity: every destination node must exist, every node id must be unique.
- Avoid cycles unless explicitly required. If the user wants a “retry” loop, implement it intentionally and keep it bounded.
- Keep the graph understandable: prefer a single forward progression with explicit terminal/end nodes.
- Apply minimal changes and re-lint after each modification.

