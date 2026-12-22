---
title: Configuration
description: >
  How solverforge-cli manages solver.toml, solverforge.app.toml, UI metadata,
  demo defaults, and scaffold target versioning.
weight: 4
---

# Configuration

`solverforge-cli` generated projects have two distinct configuration layers:

- `solver.toml` - runtime search strategy and termination
- `solverforge.app.toml` - scaffold metadata and UI contract

They serve different purposes and should be treated differently.

## `solver.toml`: Solver Runtime Configuration

Fresh projects start with a termination limit and no explicit phases:

```toml
[termination]
seconds_spent_limit = 30
```

The rest of the generated file is commented guidance. With no `[[phases]]`
declared, the runtime runs its model-aware default pipeline: construction for
every scalar, scalar-group, and list variable, then local search when the
model has moves to make. The same pipeline completes a fresh project with no
planning variables, so the empty scaffold solves to `COMPLETED`.

Declaring any `[[phases]]` replaces the whole default pipeline. The generated
comments show an explicit first-fit construction phase followed by late
acceptance with an accepted-count forager; an explicit `local_search` phase
that omits `move_selector` is valid only once the model has planning
variables.

The generated app reads this file through the
`solver_toml = "../../solver.toml"` argument of `#[planning_solution]` in
`src/domain/plan.rs`. The runtime does not look for `solver.toml` in the
working directory, so keep that argument when you edit the solution. The file
is compiled into the app: rebuild and restart after changing it. The runtime
rejects unknown keys: a solve started with a misspelled key ends `FAILED` at
once. `solverforge check` and `solverforge config set` load the file with the
runtime's own configuration parser, so they report the same error first.

This is the user-owned search layer. Edit it directly or use the CLI helpers.

`solver.toml` should answer operational search questions:

| Question | Config surface |
| -------- | -------------- |
| How long may the solve run? | `[termination]` or `[phases.termination]` |
| How is the initial solution constructed? | `[[phases]] type = "construction_heuristic"` |
| Which neighborhoods are searched? | `[phases.move_selector]` |
| How are candidates accepted? | `[phases.acceptor]` |
| How many accepted candidates form one step horizon? | `[phases.forager]` |
| Is the run deterministic? | `environment_mode`, `random_seed`, `move_thread_count` |

When selector or phase behavior is the question, read the runtime
[configuration docs](/docs/solverforge/solver/configuration/) and
[moves docs](/docs/solverforge/solver/moves/) rather than guessing key names.

### Show the Current Config

```bash
solverforge config show
```

### Set a Value

```bash
solverforge config set termination.seconds_spent_limit 60
solverforge config set environment_mode reproducible
```

`solverforge config set` uses dotted key paths and parses values as:

- integer when possible
- float when possible
- boolean for `true` and `false`
- string otherwise

That makes it convenient for simple changes, but it does not replace learning
the runtime `solver.toml` model. Use the SolverForge runtime docs when you need
deeper phase and move configuration detail.

### Parallel Local-Search Evaluation

Enable several evaluators with:

```bash
solverforge config set move_thread_count.count 4
solverforge check
```

The equivalent top-level TOML table is:

```toml
[move_thread_count]
count = 4
```

`check` and `config set` accept only `"auto"`, `"none"`, or a table containing
one positive integer `count`; `count = 0` is rejected, as the runtime rejects
it. Omission and `"auto"` use up to four evaluators and run each step
sequentially or in parallel windows, whichever the runtime's measured trial and
coordination costs say is faster, so a small model with cheap moves stays
sequential. `"none"` and count 1 select sequential evaluation. A bare
`move_thread_count = 4` is invalid. To return a table-valued setting to a string
mode, edit the top-level entry directly.

Only local search evaluates candidates in parallel; construction remains
sequential. One coordinator preserves sequential acceptance order, so seeded,
step-bounded runs can be compared at fixed work. Time-bounded runs need not do
the same work, and a higher evaluator count does not promise a better score.
The effective evaluator count is capped by the Rayon pool and by 32. All jobs
in one server process share the pool; set `RAYON_NUM_THREADS` before starting
the app to control its size. Small models can be slower with more evaluators.

The app embeds `solver.toml` at build time and parses it when solving. Rebuild
and restart a running app after changing this setting. It is app-wide, not a
per-job request override, and is not duplicated into `solverforge.app.toml`.

## `solverforge.app.toml`: Scaffold Metadata and UI Contract

Fresh projects also start with an app spec like this:

```toml
[app]
name = "my-scheduler"
starter = "neutral-shell"
shell = "web"
cli_version = "4.4.0"

[runtime]
target = "solverforge 0.32.2"
runtime_source = "crates.io: solverforge 0.32.2"
ui_source = "crates.io: solverforge-ui 0.9.1"

[demo]
default_size = "standard"
available_sizes = ["small", "standard", "large"]

[solution]
name = "Plan"
score = "HardSoftScore"
```

