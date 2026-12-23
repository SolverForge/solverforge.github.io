---
title: MCP Shell
description: >
  Scaffold an MCP server shell that exposes the retained solver lifecycle as
  schema-typed tools, and connect an MCP-capable agent to it.
weight: 9
---

# MCP Shell

`solverforge new --shell mcp` produces a planning application whose delivery
surface is a Model Context Protocol server. It shares the same generated core
(`domain/`, `constraints/`, `solver/`, `data/`, and the DTO contract) as the
web, API, and CLI shells, so generator commands mutate it identically.

The generated MCP server uses `rmcp 3.9.0` and names its server metadata
`ServerConfig`. Its stateless HTTP transport does not use legacy sessions,
and the generated server makes no sampling, elicitation, or roots requests
to clients. Task-capable and legacy clients use the same retained solver
lifecycle through the tools below.

## Scaffold And Run

```bash
solverforge new agent-scheduler --shell mcp
cd agent-scheduler
solverforge generate fact resource
solverforge generate entity task
solverforge generate variable resource_idx --entity Task --kind scalar --range resources
solverforge generate data
cargo run --release              # stdio MCP server
cargo run --release -- --http    # Streamable HTTP on http://127.0.0.1:7860/mcp
solverforge connect              # client configs for opencode, Claude Code, Claude Desktop, Cursor, VS Code
```

The server speaks stdio by default. With `--http` it serves stateless
Streamable HTTP at `/mcp`. HTTP binds the loopback interface unless `--host`
selects a concrete IP address; wildcard binds (`0.0.0.0` and `::`) are rejected
so `rmcp` Host validation remains active. The HTTP transport is
unauthenticated and has no per-caller isolation: every connection shares one
solver and task store, so a non-loopback `--host` lets anyone who can reach the
port start solves and inspect, cancel, or delete jobs. Host validation only
rejects DNS-rebinding headers. Leave `--host` on loopback unless the network is
trusted, or put an authenticating proxy in front; stdio has no such exposure.
One solver service and one task store are shared by every request, so jobs and
tasks survive individual negotiations.

## Tool Surface

The retained solver job lifecycle is exposed as annotated, schema-typed tools:

| Tool | Purpose |
| ---- | ------- |
| `list_demo_data` | List available demo dataset identifiers |
| `get_demo_data` | Load one demo dataset |
| `solve` | Start a solve |
| `get_status` | Read the retained job status |
| `get_best_solution` | Read the best solution snapshot |
| `analyze_solution` | Analyze a snapshot revision |
| `get_telemetry` | Read compact retained telemetry |
| `get_candidate_trace` | Fetch the bounded candidate-pull publication after enabling `[candidate_trace]` |
| `pause` | Request a pause |
| `resume` | Resume a paused job |
| `cancel` | Cancel a live or paused job |
| `delete` | Delete a terminal retained job |

For a task-capable client (MCP 2026-07-28), `solve` returns an MCP task handle
with the retained `jobId` in result metadata; every other client receives an
immediate job summary. Either client can drive the lifecycle through the polling
and control tools while the solve runs. MCP tasks have no TTL, so task expiry
cannot orphan an active solve, and task records remain available for the server
process lifetime.

## `solverforge connect`

```text
solverforge connect [OPTIONS]
```

Prints ready-to-paste MCP client configuration for an MCP-shell project: the
stdio command plus the Streamable HTTP URL for opencode, Claude Code,
Claude Desktop, Cursor, VS Code, and other clients.

| Option              | Meaning |
| ------------------- | ------- |
| `--write <TARGET>`  | Write the in-project client config for the target: `vscode`, `cursor`, `claude`, or `opencode` |
| `-p, --port <PORT>` | Port used in the printed Streamable HTTP URL; when omitted, use `PORT`, then `.solverforgerc`, then `7860` |

Write targets and their in-project files:

| Target | Written file |
| ------ | ------------ |
| `vscode` | `.vscode/mcp.json` |
| `cursor` | `.cursor/mcp.json` |
| `claude` | `.mcp.json` |
| `opencode` | `opencode.json` |

`--write` updates only the project's MCP server entry and replaces the config
atomically; JSONC comments in an existing file are preserved. Global client
files (Claude Desktop) are printed with their path instead of being modified.
After writing a config, reload the harness so it rescans its MCP configuration.

```bash
solverforge connect
solverforge connect --write opencode
solverforge connect --write claude
solverforge connect --write cursor
solverforge connect --write vscode
solverforge connect --port 8080
```

## Parallel Evaluation

The MCP shell uses the same app-wide `solver.toml` as the other shells. The
default `"auto"` may evaluate local search on up to four evaluators; run
`solverforge config set move_thread_count.count 4` to fix the count, or set
`move_thread_count = "none"` to keep it sequential, then rebuild the app.
Construction stays sequential and every job shares the process's Rayon
pool. See [Configuration](/docs/solverforge-cli/configuration/#parallel-local-search-evaluation)
for accepted forms and evaluator caps. Parallel workers do not change the
stdio transport contract: stdout is reserved for JSON-RPC.

## Diagnostics And Qualified Jobs

Generated MCP, web, and API apps expose every compact `SolverTelemetry`
aggregate, including applied, not-doable, and rejected moves, hard-score
direction counts, conflict-repair counters, construction counters, one record
per started phase in execution order (`phases`), per-selector and per-move
breakdowns, and the bounded applied-move trace. Run totals and each phase carry
`movesSpeculative`; discarded speculative candidate pulls use the
`discarded_speculative` disposition. `movesGenerated` includes speculative
work, so compare `movesEvaluated` when checking logical work across evaluator
counts. Candidate-pull traces are not copied into ordinary control-plane
payloads; enable `[candidate_trace]` and then fetch the retained diagnostic
publication through `get_candidate_trace` (MCP) or
`GET /jobs/{id}/telemetry` (web/API).

The web/API surface also accepts `POST /jobs/qualified`, which starts the same
retained lifecycle with externally attested SHA-256 schema, instance,
initial-state, core-tree, and loaded-build digests. `POST /jobs` remains the
default entry point.

## See Also

- [Scaffold Commands](/docs/solverforge-cli/scaffold-commands/) - `new` and `server`
- [Agent Skill](/docs/solverforge-cli/agent-skill/) - the bundled modeling skill and its solve smoke test
- [Command Reference](/docs/solverforge-cli/command-reference/) - the full command surface
