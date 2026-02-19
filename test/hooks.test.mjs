import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptsDir = path.join(__dirname, "..", "scripts");
const fixturesDir = path.join(__dirname, "fixtures");

/**
 * Run a hook script with the given JSON input on stdin.
 * Returns { exitCode, stdout, stderr }.
 */
function runHook(script, input, env = {}) {
  return new Promise((resolve) => {
    const child = spawn("node", [path.join(scriptsDir, script)], {
      cwd: path.join(__dirname, ".."),
      env: { ...process.env, ...env },
      stdio: ["pipe", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d.toString(); });
    child.stderr.on("data", (d) => { stderr += d.toString(); });

    child.stdin.write(JSON.stringify(input));
    child.stdin.end();

    child.on("close", (exitCode) => {
      resolve({ exitCode, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

// --- PostToolUse hook tests ---

describe("PostToolUse hook (retell-posttooluse.mjs)", () => {
  it("exits silently for non-JSON file", async () => {
    const result = await runHook("retell-posttooluse.mjs", {
      tool_input: { file_path: "/tmp/readme.md" }
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "");
  });

  it("exits silently for non-Retell JSON file (package.json)", async () => {
    // package.json exists in the project root and doesn't have start_node_id
    const result = await runHook("retell-posttooluse.mjs", {
      tool_input: { file_path: path.join(__dirname, "..", "package.json") }
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "");
  });

  it("passes for valid Retell flow file", async () => {
    const result = await runHook("retell-posttooluse.mjs", {
      tool_input: { file_path: path.join(fixturesDir, "valid-simple.json") }
    }, { RETELL_FLOWKIT_API_VALIDATE: "0" });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "");
  });

  it("blocks on broken Retell flow file", async () => {
    const result = await runHook("retell-posttooluse.mjs", {
      tool_input: { file_path: path.join(fixturesDir, "broken-destination.json") }
    });
    assert.equal(result.exitCode, 0);
    const output = JSON.parse(result.stdout);
    assert.equal(output.decision, "block");
    assert.ok(output.reason.includes("does_not_exist"));
  });

  it("blocks on cycle in strict mode", async () => {
    const result = await runHook("retell-posttooluse.mjs", {
      tool_input: { file_path: path.join(fixturesDir, "cycle-3-node.json") }
    }, { RETELL_FLOWKIT_STRICT_CYCLES: "1" });
    assert.equal(result.exitCode, 0);
    const output = JSON.parse(result.stdout);
    assert.equal(output.decision, "block");
    assert.ok(output.reason.includes("Cycle"));
  });

  it("exits silently for non-existent file", async () => {
    const result = await runHook("retell-posttooluse.mjs", {
      tool_input: { file_path: "/tmp/nonexistent-retell-flow.json" }
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "");
  });

  it("exits silently for invalid stdin", async () => {
    const child = spawn("node", [path.join(scriptsDir, "retell-posttooluse.mjs")], {
      stdio: ["pipe", "pipe", "pipe"]
    });
    let stdout = "";
    child.stdout.on("data", (d) => { stdout += d.toString(); });
    child.stdin.write("not json");
    child.stdin.end();
    const code = await new Promise(r => child.on("close", r));
    assert.equal(code, 0);
    assert.equal(stdout.trim(), "");
  });
});

// --- UserPromptSubmit hook tests ---

describe("UserPromptSubmit hook (retell-userprompt.mjs)", () => {
  it("exits silently for non-Retell prompt", async () => {
    const result = await runHook("retell-userprompt.mjs", {
      prompt: "Write a Python function that sorts a list"
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "");
  });

  it("injects contract for prompt mentioning retell", async () => {
    const result = await runHook("retell-userprompt.mjs", {
      prompt: "Create a Retell conversation flow for appointment booking"
    });
    assert.equal(result.exitCode, 0);
    const output = JSON.parse(result.stdout);
    assert.ok(output.hookSpecificOutput);
    assert.ok(output.hookSpecificOutput.additionalContext.includes("RETELL FLOW CONTRACT"));
    assert.ok(output.hookSpecificOutput.additionalContext.includes("referential integrity"));
  });

  it("injects contract for prompt mentioning voice agent", async () => {
    const result = await runHook("retell-userprompt.mjs", {
      prompt: "Build a voice agent that handles customer support"
    });
    assert.equal(result.exitCode, 0);
    const output = JSON.parse(result.stdout);
    assert.ok(output.hookSpecificOutput.additionalContext.includes("RETELL FLOW CONTRACT"));
  });

  it("does NOT trigger on 'workflow' keyword (narrowed)", async () => {
    const result = await runHook("retell-userprompt.mjs", {
      prompt: "Set up a GitHub Actions workflow for CI"
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "");
  });

  it("does NOT trigger on '.json' keyword (narrowed)", async () => {
    const result = await runHook("retell-userprompt.mjs", {
      prompt: "Edit the tsconfig.json file"
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "");
  });

  it("triggers on 'conversation flow'", async () => {
    const result = await runHook("retell-userprompt.mjs", {
      prompt: "Fix the conversation flow so it handles timeouts"
    });
    assert.equal(result.exitCode, 0);
    const output = JSON.parse(result.stdout);
    assert.ok(output.hookSpecificOutput);
  });
});
