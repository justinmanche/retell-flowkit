import "./load-env.mjs";
import { readFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import { lintFile } from "./retell-lint.mjs";
import { apiValidateFile } from "./retell-api-validate.mjs";

function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => resolve(data));
  });
}

function getFilePath(input) {
  const ti = input.tool_input || input.toolInput || {};
  const p =
    ti.file_path ||
    ti.path ||
    ti.filename ||
    null;

  if (typeof p === "string") return p;
  return null;
}

function isJsonPath(p) {
  return typeof p === "string" && p.toLowerCase().endsWith(".json");
}

function looksLikeRetellFlow(filePath) {
  try {
    const raw = readFileSync(filePath, "utf8");
    const snippet = raw.slice(0, 4096);
    return snippet.includes('"start_node_id"') && snippet.includes('"nodes"');
  } catch {
    return false;
  }
}

function fmt(items, max = 8) {
  return items
    .slice(0, max)
    .map((x) => `- ${x.message}`)
    .join("\n");
}

const raw = await readStdin();
let input;
try {
  input = JSON.parse(raw || "{}");
} catch {
  process.exit(0);
}

const filePath = getFilePath(input);
if (!isJsonPath(filePath)) process.exit(0);

try {
  await stat(filePath);
} catch {
  process.exit(0);
}

if (!looksLikeRetellFlow(filePath)) process.exit(0);

const lint = await lintFile(filePath);

if (!lint.ok) {
  const reason = [
    `Retell FlowKit: structural errors in ${filePath}`,
    fmt(lint.errors),
    lint.warnings.length ? "\nWarnings:\n" + fmt(lint.warnings) : ""
  ].filter(Boolean).join("\n");

  process.stdout.write(
    JSON.stringify(
      {
        decision: "block",
        reason
      },
      null,
      2
    )
  );
  process.exit(0);
}

const doApi = process.env.RETELL_FLOWKIT_API_VALIDATE === "1";
if (!doApi) process.exit(0);

const api = await apiValidateFile(filePath);
if (!api.ok) {
  const reason = [
    `Retell FlowKit: Retell API rejected ${filePath}`,
    api.error ? `- ${api.error}` : `- status: ${api.status}`,
    api.body ? `- body: ${JSON.stringify(api.body).slice(0, 2000)}` : ""
  ].filter(Boolean).join("\n");

  process.stdout.write(
    JSON.stringify(
      {
        decision: "block",
        reason
      },
      null,
      2
    )
  );
  process.exit(0);
}

process.exit(0);

