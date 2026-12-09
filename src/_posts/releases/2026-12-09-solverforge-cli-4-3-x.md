---
title: "solverforge-cli 4.3.x: Scaffolding SolverForge 0.32 and Bendable Scores"
date: 2026-12-09
draft: false
description: >
  solverforge-cli 4.3.0 moves fresh scaffolds to SolverForge 0.32.1 and lets
  generate score and generate solution use BendableScore.
---

**solverforge-cli 4.3.0 was published on December 9, 2026.**
`solverforge-cli 4.3.0` targets `solverforge 0.32.1`, keeps
`solverforge-ui 0.9.1` and `solverforge-maps 2.3.3` in the web shell and
`rmcp 3.9.0` in the MCP shell, and keeps the 4.0 project layout: constraint
modules declared in `src/constraints/mod.rs` and assembled in
`src/constraints/assemble.rs`.

## What Changed

### Fresh scaffolds target SolverForge 0.32.1

New projects declare `solverforge = { version = "0.32.1", ... }`, and
`solverforge --version` reports
`Scaffold runtime target: SolverForge crate target 0.32.1`. A fresh scaffold
gets the 0.32 scoring engine, which filters join rows before retaining them,
and the 0.32.1 list search. All four shells compile against 0.32.1 with no
template change. `check` and `config set` load `solver.toml` with
`solverforge-config 0.32.1`, so the contiguous list ruin keys
`source_strategy` and `max_source_routes` are accepted. See the
[0.32.x release note](/blog/releases/2026/12/02/solverforge-0-32-x/) for what
the runtime line adds.

### Bendable scores

`generate score` and `generate solution --score` accept
`BendableScore<H, S>` with at least one hard and one soft level, and write it
as `BendableScore<H, S>` whatever spacing you type. Quote it in the shell:

```bash
solverforge generate score 'BendableScore<1, 2>'
```

The command rewrites the solution, every constraint module, and the generated
DTO and service files. Generated weight helpers use `one_hard()` and
`one_soft()`, which set the first hard or soft level, so a bendable project
compiles and solves without edits. Status and analysis report the score in its
text form, for example `[0]hard/[0/0]soft`.

## Published Version Boundaries

| Surface | Version | Role |
| ------- | ------- | ---- |
| CLI | `solverforge-cli 4.3.0` | Fresh scaffolds target `solverforge 0.32.1` |
| Runtime | `solverforge 0.32.1` | Current core release. See the [0.32.x release note](/blog/releases/2026/12/02/solverforge-0-32-x/) |
| Previous CLI line | `solverforge-cli 4.2.2` | Scaffolds `solverforge 0.31.2` with the same project layout; see the [4.1.x and 4.2.x release note](/blog/releases/2026/11/18/solverforge-cli-4-1-4-2-x/) |
| Web UI | `solverforge-ui 0.9.1` | Web shell only |
| Maps | `solverforge-maps 2.3.3` | Web shell only |
| MCP SDK | `rmcp 3.9.0` | MCP shell only |

The `4.3.0` [GitHub Release](https://github.com/SolverForge/solverforge-cli/releases/tag/v4.3.0)
was published at `2026-12-09T04:34:53Z`, and crates.io records the package at
`2026-12-09T04:31:08Z`. Its artifact (SHA-256
`71de0aa907cb5c6bc0ad4ca092456be3e67e7971c1901da93fa5b6bea884c07e`) was built
from the tag commit `125317e6362176210777d7dc7c838450a629f681`, where the
[CI run](https://github.com/SolverForge/solverforge-cli/actions/runs/48224750293)
passed on Linux, macOS, Windows, and integration tests, and the
[Publish](https://github.com/SolverForge/solverforge-cli/actions/runs/48224753813)
and [Release](https://github.com/SolverForge/solverforge-cli/actions/runs/48224753699)
workflows succeeded.

## Patch History

| Version | Date | Notes |
| ------- | ---- | ----- |
| `4.3.0` | 2026-12-09 | Fresh scaffolds target `solverforge 0.32.1`; `generate score` and `generate solution --score` accept `BendableScore<H, S>`. Exact-commit CI passed. |

## Upgrade Checklist

- Install with `cargo install solverforge-cli --version 4.3.0 --locked --force`
  and inspect `solverforge --version`.
- Replace an installed `solverforge-modeling` skill by running
  `./scripts/install-skill` again, with the same `--agent`, `--project`, or
  `--dir` options, from a `solverforge-cli` checkout at `v4.3.0`.
- Upgrading the CLI does not change existing apps. To move an app to the 0.32
  line, change its `solverforge` dependency (and any direct `solverforge-*`
  dependency) and the `[runtime]` lines of `solverforge.app.toml`, then follow
  the [0.32.x upgrade checklist](/blog/releases/2026/12/02/solverforge-0-32-x/#upgrade-checklist).

## Where to read next

- [CLI Getting Started](/docs/solverforge-cli/getting-started/)
- [Generator Commands](/docs/solverforge-cli/generator-commands/)
- [Score Types](/docs/solverforge/constraints/score-types/)
- [4.2.2 to 4.3.0 comparison](https://github.com/SolverForge/solverforge-cli/compare/v4.2.2...v4.3.0)
- [4.3.0 GitHub Release](https://github.com/SolverForge/solverforge-cli/releases/tag/v4.3.0)
