---
description: Fix a broken Retell conversation flow JSON file according to the goals you specify.
---

You are fixing a Retell conversation flow JSON file.

Input: "$ARGUMENTS"

Rules:
- Treat the first token that ends with ".json" as the file path to fix.
- Everything after the file path is the goal statement.
- Keep output strictly as edits to the file. Do not paste the entire JSON unless asked.
- Avoid accidental cycles/loops unless the goal explicitly requires them.
- Every destination node reference must exist.
- Ensure the JSON is valid and self-consistent.

Process:
1) Read the file content.
2) Identify the minimal set of changes to satisfy the goal.
3) Apply edits.
4) If you receive lint feedback, keep iterating until errors are gone.
5) If the same error persists after applying a fix, stop, report the remaining errors, and ask the user for guidance.
6) Summarize what changed and how it satisfies the goal.

