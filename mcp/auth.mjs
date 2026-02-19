import { fileURLToPath } from "node:url";
import path from "node:path";

// Load env from the standard 3 locations before reading credentials.
// Compute plugin root relative to this file (mcp/auth.mjs -> plugin root).
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const scriptsDir = path.resolve(__dirname, "..", "scripts");

// Dynamic import so the side-effect runs with correct __dirname context.
await import(path.join(scriptsDir, "load-env.mjs"));

// --- Credential capture (once, at module load) ---

const apiKey = process.env.RETELL_API_KEY || null;
const baseUrl = process.env.RETELL_API_BASE_URL || "https://api.retellai.com";

/**
 * Returns the credentials captured at startup.
 */
export function loadCredentials() {
  return { apiKey, baseUrl };
}

/**
 * Returns an error object if apiKey is missing, or null if auth is OK.
 */
export function guardAuth() {
  if (!apiKey) {
    return {
      error: "RETELL_API_KEY is not set. Add it to ~/.claude/retell-flowkit.env and restart Claude Code."
    };
  }
  return null;
}

/**
 * Redact bearer tokens and the literal API key from a string
 * so secrets never reach Claude's context.
 */
export function safeError(text) {
  if (typeof text !== "string") return String(text);
  let safe = text.replace(/Bearer\s+[A-Za-z0-9_\-.]+/gi, "Bearer [REDACTED]");
  if (apiKey) {
    safe = safe.replaceAll(apiKey, "[REDACTED]");
  }
  return safe;
}
