---
title: "Status & Roadmap"
description:
  Current SolverForge release, published package status, completed runtime
  surface, and roadmap.
weight: 2
---

# Status & Roadmap

## Current Status

| Choose | Release | Start with |
| --- | --- | --- |
| Rust | `solverforge 0.32.2` | [Model your decisions](/docs/solverforge/modeling/) |
| CLI | `solverforge-cli 4.4.0` | [Generate a project](/docs/solverforge-cli/getting-started/) |
| Python | `solverforge-py 0.8.2` | [Solve with Python classes](/docs/solverforge-python/getting-started/) |
| UI | `solverforge-ui 0.9.1` | [Build a planning screen](/docs/solverforge-ui/design-a-planning-screen/) |
| Maps | `solverforge-maps 2.5.0` | [Route on a road network](/docs/solverforge-maps/) |

[Inspect a plan in Studio](/docs/solverforge-studio/) · [Explore nine applications](/use-cases/) · [Check release records](#release-records) · [Roadmap](#roadmap)

## Completed Runtime Surface

Follow a solve from [constraints](/docs/solverforge/constraints/) through [search phases](/docs/solverforge/solver/phases/) to [score analysis](/docs/solverforge/constraints/score-analysis/). The [architecture guide](/docs/architecture/) explains how the pieces fit together.

## Python Package

Check [supported models](/docs/solverforge-python/modeling/), [selectors](/docs/solverforge-python/selectors/) and [errors and interrupts](/docs/solverforge-python/errors-and-interrupts/) before porting Rust code.

## Runtime Notes

An invalid `best_score_limit` fails the solve. [Check the limit against your score type](/docs/solverforge/solver/termination/#omitted-phases-require-an-effective-limit) or use [a time budget](/docs/solverforge/solver/settings/). For a running job, see [pause and resume](/docs/solverforge/solver/solver-manager/).

## Roadmap

### Native Solver Complete

The Rust-native constraint solver, derive macros, SERIO scoring engine,
retained runtime lifecycle, and stock configuration surface are in place.

### Rust API Refinement

Current work focuses on tightening public API contracts, making scoring and
runtime paths easier to explain, and keeping source, docs, examples, and CLI
scaffolds aligned as releases move.

### Python Package

`solverforge-py 0.8.2` is the current tagged SolverForge Python source line for
CPython 3.14. It compiles explicit Python model metadata into the
`solverforge 0.32.2` runtime, applies every configured termination criterion
with no implicit time limit, follows the core's measured `"auto"` parallel
evaluation policy, selects the constraint provider by name, reports the
resolved phase plan in detailed retained telemetry, and keeps shared
`solverforge-ui 0.9.1` assets. The 0.7.x line moved retained telemetry from the
single `phase` dictionary to the ordered `phases` list. The automatic release workflow
publishes the source distribution and CPython 3.14 wheels to PyPI for every
tagged patch. `0.6.6` (2026-08-11) enforces each row's imported candidate set
as the hard domain for every native scalar mutation and adds
`same_value_conflict_field` for static assignment conflict graphs; the
0.6.7–0.6.10 patches carry the SolverForge `0.19.7` construction and telemetry
behavior, and the 0.6.11–0.6.15 patches retarget to the `0.21.0`, `0.21.3`, and
`0.22.0` registry bases. Its source archive
contains only the package metadata and Python/Rust build inputs; repository
tests, examples, guidance, and tooling remain source-checkout assets.

### Additional Language Bindings

Other language bindings remain future-facing. The Rust core remains the source
of truth for solver behavior, while Python is the first published dynamic
binding.

## Try It Today

- Start with [solverforge-cli Getting Started](/docs/solverforge-cli/getting-started/)
  for the generic app shell.
- Use [SolverForge Python](/docs/solverforge-python/) when you want to define
  models with Python classes, decorators, and callbacks while using the native
  SolverForge engine.
- Continue with the worked use-case bundle:
  [Hospital](/docs/getting-started/solverforge-hospital-use-case/),
  [Lessons](/docs/getting-started/solverforge-lessons-use-case/),
  [Deliveries](/docs/getting-started/solverforge-deliveries-use-case/), or
  [FSR](/docs/getting-started/solverforge-fsr-use-case/).
- Use [Constraint Node Sharing](/docs/solverforge/constraints/node-sharing/)
  when a constraint function reuses the same grouped stream across several
  named terminal constraints.
- Use [Projected Scoring Rows](/docs/solverforge/constraints/projected-scoring-rows/)
  when scoring needs retained rows derived from source entities, joined pairs,
  or oriented relationships between projected rows.

## Release records

<details markdown="1">
<summary>Package versions, build checks and source revisions</summary>

| Component     | Status              | Description |
| ------------- | ------------------- | ----------- |
| **Rust Core** | Published; CI and release passed | Native Rust constraint solver published as `solverforge 0.32.2`: every termination criterion applied with no hidden time limit, measured automatic parallel evaluation, seeded and checked assert modes, framework partitioned search, validated configuration, replica directors built by `ScoreDirector::with_replicas`, late acceptance that keeps its history across soft-level improvements, pluggable CVRP route metrics, bounded Clarke-Wright savings, list element groups, contiguous list ruin and nearby-list recreate, required assignments placed by an incrementally scored cursor, cascading list shadows across owners, constraint matches with planning ids, and a measured default search policy; Rust `1.95` |
| **CLI Scaffold** | Published; CI and release passed | `solverforge-cli 4.4.0` targets `solverforge 0.32.2`, web `solverforge-ui 0.9.1` + `solverforge-maps 2.3.3`, MCP `rmcp 3.9.0`; constraints declared in `src/constraints/mod.rs` and assembled in `src/constraints/assemble.rs`; domain semantics declared in `solverforge.app.toml` |
| **Python** | Published; CI and release passed | `solverforge-py 0.8.2` compiles dynamic CPython 3.14 models into the `solverforge 0.32.2` runtime with `solverforge-ui 0.9.1`; PyPI publishes `solverforge 0.8.2` |
| **Worked Use Cases** | Released; tag Space syncs passed | `solverforge-hospital@3.0.8`, `solverforge-lessons@3.0.8`, `solverforge-deliveries@3.0.9`, `solverforge-fsr@3.0.9`, plus the repository-only `solverforge-furnace@4.0.5`, `solverforge-orders@0.3.7`, `solverforge-fleet@0.2.7`, `solverforge-flightcrew@0.3.8`, and `solverforge-ev@0.1.2`; all nine target `solverforge 0.32.2` and `solverforge-ui 0.9.1` |
| **UI** | Published | `solverforge-ui 0.9.1` exposes framework-neutral embedded assets; `solverforge-cli 4.4.0` scaffolds it directly |
| **Maps** | Published | `solverforge-maps 2.5.0` builds car-legal road graphs and bicycle and foot networks, reports street names on routes, snaps itinerary stops by access direction, slows chosen roads for busy periods, and identifies its client to Overpass |

SolverForge is a **production-ready constraint solver** written in Rust. This
documentation tracks the `solverforge 0.32.2` release and keeps core,
CLI scaffold targets, UI assets, maps, and Python bindings separate.
`cargo add solverforge` installs 0.32.2, and docs.rs serves the 0.32.2 API.
Rust `1.95` remains the workspace floor.

`v0.32.2` points to `e34828933d40a913afe2949fb914de24bab78e79`. Its
[CI run](https://github.com/SolverForge/solverforge/actions/runs/48472946324)
passed, and its [Release workflow](https://github.com/SolverForge/solverforge/actions/runs/48472949373)
re-ran CI on Linux, macOS, and Windows with the Miri, MSRV, docs, and package
jobs, verified the release, published all nine crates to crates.io, and
created the GitHub Release. Required assignment construction keeps a row
required once it has read as required, so construction ends again (0.32.2).
List ruin-and-recreate tries the lists near the
removed elements, list moves run without undo journals, local search skips
trials that only reverse whole lists or rebuild ruined lists unchanged, and
custom savings hooks can share feasibility by metric class (0.32.1). The
scoring engine filters join rows before retaining them, stores each retained
key once, and lends load-balance results to the scorer (0.32.0). The 0.31 line moves and constructs list element
groups as units, computes joint cascading groups together, rescores only the
list-shadow rows a move changes, completes fixed fleets after Clarke-Wright,
picks the default search effort, family weights, and construction budget
from benchmark runs, parses `BendableScore` (0.31.3), and adds contiguous list
ruin and `SolverScope::remaining_time` while lending selector state to moves
instead of copying it (0.31.4), and places required assignments one
incrementally scored move at a time, in a direct pass and then an augmenting
pass, with the optional pass's exact share of the time limit (0.31.5). Constraint matches name each entity by its planning id
(0.29.0), describe it without a copy (0.28.0), and cascading list shadows
follow dependencies across owners (0.30.0). See the
[0.32.x release note](/blog/releases/2026/12/02/solverforge-0-32-x/) for the
upgrade checklist; the
[0.30.x](/blog/releases/2026/11/15/solverforge-0-30-x/),
[0.29.x](/blog/releases/2026/11/14/solverforge-0-29-x/), and
[0.28.x](/blog/releases/2026/11/14/solverforge-0-28-x/) release notes cover the
lines since 0.27.0.

The independently published CLI line is `solverforge-cli 4.4.0`. Fresh
scaffolds target `solverforge 0.32.2`, with `solverforge-ui 0.9.1` and
`solverforge-maps 2.3.3` for the web shell and `rmcp 3.9.0` for the MCP shell.
A generated project declares its constraint modules in
`src/constraints/mod.rs` and assembles them in `src/constraints/assemble.rs`;
every `mod.rs` and `lib.rs` holds only declarations, which `check` enforces,
and `check` loads `solver.toml` with the runtime's own configuration parser.
A fresh scaffold solves its empty plan through the runtime's default pipeline,
generated code is rustfmt-clean, `--field` types are imported, and `check`
states that it does not compile the project. Generated constraint skeletons
still panic until their placeholders are replaced, and generated telemetry
carries the resolved phase plan once a solve ends. `generate score` accepts
`BendableScore<H, S>`. `generate semantics` declares where a collection's
records are, when they happen, and which constraint makes one late, in
`solverforge.app.toml`, and `check` validates it; `generate fact` and
`generate entity` refuse float fields. The 4.4.0
[Publish](https://github.com/SolverForge/solverforge-cli/actions/runs/50897074751)
and [Release](https://github.com/SolverForge/solverforge-cli/actions/runs/50897074782)
workflows and the exact-commit
[CI run](https://github.com/SolverForge/solverforge-cli/actions/runs/50897069693)
on Linux, macOS, Windows, and integration tests passed at
`8f0542d0b4c875a2dbb013d8d3baec7734f1ea25`. See the
[4.4.x CLI release note](/blog/releases/2026/12/21/solverforge-cli-4-4-x/).
Apps scaffolded by earlier releases pin older cores (`0.32.1` from 4.3.0, `0.31.2` from 4.2.x, `0.31.1` from 4.1.0, `0.26.1` from
4.0.4, `0.26.0` from 4.0.2 and 4.0.3, `0.25.1` from 4.0.0 and 4.0.1, `0.25.0` from 3.9.0,
`0.24.0` from 3.8.x, `0.23.0` from 3.7.x, `0.22.0` from 3.6.0) and keep
constraint assembly in `src/constraints/mod.rs` until moved, and an app moves
to a newer core line only when deliberately upgraded and validated.

The worked-use-case bundle ships nine apps on `solverforge 0.32.2` and
`solverforge-ui 0.9.1`, in the CLI 4 constraint layout:
`solverforge-hospital@3.0.8`, `solverforge-lessons@3.0.8`,
`solverforge-deliveries@3.0.9`, `solverforge-fsr@3.0.9`,
`solverforge-furnace@4.0.5`, `solverforge-orders@0.3.7`,
`solverforge-fleet@0.2.7`, `solverforge-flightcrew@0.3.8`, and
`solverforge-ev@0.1.2`. Furnace reports snake_case constraint ids. The four
Space-backed apps' release-tag sync workflows succeeded. Bundle CI passed at
the final app tag, `solverforge-orders@0.3.7`
([run 48478025453](https://github.com/SolverForge/solverforge-usecases/actions/runs/48478025453)); see the
[use-case release note](/blog/releases/2026/11/03/solverforge-usecases-3-0/#december-10-releases-solverforge-0322).
Furnace, Orders, Fleet, Flight crew and EV are repository-only. See the
[use-case 3.0 release note](/blog/releases/2026/11/03/solverforge-usecases-3-0/).

SolverForge Python has a tagged `solverforge-py 0.8.2` source line for CPython
3.14, compiled onto the `solverforge 0.32.2` runtime with embedded
`solverforge-ui 0.9.1` assets; PyPI serves `solverforge 0.8.2`. Python's
exact-tag [CI](https://github.com/SolverForge/solverforge-py/actions/runs/48477072563)
and [release/PyPI publication](https://github.com/SolverForge/solverforge-py/actions/runs/48477076344)
passed at `10c1cdd58e43d24c6cff53edb719bb976fa18667`. The `0.8.0` number was
tagged but never published: its release run could not build the macOS wheel.
See the [0.8.x Python release note](/blog/releases/2026/11/20/solverforge-python-0-8-x/).
The current UI line is `solverforge-ui 0.9.1`, and the current maps line is
`solverforge-maps 2.5.0`; both SolverForge agent skills live in the
`solverforge-cli` repository.

- **Core runtime line**: these manuals describe `solverforge 0.32.2`, with
  Rust `1.95`. The
  published `solverforge-cli 4.4.0` package targets `solverforge 0.32.2` for
  fresh scaffolds, whose caret requirement resolves to 0.32.2; apps scaffolded by earlier releases pin older cores
  (`0.32.1` from 4.3.0, `0.31.2` from 4.2.x, `0.31.1` from 4.1.0, `0.26.1` from 4.0.4, `0.26.0` from 4.0.2 and 4.0.3, `0.25.1` from 4.0.0 and 4.0.1, `0.25.0` from 3.9.0, `0.24.0` from 3.8.x, `0.23.0` from 3.7.x, `0.22.0` from 3.6.0, `0.19.7` from 3.3.x),
  and an app should
  move to a newer core line only when that app is deliberately upgraded and
  validated.

</details>

## How You Can Help

- [Follow the getting started guides](/docs/getting-started/) and share
  feedback.
- [Open an issue](https://github.com/solverforge/solverforge/issues) for bugs
  or unclear docs.
- Star the [GitHub repo](https://github.com/solverforge/solverforge) and share
  real planning use cases.
