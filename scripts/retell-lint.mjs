import { readFile } from "node:fs/promises";

function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function push(arr, msg, meta = {}) {
  arr.push({ message: msg, ...meta });
}

function deepCollectEdges(node, fromId) {
  const edges = [];
  const stack = [{ v: node, path: [] }];

  while (stack.length) {
    const { v, path } = stack.pop();

    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) stack.push({ v: v[i], path: path.concat([i]) });
      continue;
    }

    if (isObject(v)) {
      if (typeof v.destination_node_id === "string") {
        edges.push({
          from: fromId,
          to: v.destination_node_id,
          at: path.join(".")
        });
      }
      if (typeof v.next_node_id === "string") {
        edges.push({
          from: fromId,
          to: v.next_node_id,
          at: path.concat(["next_node_id"]).join(".")
        });
      }
      for (const [k, child] of Object.entries(v)) {
        stack.push({ v: child, path: path.concat([k]) });
      }
    }
  }

  return edges;
}

function findCycles(adjacency, start) {
  const visited = new Set();
  const inStack = new Set();
  const parent = new Map();
  const cycles = [];

  function dfs(u) {
    visited.add(u);
    inStack.add(u);

    const nexts = adjacency.get(u) || [];
    for (const v of nexts) {
      if (!visited.has(v)) {
        parent.set(v, u);
        dfs(v);
      } else if (inStack.has(v)) {
        const cycle = [v];
        let cur = u;
        while (cur && cur !== v) {
          cycle.push(cur);
          cur = parent.get(cur);
        }
        cycle.push(v);
        cycle.reverse();
        cycles.push(cycle);
      }
    }

    inStack.delete(u);
  }

  if (start && adjacency.has(start)) dfs(start);

  for (const k of adjacency.keys()) {
    if (!visited.has(k)) dfs(k);
  }

  return cycles;
}

export function lintFlowObject(obj, options = {}) {
  const errors = [];
  const warnings = [];
  const strictCycles = options.strictCycles ?? true;

  if (!isObject(obj)) {
    push(errors, "Root must be a JSON object.");
    return { ok: false, errors, warnings, stats: {} };
  }

  const nodes = obj.nodes;
  const startNodeId = obj.start_node_id;

  if (!Array.isArray(nodes)) push(errors, 'Missing or invalid "nodes" array.');
  if (typeof startNodeId !== "string" || !startNodeId.trim()) {
    push(errors, 'Missing or invalid "start_node_id" (expected non-empty string).');
  }

  if (!Array.isArray(nodes)) {
    return { ok: false, errors, warnings, stats: {} };
  }

  const byId = new Map();
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!isObject(n)) {
      push(errors, `nodes[${i}] must be an object.`);
      continue;
    }
    if (typeof n.id !== "string" || !n.id.trim()) {
      push(errors, `nodes[${i}] missing valid "id" string.`);
      continue;
    }
    if (byId.has(n.id)) {
      push(errors, `Duplicate node id "${n.id}".`);
      continue;
    }
    byId.set(n.id, n);
  }

  if (typeof startNodeId === "string" && startNodeId.trim() && !byId.has(startNodeId)) {
    push(errors, `start_node_id "${startNodeId}" does not match any node id.`);
  }

  const adjacency = new Map();
  const allEdges = [];

  for (const [id, node] of byId.entries()) {
    const edges = deepCollectEdges(node, id);
    allEdges.push(...edges);
    for (const e of edges) {
      if (!adjacency.has(id)) adjacency.set(id, []);
      adjacency.get(id).push(e.to);
    }
    if (!edges.length) {
      const t = typeof node.type === "string" ? node.type.toLowerCase() : "";
      if (t !== "end" && t !== "terminal") {
        push(warnings, `Node "${id}" has no outgoing transitions detected.`);
      }
    }
  }

  for (const e of allEdges) {
    if (!byId.has(e.to)) {
      push(errors, `Edge references missing destination node "${e.to}" (from "${e.from}" at "${e.at}").`);
    }
    if (e.from === e.to) {
      push(warnings, `Self-loop detected at node "${e.from}".`);
    }
  }

  if (typeof startNodeId === "string" && byId.has(startNodeId)) {
    const reachable = new Set();
    const queue = [startNodeId];
    reachable.add(startNodeId);

    while (queue.length) {
      const cur = queue.shift();
      const nexts = adjacency.get(cur) || [];
      for (const nx of nexts) {
        if (byId.has(nx) && !reachable.has(nx)) {
          reachable.add(nx);
          queue.push(nx);
        }
      }
    }

    for (const id of byId.keys()) {
      if (!reachable.has(id)) push(warnings, `Unreachable node "${id}" (not reachable from start_node_id).`);
    }
  }

  const cycles = findCycles(adjacency, typeof startNodeId === "string" ? startNodeId : null);
  if (cycles.length) {
    const rendered = cycles.slice(0, 5).map((c) => {
      const path = c.join(" -> ");
      const lastEdge = c.length >= 2 ? `To break this cycle, remove the transition from "${c[c.length - 2]}" to "${c[c.length - 1]}".` : "";
      return `${path}${lastEdge ? `  ${lastEdge}` : ""}`;
    });
    const msg =
      rendered.length === 1
        ? `Cycle detected: ${rendered[0]}`
        : `Cycles detected:\n- ${rendered.join("\n- ")}`;
    if (strictCycles) push(errors, msg);
    else push(warnings, msg);
  }

  const ok = errors.length === 0;
  return {
    ok,
    errors,
    warnings,
    stats: { nodeCount: byId.size, edgeCount: allEdges.length, cycleCount: cycles.length }
  };
}

export async function lintFile(path, options = {}) {
  let raw;
  try {
    raw = await readFile(path, "utf8");
  } catch (e) {
    return {
      ok: false,
      errors: [{ message: `Could not read file "${path}": ${String(e.message || e)}` }],
      warnings: [],
      stats: {}
    };
  }

  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    return {
      ok: false,
      errors: [{ message: `Invalid JSON: ${String(e.message || e)}` }],
      warnings: [],
      stats: {}
    };
  }

  const strictCycles = process.env.RETELL_FLOWKIT_STRICT_CYCLES
    ? process.env.RETELL_FLOWKIT_STRICT_CYCLES !== "0"
    : true;

  return lintFlowObject(obj, { ...options, strictCycles });
}

