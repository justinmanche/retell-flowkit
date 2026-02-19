---
name: retell-flow-doctor
description: Diagnoses and repairs broken Retell conversation flow JSON while preserving intent. Use when a user says a flow is broken, invalid, looping strangely, or rejected by Retell.
---

When repairing a broken Retell flow:

- First restore JSON validity (parseable JSON).
- Then restore structural validity (start_node_id exists, nodes unique, all destinations exist).
- Then remove unintended cycles/loops unless the user explicitly wants looping behavior.
- Prefer minimal diffs: change only what is needed to satisfy the stated goal.
- If error messages are available (lint or API errors), address them directly and specifically.

