import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

function parseEnv(text) {
  const out = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    let val = trimmed.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key) out[key] = val;
  }
  return out;
}

function tryLoad(filePath) {
  try {
    if (!fs.existsSync(filePath)) return;
    const text = fs.readFileSync(filePath, "utf8");
    const kv = parseEnv(text);
    for (const [k, v] of Object.entries(kv)) {
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch (e) {
    console.warn(`retell-flowkit: could not load ${filePath}: ${e.message || e}`);
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pluginRoot = path.resolve(__dirname, "..");

tryLoad(path.join(process.cwd(), ".env"));
tryLoad(path.join(pluginRoot, ".env"));
tryLoad(path.join(os.homedir(), ".claude", "retell-flowkit.env"));

