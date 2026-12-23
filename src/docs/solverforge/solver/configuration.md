---
title: "Configuration"
linkTitle: "Configuration"
weight: 10
description: >
  Runtime configuration with SolverConfig, solver.toml, and parsing helpers.
---

A model reads a `solver.toml` only when it names one. Add `solver_toml` to
`#[planning_solution]` with a path relative to the source file that declares
the solution. With the solution in `src/domain/schedule.rs` and the file next
to `Cargo.toml` (the scaffold layout), that is
`solver_toml = "../../solver.toml"`; the full declaration is under
[Per-Solution Overlays](#per-solution-overlays).

The file is embedded at compile time, so the binary does not depend on its
working directory. Without `solver_toml`, a solve starts from
`SolverConfig::default()`; no file is read from the working directory. An
embedded file that does not parse fails the job with one `Failed` event whose
error starts with `solver configuration invalid: TOML parse error`.

The `solverforge` facade exports the configuration API, so app code that
inspects or builds configs needs no other dependency:

```rust
use solverforge::{
    AcceptorConfig, CandidateTraceConfig, ForagerConfig, MoveSelectorConfig, PhaseConfig,
    SolverConfig, SolverConfigOverride,
};
```

Configuration has three levels:

| Level | Scope | Typical owner |
| ----- | ----- | ------------- |
| Global config | environment mode, random seed, thread count, top-level termination, score director, candidate tracing | app/operator |
| Phase config | construction, local search, score ties, VND via `local_search_type`, partitioned search, custom phase names, phase-specific termination | app/operator |
| Model capabilities | candidate providers and metrics, nearby hooks, list operations/metadata, construction order keys, scalar groups | Rust model or binding |

The important rule is that config selects declared capabilities. It does not
invent model hooks. If a selector asks for nearby scalar candidates, grouped
scalar candidates, assignment-backed scalar groups, or conflict repair
providers, the model must expose those capabilities through the generated model
support layer.

Every table rejects keys it does not know, so a misspelt key fails to parse
instead of silently running on a default:

<!-- sf-toml: expect="parse-error" message="unknown field `seconds_spent_limt`" -->
```toml
[termination]
seconds_spent_limt = 30
```

SolverForge compiles the complete resolved policy before any phase runs. A bad
target, missing operation bundle, unknown provider or metric, invalid selector
composition, out-of-range value, or inconsistent construction source fails the
job with one `Failed` event that names its config path; the runtime does not
defer schema discovery until a hot candidate loop. On a model whose variable is
`employee_idx`, this config:

<!-- sf-toml: expect="solve-error" message="runtime compilation failed at phases[1].local_search.move_selector" -->
```toml
[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "first_fit"

[[phases]]
type = "local_search"

[phases.move_selector]
type = "change_move_selector"
variable_name = "employee_id"
```

fails with `runtime compilation failed at phases[1].local_search.move_selector:
... no scalar planning slot matches entity_class=None
variable_name=Some("employee_id")`.

## Loading Configuration

### Embedded in the model

`solver_toml = "..."` on `#[planning_solution]` embeds the file at compile
time and every `SolverManager` solve of that solution starts from it. This is
the normal setup; see the top of this page.

### From a TOML file at run time

`SolverConfig::load` reads a path relative to the process's working directory:

```rust
let config = SolverConfig::load("solver.toml").expect("solver.toml should parse");
```

To solve with a file chosen at run time, load it and return it from the
solution's [`config` callback](#per-solution-overlays), or pass it to
[`solve_with_config`](/docs/solverforge/solver/solver-manager/#solving-without-a-manager).

### From a TOML string

```rust
let config = SolverConfig::from_toml_str(r#"
    environment_mode = "reproducible"
    move_thread_count = { count = 4 }

    [termination]
    seconds_spent_limit = 120

    [[phases]]
    type = "construction_heuristic"
    construction_heuristic_type = "first_fit"

    [[phases]]
    type = "local_search"
    [phases.acceptor]
    type = "late_acceptance"
    late_acceptance_size = 400
"#).expect("config should parse");
```

TOML is the only configuration format.

## Example TOML File

This is a complete `solver.toml` for a model with a scalar `employee_idx`
variable:

```toml
environment_mode = "non_reproducible"
move_thread_count = "auto"

[termination]
seconds_spent_limit = 300
unimproved_seconds_spent_limit = 60

[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "first_fit"
construction_obligation = "preserve_unassigned"
value_candidate_limit = 32

[[phases]]
type = "local_search"

[phases.acceptor]
type = "simulated_annealing"
level_temperatures = [5.0, 500.0]
hard_regression_policy = "never_accept_hard_regression"

[phases.move_selector]
type = "change_move_selector"
variable_name = "employee_idx"
value_candidate_limit = 32

[phases.termination]
step_count_limit = 100000
```

## Configuration Options

Check defaults, limits and interactions before changing solver.toml. [Solver settings](/docs/solverforge/solver/settings/#configuration-options).

- <a id="environment-mode" href="/docs/solverforge/solver/settings/#environment-mode">Environment Mode</a> — Choose runtime checks and reproducibility.
- <a id="move-thread-count" href="/docs/solverforge/solver/settings/#move-thread-count">Move Thread Count</a> — Compare automatic, sequential and bounded parallel evaluation.
- <a id="random-seed" href="/docs/solverforge/solver/settings/#random-seed">Random Seed</a> — Replay the same random choices.
- <a id="score-director" href="/docs/solverforge/solver/settings/#score-director">Score Director</a> — Control score calculation and snapshot analysis.
- <a id="candidate-trace" href="/docs/solverforge/solver/settings/#candidate-trace">Candidate Trace</a> — Inspect the moves considered at a step.
- <a id="phases" href="/docs/solverforge/solver/settings/#phases">Phases</a> — Choose the search sequence.
- <a id="phase-anatomy" href="/docs/solverforge/solver/settings/#phase-anatomy">Phase Anatomy</a> — Configure one phase at a time.
- <a id="move-selectors" href="/docs/solverforge/solver/settings/#move-selectors">Move Selectors</a> — Choose which changes to try.
- <a id="variable-neighborhood-descent" href="/docs/solverforge/solver/settings/#variable-neighborhood-descent">Variable Neighborhood Descent</a> — Switch neighbourhoods after a search stalls.
- <a id="partitioned-and-custom-search" href="/docs/solverforge/solver/settings/#partitioned-and-custom-search">Partitioned And Custom Search</a> — Split the problem or supply a custom phase.
- <a id="bounded-clarke-wright-savings" href="/docs/solverforge/solver/settings/#bounded-clarke-wright-savings">Bounded Clarke-Wright Savings</a> — Limit the neighbours used to build routes.
- <a id="construction-obligation" href="/docs/solverforge/solver/settings/#construction-obligation">Construction Obligation</a> — Decide whether partial construction is acceptable.
- <a id="termination" href="/docs/solverforge/solver/settings/#termination">Termination</a> — Set a time, step or score limit.
- <a id="programmatic-builders" href="/docs/solverforge/solver/settings/#programmatic-builders">Programmatic Builders</a> — Construct the same configuration in Rust.

## Per-Solution Overlays

Retained solves can layer per-solution policy on top of the embedded
`solver.toml` with `config = "..."` on `#[planning_solution]`:

```rust
#[planning_solution(
    constraints = "define_constraints",
    solver_toml = "../../solver.toml",
    config = "solver_config_for_solution"
)]
pub struct Schedule {
    #[problem_fact_collection]
    pub employees: Vec<Employee>,
    #[problem_fact_collection]
    pub rooms: Vec<Room>,
    #[planning_entity_collection]
    pub shifts: Vec<Shift>,
    #[planning_score]
    pub score: Option<HardSoftScore>,
    pub time_limit_secs: u64,
}

fn solver_config_for_solution(solution: &Schedule, config: SolverConfig) -> SolverConfig {
    config.with_termination_seconds(solution.time_limit_secs)
}
```

The callback receives the embedded `solver.toml` config, or
`SolverConfig::default()` when the solution names no file, and returns the
config the job runs. Decorate the base config rather than replace it, unless
the callback loads a file of its own. `with_termination_seconds` sets
`seconds_spent_limit` and keeps the other termination keys, so with the example
file above a solution with `time_limit_secs = 2` stops after two seconds.

## Runtime Overrides

`SolverConfigOverride` changes a configuration at run time without editing
it. `SolverConfig::with_override(&overrides)` replaces each field the override
sets. Its one field is `termination`, which replaces the solver-level
`[termination]` and leaves phase terminations unchanged.
`SolverConfigOverride::with_termination(termination)` builds one.
`SolverManager::solve_with_override(solution, overrides)` starts a retained job
whose solve applies the override after the embedded `solver.toml` and the
`config` callback, before it builds its phases and termination. Jobs started
with `solve(...)` run their configuration unchanged.

## See Also

- [Construction](/docs/solverforge/solver/construction/) — Construction policy and grouped scalar construction
- [Local Search](/docs/solverforge/solver/local-search/) — Acceptors, foragers, and move selectors
- [Moves](/docs/solverforge/solver/moves/) — Selector families and move behavior
- [Termination](/docs/solverforge/solver/termination/) — Termination conditions
- [SolverManager](/docs/solverforge/solver/solver-manager/) — Running the solver
