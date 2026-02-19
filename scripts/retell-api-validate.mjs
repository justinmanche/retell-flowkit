import "./load-env.mjs";
import { readFile } from "node:fs/promises";

function pickId(obj) {
  if (!obj || typeof obj !== "object") return null;
  return obj.conversation_flow_id || obj.conversationFlowId || obj.id || null;
}

export async function apiValidateFile(path) {
  const apiKey = process.env.RETELL_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      error: "RETELL_API_KEY is not set. Add it to ~/.claude/retell-flowkit.env or set RETELL_FLOWKIT_API_VALIDATE=0 to skip API validation."
    };
  }

  const base = process.env.RETELL_API_BASE_URL || "https://api.retellai.com";

  const raw = await readFile(path, "utf8");
  const flow = JSON.parse(raw);

  const createRes = await fetch(`${base}/create-conversation-flow`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(flow)
  });

  let createBody = null;
  try {
    createBody = await createRes.json();
  } catch {}

  if (!createRes.ok) {
    return {
      ok: false,
      status: createRes.status,
      body: createBody
    };
  }

  const id = pickId(createBody);
  if (!id) {
    return {
      ok: true,
      created: true,
      deleted: false,
      note: "Created flow but could not detect conversation_flow_id in response body.",
      body: createBody
    };
  }

  let deleted = false;
  let deleteStatus = null;
  let deleteWarning = null;
  try {
    const delRes = await fetch(`${base}/delete-conversation-flow/${id}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${apiKey}`
      }
    });
    deleted = delRes.ok;
    deleteStatus = delRes.status;
  } catch (e) {
    deleteWarning = `Cleanup failed: could not delete temporary flow ${id}. Delete it manually in the Retell dashboard. (${e.message || e})`;
    console.warn(`retell-flowkit: ${deleteWarning}`);
  }

  const result = {
    ok: true,
    created: true,
    deleted,
    conversation_flow_id: id,
    delete_status: deleteStatus
  };
  if (deleteWarning) result.warning = deleteWarning;
  return result;
}

