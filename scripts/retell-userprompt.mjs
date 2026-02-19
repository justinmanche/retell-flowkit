import { readFileSync } from "node:fs";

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
  const needles = [
    "retell",
    "conversation flow",
    "call flow",
    "voice agent",
    "broken-flow",
    "flow.json"
  ];
  return needles.some((n) => t.includes(n));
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