This example shows the published `solverforge-cli 4.4.0` web scaffold.
The CLI writes `target = "solverforge 0.32.2"` and
`runtime_source = "crates.io: solverforge 0.32.2"` in all four shells.
Only the web shell includes `ui_source` for `solverforge-ui 0.9.1`.

Record any later app-owned target changes explicitly in that app's dependency
manifest and `solverforge.app.toml`.

`solverforge.app.toml` is also one of the surfaces `generate score` rewrites:
the CLI keeps `[solution].score` in step with the generated Rust when the score
type changes, and re-renders the demo data when the domain changes.

As you generate facts, entities, variables, constraints, scalar groups, and
conflict repairs, the CLI also keeps these structural arrays in sync:

- `[[facts]]`
- `[[entities]]`
- `[[variables]]`
- `[[constraints]]`
- `[[scalar_groups]]`
- `[[conflict_repairs]]`

### `[semantics]`: What the Records Are

`[semantics.<collection>]` records where a collection's records are, when they
happen, and which constraint makes one late. It is never inferred from Rust;
only `solverforge generate semantics` and `solverforge destroy semantics`
write it, and every other sync keeps it. A routing model might carry:

```toml
[semantics.locations.place]
lat = "lat"
lon = "lon"
unit = "microdegrees"

[semantics.visits]
late = "late_visit"

[semantics.visits.place]
via = "location_idx"
collection = "locations"

[semantics.visits.time]
arrival = "arrival"
duration = "service_minutes"
unit = "minutes"

[semantics.vehicles.start_place]
via = "depot_idx"
collection = "locations"
```

| Role | Shape | Rules |
| ---- | ----- | ----- |
| `place` | `{ lat, lon, unit }` or `{ via, collection }` | coordinates are `i64` or `i32` with `unit = "microdegrees"`; a reference reaches coordinates in one step |
| `start_place`, `end_place` | same as `place` | only on an entity that owns a list variable |
| `time` | `{ arrival?, start?, end?, duration?, unit, epoch? }` | `arrival` or `start` required; `end` or `duration`, not both |
| `late` | constraint ID | names a generated constraint |

Semantics carry domain meaning only, with no colours, layouts, or renderer
names, and unknown keys are rejected. `solverforge check` validates every
named field, reference, and constraint against the parsed domain.

### What the App Spec Is For

`solverforge.app.toml` is not a second modeling language. It is synchronized
metadata used to:

- record scaffold provenance and targets
- record the selected generated shell as `web`, `api`, `cli`, or `mcp`
- store demo defaults
- describe collections and solvable fields for web frontends
- declare where records are and when they happen, for tools that draw a plan
- produce `static/generated/ui-model.json` for web-shell projects

The primary modeling source still lives in:

- `src/domain/`
- `src/constraints/`

### Manual Edit Guidance

Safe manual edits:

- app name or metadata when you understand the consequences
- demo default size if you want to change the default dataset surfaced by the UI
- app title and labels when you understand how the frontend reads them

Use caution with:

- `[[facts]]`
- `[[entities]]`
- `[[variables]]`
- `[[constraints]]`
- `[[scalar_groups]]`
- `[[conflict_repairs]]`

Those sections are synchronized from the generated code and may be rewritten by
future CLI operations. Change `[semantics]` through `generate semantics` and
`destroy semantics`, which validate each write.

## UI Metadata Files

Two frontend-facing files are derived from the app spec.

### `static/generated/ui-model.json`

This is the generated UI model consumed by `static/app.js`. It includes:

- entities
- facts
- enabled constraints
- generated views based on scalar or list variables

Scalar and list variables become different view kinds:

- scalar -> `kind: "scalar"`
- list -> `kind: "list"`

Do not hand-edit this file. It is generated output.

API and CLI shell projects do not generate `static/generated/ui-model.json` or
the web frontend assets.

### `static/sf-config.json`

This is a lighter config payload for frontend shell labels such as title and
subtitle. It is part of the shipped generated shell and stays aligned with the
app spec.

## Demo Defaults

`solverforge generate data --size large` does two things:

1. rewrites `src/data/data_seed.rs`
2. updates `[demo].default_size` in `solverforge.app.toml`

That means the selected default dataset is part of the scaffold contract, not
just a one-off command flag.

## Version Targets and Provenance

Run:

```bash
solverforge --version
```

This reports:

- CLI version
- scaffold runtime target
- scaffold UI target
- scaffold maps target
- scaffold MCP target
- source labels for each dependency line

In generated apps, the crate versions are pinned in `Cargo.toml`, while the app
spec records the runtime target label and source. Web-shell apps also record the
UI source. The maps dependency is pinned in the web-shell `Cargo.toml` and
surfaced in `solverforge --version`, but it is not currently duplicated into
the app spec's `[runtime]` block.

## Practical Rule of Thumb

When you are unsure where a change belongs:

- solver behavior and termination -> `solver.toml`
- domain shape -> `src/domain/`
- constraint logic -> `src/constraints/`
- scaffold metadata and derived UI contract -> `solverforge.app.toml`
- generated frontend views -> `static/generated/ui-model.json`
