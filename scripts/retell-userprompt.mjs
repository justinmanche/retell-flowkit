function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => resolve(data));
  });
}

function looksRetellRelated(text) {
  const t = (text || "").toLowerCase();
  if (!t) return false;

  // Tier 1: Compound phrases that fire unconditionally
  const compounds = [
    "retell agent", "retell flow", "conversation flow", "call flow",
    "voice agent", "flow.json", "broken-flow", "flow_id",
    "agent_id", "conversation_flow_id", ".flow.md"
  ];
  if (compounds.some(c => t.includes(c))) return true;

  // Tier 2: "retell" requires co-occurrence with an intent word
  if (t.includes("retell")) {
    const intents = [
      "agent", "create", "update", "fix", "delete", "deploy",
      "list", "voice", "conversation", "flow", "push", "generate",
      "publish", "lint", "validate", "review", "modify", "broken"
    ];
    if (intents.some(w => t.includes(w))) return true;
  }

  return false;
}

const raw = await readStdin();
let input;
try {
  input = JSON.parse(raw || "{}");
} catch {
  input = {};
}

const prompt =
  input.prompt ??
  input.userPrompt ??
  input.input ??
  input.text ??
  "";

if (!looksRetellRelated(prompt)) {
  process.exit(0);
}

const additionalContext = [
  "RETELL FLOWKIT CONTRACT (auto-injected — applies to this Retell-related request):",
  "",
  "SECTION 1 — ROUTING DECISION TREE:",
  "Identify user intent, then follow the matching sequence:",
  "- CREATE agent → resolve voice (Section 3) → design flow → retell_lint_flow → retell_create_agent",
  "- CREATE flow only → design flow → retell_lint_flow → retell_create_flow",
  "- FIX/UPDATE agent → resolve agent (Section 2) → retell_get_agent(include_flow=true) → diagnose flow vs config → retell_lint_flow → retell_update_agent or retell_update_flow",
  "- FIX/UPDATE flow only → resolve flow → retell_get_flow → retell_lint_flow → retell_update_flow",
  "- DELETE agent → resolve agent (Section 2) → confirm via AskUserQuestion → retell_delete_agent",
  "- LIST agents → retell_list_agents → present table → offer next actions via AskUserQuestion",
  "- LIST flows → retell_list_flows → present table",
  "- REVIEW agent → resolve agent (Section 2) → retell_get_agent(include_flow=true) → retell_lint_flow → present findings",
  "",
  "SECTION 2 — NAME RESOLUTION PROTOCOL:",
  "Run before any get/update/delete/review operation:",
  "1. UUID present in user message → use directly. If retell_get_agent returns error, fall to step 2.",
  "2. Name present → retell_list_agents(filter_name=<name>).",
  "3. No name, no UUID → retell_list_agents() to list all.",
  "4. Evaluate results:",
  "   - 0 matches with filter → list all → AskUserQuestion with numbered list.",
  "   - 1 match → confirm and proceed.",
  "   - 2+ matches → AskUserQuestion with numbered list.",
  "NEVER ask user for a raw agent_id or flow_id.",
  "",
  "SECTION 3 — INTERACTIVE SELECTION RULES:",
  "- Voice selection: call retell_list_voices, present top options by name+gender+accent via AskUserQuestion. Default to most-used voice across existing agents. NEVER ask user for a raw voice_id.",
  "- Destructive ops: ALWAYS use AskUserQuestion (not prose) showing agent name, agent_id, flow_id. Require explicit confirmation.",
  "- After each operation: list 2-3 likely next steps.",
  "- Slash commands: if user invoked /agent, /fix, etc., follow that command's workflow. This contract applies to NL requests only.",
  "",
  "FLOW CONSTRAINTS (always apply):",
  "- Do NOT write flow JSON to local files. Build and validate in memory, push via API.",
  "- Always lint (retell_lint_flow) before create/update.",
  "- Treat agent + flow as one unit.",
  "- Keep flow JSON strictly valid. Maintain referential integrity (start_node_id must exist, node IDs unique, all destinations exist).",
  "- Apply minimal changes and iterate when validation feedback appears."
].join("\n");

process.stdout.write(
  JSON.stringify(
    {
      hookSpecificOutput: {
        additionalContext
      }
    },
    null,
    2
  )
);

