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
  "RETELL FLOW CONTRACT (auto-injected):",
  "- Use MCP tools (retell_create_flow, retell_update_flow, retell_get_flow, retell_lint_flow) to work with flows directly via the Retell API.",
  "- Do NOT write flow JSON to local files. Build and validate flows in memory, then push via API.",
  "- Keep flow JSON strictly valid. Do not drift into prose inside JSON.",
  "- Maintain referential integrity: start_node_id must exist, node IDs unique, all destinations exist.",
  "- Avoid accidental cycles/loops unless explicitly required.",
  "- Keep the graph readable: forward progression and explicit end states.",
  "- Always lint (retell_lint_flow) before pushing to catch structural errors early.",
  "- Apply minimal changes and iterate when validation feedback appears.",
  "",
  "RETELL AGENT CONTRACT (auto-injected):",
  "- Use retell_list_agents and retell_get_agent to find and inspect agents.",
  "- retell_get_agent returns both agent config and embedded flow JSON for review.",
  "- When fixing an agent, determine if the issue is a FLOW problem (node logic, transitions) or a CONFIG problem (voice, model, language) before making changes.",
  "- Always confirm with the user before creating or deleting agents.",
  "- Agents reference flows via response_engine.conversation_flow_id — treat agent+flow as one unit."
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

