import "./load-env.mjs";
import { fileURLToPath } from "node:url";
import pathMod from "node:path";
import { lintFile, lintFlowObject } from "./retell-lint.mjs";
import { apiValidateFile } from "./retell-api-validate.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = pathMod.dirname(__filename);

const args = process.argv.slice(2);
const cmd = args[0];
const path = args[1];

if (cmd === "self-test") {
  const fixturesDir = pathMod.resolve(__dirname, "..", "test", "fixtures");

  console.log("retell-flowkit self-test\n");

  // Test 1: valid flow
  const goodResult = await lintFile(pathMod.join(fixturesDir, "valid-simple.json"));
  const t1 = goodResult.ok;
  console.log(`  ${t1 ? "PASS" : "FAIL"}: valid flow accepted`);

  // Test 2: broken flow
  const badResult = await lintFile(pathMod.join(fixturesDir, "broken-destination.json"));
  const t2 = !badResult.ok;
  console.log(`  ${t2 ? "PASS" : "FAIL"}: broken flow rejected`);

  // Test 3: in-memory lint
  const memResult = lintFlowObject({
    start_node_id: "a",
    nodes: [{ id: "a", type: "end" }]
  });
  const t3 = memResult.ok;
  console.log(`  ${t3 ? "PASS" : "FAIL"}: in-memory lint works`);

  // Test 4: cycle detection
  const cycleResult = lintFlowObject({
    start_node_id: "a",
    nodes: [
      { id: "a", next_node_id: "b" },
      { id: "b", next_node_id: "a" }
    ]
  }, { strictCycles: true, strictNodeTypes: false });
  const t4 = !cycleResult.ok && cycleResult.errors.some(e => e.message.includes("Cycle"));
  console.log(`  ${t4 ? "PASS" : "FAIL"}: cycle detection works`);

  // Test 5: unknown type rejected in strict mode
  const typeResult = lintFlowObject({
    start_node_id: "a",
    nodes: [{ id: "a", type: "bogus_type" }]
  }, { strictNodeTypes: true });
  const t5 = !typeResult.ok && typeResult.errors.some(e => e.message.includes("unrecognized type"));
  console.log(`  ${t5 ? "PASS" : "FAIL"}: unknown type rejected in strict mode`);

  const allPass = t1 && t2 && t3 && t4 && t5;
  console.log(`\n${allPass ? "All checks passed." : "Some checks FAILED."}`);
  process.exit(allPass ? 0 : 1);
}

if (!cmd || (!path && cmd !== "self-test")) {
  process.stdout.write(
    [
      "Usage:",
      "  node scripts/retell-cli.mjs lint <flow.json>",
      "  node scripts/retell-cli.mjs api-validate <flow.json>",
      "  node scripts/retell-cli.mjs self-test"
    ].join("\n") + "\n"
  );
  process.exit(2);
}

if (cmd === "lint") {
  const res = await lintFile(path);
  process.stdout.write(JSON.stringify(res, null, 2) + "\n");
  process.exit(res.ok ? 0 : 1);
}

if (cmd === "api-validate") {
  const res = await apiValidateFile(path);
  process.stdout.write(JSON.stringify(res, null, 2) + "\n");
  process.exit(res.ok ? 0 : 1);
}

process.stdout.write(`Unknown command: ${cmd}\n`);
process.exit(2);
