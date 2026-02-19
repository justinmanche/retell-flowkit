---
name: retell-flow-architect
description: Designs clear, testable Retell conversation flow graphs from natural language requirements. Use when creating a new flow or expanding an existing one.
---

When designing a new Retell flow:

- Convert requirements into a small set of states (nodes) with explicit transitions.
- Keep prompts and branching conditions simple and deterministic where possible.
- Avoid complex self-referential routing. Prefer one-way progression with explicit exits.
- Ensure the graph has a clear start and clear end states.
- Add fallbacks that lead to safe end states, not back to earlier nodes, unless explicitly required.

