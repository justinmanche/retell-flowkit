---
name: retell-json-contract
description: Enforces strict Retell conversation flow JSON discipline (valid JSON only, structural coherence, no accidental cycles, correct references). Use whenever creating or editing Retell conversation flows or Retell workflow JSON.
---

When working with Retell conversation flow JSON:

- Treat JSON validity as non-negotiable. Never output trailing commas, unquoted keys, or partial fragments.
- Prefer editing files over pasting full JSON into chat.
- Maintain strict referential integrity: every destination node must exist, every node id must be unique.
- Avoid cycles unless explicitly required. If the user wants a “retry” loop, implement it intentionally and keep it bounded.
- Keep the graph understandable: prefer a single forward progression with explicit terminal/end nodes.
- Use small, incremental edits and re-check structure after each edit.

