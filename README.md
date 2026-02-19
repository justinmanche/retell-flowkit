# retell-flowkit

A Claude Code plugin for creating, validating, and managing Retell conversation flows directly via the Retell API. It provides automatic contract injection, structural linting, and an MCP server with 9 tools for full Retell flow lifecycle management.

## Table of Contents

- [Quick Start](#quick-start)
- [Installation](#installation)
- [Getting Your Retell API Key](#getting-your-retell-api-key)
- [Configuration](#configuration)
- [Commands](#commands)
- [Agents](#agents)
- [Flow Specification Format](#flow-specification-format)
- [How It Works](#how-it-works)
- [MCP Server](#mcp-server)
- [Manual CLI Usage](#manual-cli-usage)
- [Troubleshooting](#troubleshooting)
- [Project Structure](#project-structure)

## Quick Start

```bash
# 1. Clone the plugin
git clone <repo-url> retell-flowkit

# 2. Install dependencies
cd retell-flowkit && npm install && cd ..

# 3. Set up your Retell API key
echo 'RETELL_API_KEY=your-key-here' > ~/.claude/retell-flowkit.env
chmod 600 ~/.claude/retell-flowkit.env

# 4. Launch Claude Code with the plugin
claude --plugin-dir /path/to/retell-flowkit

# 5. Interactively design a flow (saved as markdown)
/retell-flowkit:generate A dental office receptionist for Sunshine Dental

# 6. Push the generated flow to Retell
/retell-flowkit:push ./flows/sunshine-dental.flow.md

# 7. Or push directly from a description
/retell-flowkit:push A flow that greets the caller, asks for their preferred date and time, confirms the appointment, and ends.

# 8. Fix an existing flow by ID
/retell-flowkit:fix flow_abc123 add a fallback node that transfers to a human agent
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

The API key is **required** for creating, updating, and deploying flows via the API. It also enables read-only tools for listing and fetching flows.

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
| `RETELL_API_KEY` | *(none)* | Your Retell API key. Required for all API operations (create, update, delete, deploy, list, get). |
| `RETELL_API_BASE_URL` | `https://api.retellai.com` | Retell API endpoint. Change only if using a custom or staging environment. |
| `RETELL_FLOWKIT_API_VALIDATE` | `0` | Set to `1` to validate flow JSON against the Retell API after every Write/Edit of a local flow file. Creates a temporary flow and immediately deletes it. |
| `RETELL_FLOWKIT_STRICT_CYCLES` | `1` | Set to `0` to treat cycles as warnings instead of errors. Useful for flows that intentionally loop (e.g., retry patterns). |

## Commands

### `/retell-flowkit:generate`

Interactively design a Retell conversation flow with professional receptionist intelligence. Saves a detailed `.flow.md` markdown specification that you can review, edit, and then push.

```
/retell-flowkit:generate [optional description]
```

**Examples:**
```
/retell-flowkit:generate A dental office receptionist for Sunshine Dental
/retell-flowkit:generate
```

**What happens:**
1. Asks targeted questions about your business (name, industry, routing, hours) — skips what it can infer
2. Applies receptionist domain knowledge for intelligent defaults (greeting, farewell, error recovery, transfer protocols)
3. Designs a complete flow graph with forward progression and explicit end states
4. Saves the specification to `./flows/<business-name>.flow.md`
5. Reports the file path and a summary of the flow structure
6. You review/edit the markdown, then push with `/retell-flowkit:push`

**Industry templates:** Dental, medical, legal, real estate, and general business patterns are built in. The command recognizes your industry from the description and pre-populates a flow skeleton.

**Two-step workflow:**
```
# Step 1: Design interactively
/retell-flowkit:generate A receptionist for Valley Medical Group

# Step 2: Review the markdown, make edits, then push
/retell-flowkit:push ./flows/valley-medical-group.flow.md
```

### `/retell-flowkit:push`

Generate a new Retell conversation flow and push it directly to Retell via API. Accepts either a natural-language description or a `.flow.md` markdown specification file.

```
/retell-flowkit:push <description or path-to-.flow.md>
```

**Examples:**
```
# From natural language
/retell-flowkit:push A customer support flow that asks the reason for calling, routes billing to a billing node, and all others to a general agent.

# From a markdown spec file
/retell-flowkit:push ./flows/sunshine-dental.flow.md
```

**What happens (natural language mode):**
1. Claude proposes a node/edge plan in plain English
2. Validates the flow with `retell_lint_flow`
3. Pushes the flow to Retell with `retell_create_flow`
4. Reports the new `conversation_flow_id`
5. Asks if you want to deploy the flow to a voice agent

**What happens (markdown mode):**
1. Reads the `.flow.md` file and converts each section to Retell flow JSON
2. Validates the flow with `retell_lint_flow`
3. Pushes the flow to Retell with `retell_create_flow`
4. Reports the new `conversation_flow_id`
5. Asks if you want to deploy the flow to a voice agent

### `/retell-flowkit:fix`

Fix an existing Retell conversation flow by fetching it from the API, applying changes, and pushing it back.

```
/retell-flowkit:fix <flow-id> <goal-statement>
```

**Example:**
```
/retell-flowkit:fix flow_abc123 add a language selection node at the start that routes to English or Spanish versions of the flow
```

**What happens:**
1. Fetches the current flow from Retell with `retell_get_flow`
2. Identifies the minimal set of changes to satisfy the goal
3. Validates the modified flow with `retell_lint_flow`
4. Pushes the updated flow with `retell_update_flow`
5. Summarizes what changed and how it satisfies the goal

## Agents

The plugin provides three specialist agents that Claude Code can delegate to:

### retell-flow-generator

Interactively gathers requirements for a Retell conversation flow and produces a structured `.flow.md` markdown specification. Embeds professional receptionist domain knowledge (greeting protocols, transfer best practices, error recovery patterns, industry-specific templates) and applies intelligent defaults to minimize questions. Used by the `/retell-flowkit:generate` command.

### retell-flow-architect

Designs Retell conversation flow graphs from natural language. Focuses on clean graph structure: unique node IDs, valid transitions, forward progression, explicit end states, and no accidental cycles.

### retell-flow-doctor

Repairs broken Retell conversation flows. Fetches flows from Retell by ID, restores structural integrity (broken references, duplicates, unintended cycles), validates with lint, and pushes fixes back via the API. Uses minimal diffs and iterates until all errors are resolved.

## Flow Specification Format

The `.flow.md` format is a structured markdown document that fully describes a Retell conversation flow. It is produced by `/retell-flowkit:generate` and consumed by `/retell-flowkit:push`.

### Structure

```markdown
---
start_speaker: agent
model:
  type: cascading
  model: gpt-4.1-mini
global_prompt: |
  You are a receptionist for...
variables:
  caller_name: ""
---

# Flow Title

## Greeting (conversation)

> Welcome! How can I help you today?

### Transitions

- when: "Caller wants to schedule"
  -> Schedule Appointment

- when: "Caller has a billing question"
  -> Billing

- else -> Transfer to Front Desk

## Schedule Appointment (conversation)

> I'd be happy to help schedule...

### Transitions

- always -> Goodbye

## Goodbye (end)

> Thank you for calling! Have a great day.

speak_during_execution: true
```

### Key conventions

- **YAML frontmatter** for flow-level settings (`start_speaker`, `model`, `global_prompt`, `variables`)
- **`## Node Name (type)`** for each node — IDs are auto-generated as snake_case from the name
- **Blockquotes (`>`)** for instruction text — prefix with `(static)` for verbatim speech
- **`### Transitions`** with `- when: "condition" -> Target Node` for edges
- **Prompt conditions** use quoted strings; **equation conditions** use operators (`==`, `!=`, `>`, etc.)
- **Special edges**: `always`, `else`, `on_transfer_fail`, `on_success`, `on_failure`, `skip_response`
- **`### Variables`** for `extract_dynamic_variables` nodes
- **`<!-- retell:raw -->`** + fenced JSON for advanced features the markdown syntax cannot express

See `test/fixtures/sample-receptionist.flow.md` for a complete 18-node example.

## How It Works

The plugin uses two hooks to automatically assist with Retell flow work:

### 1. Prompt Detection (UserPromptSubmit Hook)

When you type a prompt that mentions Retell-related terms (`retell`, `conversation flow`, `call flow`, `voice agent`, etc.), the plugin injects a contract into the conversation that reminds Claude to:
- Use MCP tools to work with flows directly via the Retell API
- Build and validate flows in memory, then push via API (not local files)
- Keep JSON strictly valid
- Maintain referential integrity (start_node_id exists, unique node IDs, all destinations exist)
- Avoid accidental cycles
- Always lint before pushing to catch structural errors early

### 2. Automatic Validation (PostToolUse Hook)

After any `Write` or `Edit` operation on a `.json` file that looks like a Retell flow (contains `start_node_id` and `nodes`), the plugin:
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

## MCP Server

The plugin includes an MCP server that gives Claude direct access to the Retell API. This enables the core workflow: creating flows, updating them, listing existing flows, and deploying them to agents — all without leaving Claude Code.

### MCP Tools

**Tier 0 — Always available (no API key required):**

| Tool | Description |
|------|-------------|
| `retell_lint_flow` | Validate a flow JSON object in-memory |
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

# Run the self-test suite
node scripts/retell-cli.mjs self-test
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

Use `retell_check_status` via MCP to diagnose which tiers are active and what's missing.

### Cycles treated as errors

If your flow intentionally uses loops (e.g., retry patterns), set:

```bash
RETELL_FLOWKIT_STRICT_CYCLES=0
```

This downgrades cycle detection from errors to warnings, allowing the operation to proceed.

### Plugin not loading

- Ensure you're using `--plugin-dir` with the correct absolute path
- Restart Claude Code after making changes to plugin files
- Check that `node` is available on your PATH (the hooks run Node.js scripts)
- Run `npm install` in the plugin directory to ensure dependencies are installed

## Project Structure

```
retell-flowkit/
├── .claude-plugin/
│   └── plugin.json          # Plugin metadata (name, version, description)
├── .mcp.json                # MCP server registration
├── agents/
│   ├── retell-flow-architect.md   # Agent: designs flows from natural language
│   ├── retell-flow-doctor.md      # Agent: repairs flows via API
│   └── retell-flow-generator.md   # Agent: interactive flow design with receptionist expertise
├── commands/
│   ├── generate.md          # /retell-flowkit:generate command (interactive design -> .flow.md)
│   ├── push.md              # /retell-flowkit:push command (create + push to API)
│   └── fix.md               # /retell-flowkit:fix command (fetch, fix, push via API)
├── hooks/
│   └── hooks.json           # Hook config (UserPromptSubmit + PostToolUse)
├── mcp/
│   ├── server.mjs           # MCP server entry point
│   ├── auth.mjs             # Credential management
│   ├── http-client.mjs      # Retell API fetch wrapper
│   └── tools/
│       ├── tier0.mjs        # Local lint tools (always available)
│       ├── tier1.mjs        # Read API tools (requires API key)
│       └── tier2.mjs        # Write API tools (requires API key)
├── scripts/
│   ├── load-env.mjs         # Env loader (3 locations)
│   ├── retell-lint.mjs      # Core linting engine
│   ├── retell-api-validate.mjs  # Retell API validation
│   ├── retell-cli.mjs       # CLI entry point (lint, api-validate, self-test)
│   ├── retell-userprompt.mjs    # UserPromptSubmit hook handler
│   └── retell-posttooluse.mjs   # PostToolUse hook handler
├── skills/
│   ├── retell-flow-architect/SKILL.md
│   ├── retell-flow-doctor/SKILL.md
│   └── retell-json-contract/SKILL.md
├── test/
│   ├── lint.test.mjs        # Linter unit tests
│   ├── hooks.test.mjs       # Hook integration tests
│   ├── mcp.test.mjs         # MCP server integration tests
│   └── fixtures/            # Test flow JSON and .flow.md fixtures
├── package.json
└── README.md
```
