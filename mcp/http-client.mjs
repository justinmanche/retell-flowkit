import { safeError } from "./auth.mjs";

/**
 * Thin fetch wrapper for the Retell API.
 * Returns { ok, status, body } on success, { ok: false, error } on failure.
 * All error strings are sanitized to strip credentials.
 */
export async function retellFetch(apiPath, { method = "GET", body, apiKey, baseUrl }) {
  const url = `${baseUrl}${apiPath}`;
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json"
  };

  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body != null ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    return { ok: false, error: safeError(`Network error: ${e.message || e}`) };
  }

  let resBody = null;
  try {
    resBody = await res.json();
  } catch {
    // Some endpoints (e.g. DELETE) may return empty body.
  }

  if (!res.ok) {
    const detail = resBody
      ? safeError(JSON.stringify(resBody).slice(0, 2000))
      : `HTTP ${res.status}`;
    return { ok: false, status: res.status, error: detail };
  }

  return { ok: true, status: res.status, body: resBody };
}
