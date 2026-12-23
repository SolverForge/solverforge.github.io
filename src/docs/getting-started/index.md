---
title: Getting Started
linkTitle: 'Getting Started'
description: >
  Quickstart guides for building constraint solving applications with
  SolverForge.
categories: [Quickstarts]
tags: [quickstart]
weight: 2
---

<h1>Getting Started</h1>

## Start Here

**Want to see a plan change?** [Follow an extra repair through the depot schedule](/docs/getting-started/maintenance-planning-with-the-agent-skill/). Follow the decisions, the rules and the resulting schedule before installing anything.

Before you build a model, answer four questions:

- **What is fixed?** The depot has 12 buses, four technicians and ten working days.
- **What can change?** Choose a day and a technician for each repair.
- **What makes a plan impossible?** Leaving fewer than ten buses on the road breaks a hard rule.
- **Which legal plan is better?** Prefer fewer days late and a more even workload.

## What do you have?

| What do you want to do? | Start here |
| --- | --- |
| Explore a working app | [Choose a planning problem](/use-cases/), inspect the result and open the source. |
| Inspect a plan on the desktop | [Explore Studio](/use-cases/solverforge-studio/) or open the [Studio manual](/use-cases/solverforge-studio/manual/). [Inspect plan currently fails on Windows](https://github.com/SolverForge/solverforge-studio/issues/29). |
| Describe a problem to Claude Code, Codex or opencode | [Install the Agent Skill](/docs/solverforge-cli/agent-skill/). The CLI generates a Rust project you can edit. |
| Build a new Rust app by hand | [CLI Quickstart](/docs/solverforge-cli/getting-started/). Generate a shell, add a rule and solve. |
| Write Rust without a generator | [Minimal Rust example](/docs/solverforge/#minimal-example) or [add SolverForge to an existing app](/docs/getting-started/add-to-an-existing-app/). |
| Work in Python | [Solve with Python classes](/docs/solverforge-python/getting-started/). No Rust project required. |
| Schedule my own week | [Preview a week in Planner123](/use-cases/planner123/) before writing to your calendar. |
| Solve directly in Hermes with a plugin | [Plan assignments](/use-cases/hermes-planner/) or [route stops](/use-cases/hermes-routing/). |
| Connect a client | [Follow a job over HTTP](/docs/jobs-over-http/) or [use MCP](/docs/solverforge-cli/mcp-shell/). |
| Add just one component | [Routing and matrices](/docs/solverforge-maps/) or [planning views](/docs/solverforge-ui/). |
| Compare solver results | [Read the benchmarks](/benchmarks/) or [run a comparison with Bench](/docs/solverforge-bench/). |

## Build a worked example

Start with a generated project: [Hospital](/docs/getting-started/solverforge-hospital-use-case/) for shifts, [Lessons](/docs/getting-started/solverforge-lessons-use-case/) for rooms and times, [Deliveries](/docs/getting-started/solverforge-deliveries-use-case/) for route insertion, or [FSR](/docs/getting-started/solverforge-fsr-use-case/) for skills, parts and travel.

Build from repository source:

- [Schedule a furnace batch](/docs/getting-started/solverforge-furnace-use-case/)
- [Build a picking route](/docs/getting-started/solverforge-orders-use-case/)
- [Reschedule dock work](/docs/getting-started/solverforge-fleet-use-case/)
- [Assign a flight crew](/docs/getting-started/solverforge-flightcrew-use-case/)
- [Route an electric van](/docs/getting-started/solverforge-ev-use-case/)

## Prerequisites

The steps below are for the Rust CLI path.

- **Rust toolchain**: Rust `1.95` or newer, installed via [rustup.rs](https://rustup.rs/)
- **Cargo**: Included with the Rust toolchain
- Familiarity with Rust basics (structs, traits, closures, derive macros)

## Fastest Path to a Running App

With a coding agent:

```bash
cargo install solverforge-cli --locked
git clone https://github.com/SolverForge/solverforge-cli
cd solverforge-cli
./scripts/install-skill --agent claude     # or: --agent codex, --agent opencode
```

Restart the agent and describe your problem; the
[Agent Skill](/docs/solverforge-cli/agent-skill/#quick-start) page has a prompt
template.

By hand:

```bash
cargo install solverforge-cli --locked
solverforge new my-scheduler
cd my-scheduler
solverforge server
```

Open `http://localhost:7860` to see the generated app shell.

## Shaping the Model After Scaffolding

```bash
solverforge generate fact resource --field category:String --field load:i32
solverforge generate entity task --field label:String --field priority:i32
solverforge generate variable resource_idx --entity Task --kind scalar --range resources --allows-unassigned
solverforge generate data --size large
```

The CLI does not ask you to pick a modeling shape up front. Scalar variables,
list variables, and models that contain both are introduced through generation
after scaffolding. Constraints come next: the
[CLI quickstart](/docs/solverforge-cli/getting-started/#add-constraints)
generates two, replaces their placeholder rules, and solves the result.

## Where to Read More

- [Agent Skill](/docs/solverforge-cli/agent-skill/)
- [Maintenance planning walkthrough](/docs/getting-started/maintenance-planning-with-the-agent-skill/)
- [Use cases showcase](/use-cases/): narrated walkthroughs and annotated screenshots of nine planning apps
- [CLI onboarding guide](/docs/solverforge-cli/getting-started/)
- [SolverForge Hospital Use Case](/docs/getting-started/solverforge-hospital-use-case/)
- [SolverForge Lessons Use Case](/docs/getting-started/solverforge-lessons-use-case/)
- [SolverForge Deliveries Use Case](/docs/getting-started/solverforge-deliveries-use-case/)
- [SolverForge FSR Use Case](/docs/getting-started/solverforge-fsr-use-case/)
- [SolverForge API documentation](https://docs.rs/solverforge)
- [Core GitHub repository](https://github.com/solverforge/solverforge)
