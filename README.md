# retell-flowkit

A Claude Code plugin for reliably generating, validating, and managing Retell conversation flow JSON. It provides automatic contract injection, structural linting, optional API validation, and (planned) an MCP server for direct Retell API access from Claude.

## Table of Contents

- [Quick Start](#quick-start)
- [Installation](#installation)
- [Getting Your Retell API Key](#getting-your-retell-api-key)
- [Configuration](#configuration)
- [Commands](#commands)
- [Agents](#agents)
- [How It Works](#how-it-works)
- [MCP Server (Planned)](#mcp-server-planned)
- [Manual CLI Usage](#manual-cli-usage)
- [Troubleshooting](#troubleshooting)
- [Project Structure](#project-structure)

## Quick Start

```bash
# 1. Clone the plugin
git clone <repo-url> retell-flowkit

# 2. Set up your Retell API key (optional but recommended)
echo 'RETELL_API_KEY=your-key-here' > ~/.claude/retell-flowkit.env

# 3. Launch Claude Code with the plugin
claude --plugin-dir /path/to/retell-flowkit

# 4. Generate a flow
/retell-flowkit:generate appointment-flow.json A flow that greets the caller, asks for their preferred date and time, confirms the appointment, and ends.

# 5. Fix a broken flow
/retell-flowkit:fix appointment-flow.json add a fallback node that transfers to a human agent
```

## Installation

### Dev Mode (recommended while iterating)

Load the plugin directly from its folder. Restart Claude Code after making changes to the plugin.

```bash
claude --plugin-dir /path/to/retell-flowkit
```

### Permanent Installation

Copy or symlink the plugin into your Claude Code plugins directory:

```bash
# Symlink approach (changes to source are reflected immediately)
ln -s /path/to/retell-flowkit ~/.claude/plugins/retell-flowkit
```

## Getting Your Retell API Key

The API key is required for API validation and for the planned MCP server's API tools (list, create, update, delete, deploy flows).

1. Sign in to the [Retell AI Dashboard](https://www.retellai.com/dashboard)
2. Navigate to **Settings** > **API Keys** (or look for the API key section in your dashboard)
3. Click **Create API Key** or copy your existing key
4. The key looks like a long alphanumeric string (e.g., `key_abc123def456...`)

**Important:** This key grants full access to your Retell account. Treat it like a password.

## Configuration

### Where to Store Your API Key

The plugin loads environment variables from three locations, checked in order. Values already set in the environment are never overwritten.

| Location | When to Use |
|----------|-------------|
| `.env` in your current working directory | Per-project overrides |
| `.env` in the plugin root directory | Plugin-level defaults |
| `~/.claude/retell-flowkit.env` | Global user-level config (recommended) |

**Recommended approach:** Create `~/.claude/retell-flowkit.env`:

```bash
mkdir -p ~/.claude
cat > ~/.claude/retell-flowkit.env << 'EOF'
RETELL_API_KEY=your-key-here
EOF
chmod 600 ~/.claude/retell-flowkit.env
```

The `chmod 600` ensures only your user can read the file.

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `RETELL_API_KEY` | *(none)* | Your Retell API key. Required for API validation and MCP API tools. |
| `RETELL_API_BASE_URL` | `https://api.retellai.com` | Retell API endpoint. Change only if using a custom or staging environment. |
| `RETELL_FLOWKIT_API_VALIDATE` | `0` | Set to `1` to validate flow JSON against the Retell API after every Write/Edit. Creates a temporary flow and immediately deletes it. |
| `RETELL_FLOWKIT_STRICT_CYCLES` | `1` | Set to `0` to treat cycles as warnings instead of errors. Useful for flows that intentionally loop (e.g., retry patterns). |

## Commands

### `/retell-flowkit:generate`

Generate a new Retell conversation flow JSON file from a natural-language description.

```
/retell-flowkit:generate <output-file.json> <description>
```

**Example:**
```
/retell-flowkit:generate support-flow.json A customer support flow that asks the reason for calling, routes billing issues to a billing node, technical issues to a tech node, and all others to a general agent. Each path ends with a satisfaction survey before hanging up.
```

**What happens:**
1. Claude proposes a node/edge plan in plain English
2. Writes the JSON file
3. The PostToolUse hook automatically lints the file
4. If lint errors are found, Claude corrects the file and re-validates
5. Claude explains how the file maps to the requested behavior

### `/retell-flowkit:fix`

Fix a broken Retell conversation flow JSON file according to goals you specify.

```
/retell-flowkit:fix <file.json> <goal-statement>
```

**Example:**
```
/retell-flowkit:fix support-flow.json add a language selection node at the start that routes to English or Spanish versions of the flow
```

**What happens:**
1. Claude reads the file
2. Identifies the minimal set of changes to satisfy the goal
3. Applies edits (not full JSON replacement)
4. The PostToolUse hook automatically re-validates
5. Claude summarizes what changed and how it satisfies the goal

## Agents

The plugin provides two specialist agents that Claude Code can delegate to:

### retell-flow-architect

Designs Retell conversation flow graphs from natural language. Focuses on clean graph structure: unique node IDs, valid transitions, forward progression, explicit end states, and no accidental cycles.

### retell-flow-doctor

Repairs broken Retell conversation flow JSON. Restores JSON validity first, then fixes structural issues (broken references, duplicates, unintended cycles). Uses minimal diffs and iterates until all errors are resolved.

## How It Works

The plugin uses two hooks to automatically assist with Retell flow work:

### 1. Prompt Detection (UserPromptSubmit Hook)

When you type a prompt that mentions Retell-related terms (`retell`, `conversation flow`, `call flow`, `voice agent`, etc.), the plugin injects a contract into the conversation that reminds Claude to:
- Keep JSON strictly valid
- Maintain referential integrity (start_node_id exists, unique node IDs, all destinations exist)
- Avoid accidental cycles
- Prefer editing files over pasting full JSON
- Apply minimal diffs and iterate on validation feedback

### 2. Automatic Validation (PostToolUse Hook)

After any `Write` or `Edit` operation on a `.json` file that looks like a Retell flow, the plugin:
1. **Lints the file** — checks JSON validity, node structure, reference integrity, cycle detection, and reachability
2. **Blocks on errors** — if structural errors are found, the operation is blocked with a detailed error report that Claude uses to self-correct
3. **Optional API validation** — if `RETELL_FLOWKIT_API_VALIDATE=1`, the plugin also creates a temporary flow via the Retell API to confirm compatibility, then immediately deletes it

### Validation Rules

The linter checks for:

| Rule | Severity | Description |
|------|----------|-------------|
| Valid JSON object | Error | Root must be a parseable JSON object |
| `nodes` array exists | Error | Must contain a `nodes` array |
| `start_node_id` exists | Error | Must have a non-empty `start_node_id` string |
| Valid node objects | Error | Each node must be an object with a unique `id` string |
| No duplicate IDs | Error | All node IDs must be unique |
| start_node_id in nodes | Error | `start_node_id` must match an actual node |
| Valid destination refs | Error | All `destination_node_id` and `next_node_id` references must point to existing nodes |
| No cycles | Error/Warning | Cycles are errors by default; set `RETELL_FLOWKIT_STRICT_CYCLES=0` for warnings |
| Self-loops | Warning | Detected when a node references itself |
| Unreachable nodes | Warning | Nodes not reachable from `start_node_id` |
| No outgoing transitions | Warning | Non-terminal nodes with no edges (terminal = type "end" or "terminal") |

## MCP Server (Planned)

The plugin will include an MCP server that gives Claude direct access to the Retell API. This enables workflows like listing existing flows, creating flows directly in Retell, updating flows, and deploying them to agents — all without leaving Claude Code.

### Planned MCP Tools

**Tier 0 — Always available (no API key required):**

| Tool | Description |
|------|-------------|
| `retell_lint_flow` | Validate a flow JSON object in-memory (enables lint-before-write) |
| `retell_lint_file` | Validate a flow JSON file on disk |
| `retell_check_status` | Report which tiers are active and guide credential setup |

**Tier 1 — Read-only API (requires `RETELL_API_KEY`):**

| Tool | Description |
|------|-------------|
| `retell_list_flows` | List conversation flows with pagination |
| `retell_get_flow` | Get a specific flow by ID (with optional version number) |

**Tier 2 — Write API (requires `RETELL_API_KEY`):**

| Tool | Description |
|------|-------------|
| `retell_create_flow` | Create a new conversation flow (lints locally before calling API) |
| `retell_update_flow` | Update an existing flow (PATCH semantics — only changed fields sent) |
| `retell_delete_flow` | Delete a flow (requires explicit confirmation) |
| `retell_deploy_flow` | Assign a flow to a voice agent and optionally publish |

### How Tiering Works

When the MCP server starts, it checks for `RETELL_API_KEY`:
- **Key present:** All 9 tools are registered
- **Key absent:** Only Tier-0 tools are registered. `retell_check_status` explains what to do to enable the remaining tools.

This means the plugin always works for local linting, even without an API key.

### Retell API Endpoints Used

| MCP Tool | HTTP Method | Retell Endpoint |
|----------|------------|-----------------|
| `retell_list_flows` | GET | `/list-conversation-flows` |
| `retell_get_flow` | GET | `/get-conversation-flow/{id}` |
| `retell_create_flow` | POST | `/create-conversation-flow` |
| `retell_update_flow` | PATCH | `/update-conversation-flow/{id}` |
| `retell_delete_flow` | DELETE | `/delete-conversation-flow/{id}` |
| `retell_deploy_flow` | PATCH + POST | `/update-agent/{id}` + `/publish-agent/{id}` |

## Manual CLI Usage

You can run linting and API validation outside of Claude Code:

```bash
# Lint a flow file
node scripts/retell-cli.mjs lint my-flow.json

# Validate against the Retell API (requires RETELL_API_KEY)
node scripts/retell-cli.mjs api-validate my-flow.json
```

Both commands output JSON and use exit codes:
- `0` — validation passed
- `1` — validation failed (errors in output)

## Troubleshooting

### "RETELL_API_KEY is not set"

This means the API key wasn't found in any of the three `.env` locations. Check:

1. **File exists:** `ls -la ~/.claude/retell-flowkit.env`
2. **File is readable:** `cat ~/.claude/retell-flowkit.env` should show `RETELL_API_KEY=your-key`
3. **No extra whitespace:** The key should be on its own line with no leading/trailing spaces
4. **Correct format:** Just the key string, not `Bearer your-key` (the plugin adds the `Bearer` prefix automatically)

If you don't need API validation, set `RETELL_FLOWKIT_API_VALIDATE=0` (the default) and the error won't appear.

### Lint errors on non-Retell JSON files

The PostToolUse hook currently fires on all `.json` files. If you see "Missing or invalid 'nodes' array" errors on files like `package.json` or `tsconfig.json`, this is a known issue. The hook only blocks writes that fail Retell structural validation — non-Retell JSON files that don't have a `nodes` array will trigger this.

**Workaround:** This will be fixed in a future update that scopes the hook to only files containing Retell flow structure.

### Cycles treated as errors

If your flow intentionally uses loops (e.g., retry patterns), set:

```bash
RETELL_FLOWKIT_STRICT_CYCLES=0
```

This downgrades cycle detection from errors to warnings, allowing the write to proceed.

### Plugin not loading

- Ensure you're using `--plugin-dir` with the correct absolute path
- Restart Claude Code after making changes to plugin files
- Check that `node` is available on your PATH (the hooks run Node.js scripts)

## Project Structure

```
retell-flowkit/
├── .claude-plugin/
│   └── plugin.json          # Plugin metadata (name, version, description)
├── .mcp.json                # MCP server registration (planned)
├── agents/
│   ├── retell-flow-architect.md   # Agent: designs flows from natural language
│   └── retell-flow-doctor.md      # Agent: repairs broken flows
├── commands/
│   ├── generate.md          # /retell-flowkit:generate command
│   └── fix.md               # /retell-flowkit:fix command
├── hooks/
│   └── hooks.json           # Hook config (UserPromptSubmit + PostToolUse)
├── mcp/                     # MCP server (planned)
│   ├── server.mjs           # Entry point
│   ├── auth.mjs             # Credential management
│   ├── http-client.mjs      # Retell API fetch wrapper
│   └── tools/
│       ├── tier0.mjs        # Local lint tools
│       ├── tier1.mjs        # Read API tools
│       └── tier2.mjs        # Write API tools
├── scripts/
│   ├── load-env.mjs         # Env loader (3 locations)
│   ├── retell-lint.mjs      # Core linting engine
│   ├── retell-api-validate.mjs  # Retell API validation
│   ├── retell-cli.mjs       # CLI entry point (lint, api-validate)
│   ├── retell-userprompt.mjs    # UserPromptSubmit hook handler
│   └── retell-posttooluse.mjs   # PostToolUse hook handler
├── skills/
│   ├── retell-flow-architect/SKILL.md
│   ├── retell-flow-doctor/SKILL.md
│   └── retell-json-contract/SKILL.md
├── package.json
└── README.md
```
