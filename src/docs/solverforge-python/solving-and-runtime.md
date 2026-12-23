---
title: "Python Solving & Runtime"
description: >
  Run synchronous solves, score analysis, compiled solver.toml config, retained
  jobs, parallel move evaluation, per-phase telemetry, candidate diagnostics,
  snapshots, and dynamic move selectors.
---

# Python Solving & Runtime

SolverForge Python has two runtime entry points:

- `Solver` for synchronous solve and score-analysis calls
- `SolverManager` for retained jobs, lifecycle events, snapshots, pause,
  resume, cancel, and delete

Both paths compile the authored Python schema into one immutable SolverForge
0.32.2 runtime graph. The binding supplies dynamic state, callbacks, slot
capabilities, assignment groups, providers, and candidate metrics; the core owns
phase construction, cursor execution, foraging, lifecycle control, and
telemetry. There is no wrapper-owned fallback runner.

## Synchronous Solve

```python
solved = Solver.solve(schedule)
```

`Solver.solve(...)` reads the Python model, runs the solver, then returns a
solution object with updated planning variables and score.

Pass config explicitly when the solve needs a seed, termination budget, or
custom phase list:

```python
solved = Solver.solve(
    schedule,
    config={
        "random_seed": 7,
        "termination": {"seconds_spent_limit": 5},
    },
)
```

## Score Analysis

```python
score = Solver.analyze(schedule)
print(score)
```

`Solver.analyze(...)` returns the calculated score and writes it to
`schedule.score`. It evaluates the named constraints for the current solution
state. Eligible
rules, including list precedence/makespan, use their native evaluators; rules
that need Python callbacks keep that path. Analysis does not run search or
change the planning assignments. See
[Compiled Evaluation Boundary](/docs/solverforge-python/constraints/#compiled-evaluation-boundary).

## Config Loading

Config can be:

- `None`
- a `SolverConfig`
- a `dict[str, object]`
- a `solver.toml` file in the current directory when the argument is `None`

Supported termination fields are:

- `seconds_spent_limit`
- `minutes_spent_limit`
- `best_score_limit`
- `step_count_limit`
- `unimproved_step_count_limit`
- `unimproved_seconds_spent_limit`

Termination fields can be set at the top level or under `termination`, but not
with conflicting values in both places. Every configured solver-level criterion
applies, combined with OR: the solve stops at whichever is reached first. A
zero `seconds_spent_limit` or `minutes_spent_limit` is a zero budget, not an
unlimited one.

No time limit is added for you. Without any termination criterion and without
`phases`, a solve runs construction and stops, because the default local search
is assembled only when a criterion exists. An explicit `local_search` phase
with no solver or phase limit runs until the process or a retained
`cancel(...)` stops it.

The core validates the whole config before the solve starts. Unknown keys,
count fields that must be positive (`selected_count_limit`, `max_nearby` on
the nearby selectors, `min_ruin_count`, `min_sublist_size`, conflict-repair
limits) set to zero, and out-of-range values such as a `k_opt` `k` outside
2 to 5 raise a runtime error before any search runs; a retained job enters
`FAILED` with the same message.

`score_director.constraint_provider` names the constraint provider by the
`__name__` of the function passed to `@planning_solution(constraints=...)`.
Omitting it selects that provider. A name the solution does not declare, or any
name on a solution without constraints, fails before solving:

```toml
[score_director]
constraint_provider = "constraints"
```

```toml
random_seed = 7

[termination]
seconds_spent_limit = 5

[[phases]]
type = "construction_heuristic"

[[phases]]
type = "local_search"
move_selector = { type = "change_move_selector" }
```

## Parallel Move Evaluation

Acceptor-forager local search, including default local search, can evaluate
candidate moves concurrently within one solve. Candidate generation and
acceptance decisions remain ordered on one coordinator; workers score trials
on separate working-state replicas. Each evaluator constructs its own constraint
set from the same compiled schema and callbacks.

| `move_thread_count` | Behavior |
| --- | --- |
| `"auto"` | default; per step, sequential evaluation or parallel windows on up to four evaluators, whichever the measured trial, window, and replica costs favor |
| `"none"` | disable parallel move evaluation |
| `{"count": 4}` | request four evaluators, including the main director |

The effective count is bounded by the solve's Rayon thread count and the
32-candidate evaluation-window ceiling. `{"count": 1}` stays sequential and
`{"count": 0}` is a configuration error. Because `"auto"` can evaluate in
parallel, scoring callbacks may run on several threads without any
`move_thread_count` key; pass `"none"` to keep a solve strictly sequential.
Construction and variable neighborhood descent remain sequential. The binding
passes this config to the core; it does not create a Python thread pool.

This fixed-step solve reuses the `Schedule` and `Shift` classes from
[Getting Started](/docs/solverforge-python/getting-started/#a-minimal-model).
Run it from the directory that holds that page's `schedule.py`; importing the
module also runs and prints that page's solves first:

```python
from schedule import Schedule, Shift
from solverforge import Solver, SolverConfig

config = SolverConfig.from_dict({
    "random_seed": 7,
    "move_thread_count": {"count": 4},
    "phases": [
        {"type": "construction_heuristic"},
        {"type": "local_search", "termination": {"step_count_limit": 60}},
    ],
})
solved = Solver.solve(Schedule([Shift() for _ in range(30)], [0, 1, 2]), config)
assert solved.score["family"] == "hard_soft"
assert solved.score["levels"][0] == 0
assert all(shift.nurse in (0, 1, 2) for shift in solved.shifts)
```

`move_thread_count` is not a direct `SolverConfig(...)` constructor keyword.
Use `from_dict`, `from_toml`, or `extra={"move_thread_count": {"count": 4}}`.
The equivalent TOML, loadable with `SolverConfig.from_toml(text)` or from
`solver.toml`, is:

```toml
random_seed = 7
move_thread_count = { count = 4 }

[[phases]]
type = "construction_heuristic"

[[phases]]
type = "local_search"
termination = { step_count_limit = 60 }
```

### Reproducibility Limits

Use the same seed, input, configuration, and fixed work budget when comparing
runs. Deterministic stateless neighborhoods can preserve assignments and score
across evaluator counts. This is not a universal cross-count guarantee:
stateful ruin/recreate selectors and custom candidate providers can advance
differently when a parallel window pulls candidates ahead of the decision
point. For those paths, parity is only at a fixed evaluator count. Keep that
count unchanged when reproducing a result. Time limits can stop at different
points regardless of the seed or environment mode.

`Solver.solve(...)` releases the GIL for the native solve so evaluator workers
can attach to Python. A GIL-enabled CPython build still serializes Python
callbacks; use free-threaded CPython 3.14 for concurrent callback execution.
Parallel execution is not a promise of faster solves: replica upkeep, callback
cost, and discarded speculative work affect throughput.

## Retained Jobs

Keep a job available for progress, cancellation and inspection. [Retained Python jobs](/docs/solverforge-python/jobs/#retained-jobs).

## Mandatory Completion And Limits

Configured solver and phase limits remain binding during construction. A best
or completed solution is published only after every planning-list element,
required assignment row, and non-optional scalar variable is assigned.

If a limit is reached first, `Solver.solve(...)` raises a runtime error. A
retained job enters `FAILED` without a latest snapshot revision, and
`snapshot(...)` remains unavailable instead of returning an incomplete plan. A
pause requested before mandatory construction completes preserves resumable
internal state, but it does not expose a partial snapshot.

## Candidate Tracing

Inspect a sample of candidates without retaining every move. [Retained Python jobs](/docs/solverforge-python/jobs/#candidate-tracing).

## Dynamic Move Support

Choose the moves Python can supply to the native solver. [Python move selectors](/docs/solverforge-python/selectors/#dynamic-move-support).

### Required Selector Fields

Match each selector to its required fields. [Read Required Selector Fields →](/docs/solverforge-python/selectors/#required-selector-fields).

### Callbacks, Ownership, And Cursors

Check who owns a cursor and when the solver calls it. [Read Callbacks, Ownership, And Cursors →](/docs/solverforge-python/selectors/#callbacks-ownership-and-cursors).

## Candidate Ordering

Order candidates without changing which values are legal. [Python move selectors](/docs/solverforge-python/selectors/#candidate-ordering).

## Embedded UI Assets

The wheel embeds shared `solverforge-ui` assets through the native bridge.
Python HTTP hosts can serve those files without copying the UI bundle into each
example:

```python
from solverforge import ui

asset = ui.asset("sf.js")
for path in ui.asset_paths():
    print(path)
```

The hospital and deliveries examples use this bridge for `/sf/*` assets and
keep only app-specific browser modules under their own `static/` directories.

## Callback Threading

Python callbacks must be deterministic for the same solution state. The native
extension may invoke callbacks repeatedly during scoring and search, including
from Rayon evaluator workers. Filters, join keys, grouped collectors, weights,
and metadata callbacks must not depend on invocation order or mutate shared
Python state. Keep solution-level lookup context immutable throughout a solve.
On free-threaded CPython 3.14, callback code and third-party extension modules
used inside callbacks need to be safe for concurrent execution. Releasing the
GIL in the calling thread does not make an unsafe callback safe.

The native working solution stores scalar, list, and candidate values by
compiled descriptor index and shares immutable metadata across clones. Callback
views project entity and fact collections from that Rust-owned state, so working,
preview, and best-solution clones do not share mutable Python row objects. After
the first full callback-view sync, only changed rows are synchronized.

## Callback Errors And Interrupts

Distinguish a failed callback from cancellation. [Callback errors and interrupts](/docs/solverforge-python/errors-and-interrupts/#callback-errors-and-interrupts).

## Diagnose a stopping rule

In 0.8.2, `{"termination": {}}` leaves the default solve at construction. `{"termination": {"best_score_limit": "nonsense"}}` raises `NativeSolverError`. Supply a limit in the model’s score format or use a step budget. To compare two runs, fix the seed, work budget and evaluator count, especially for ruin and recreate or custom providers.

## Runtime details

- **Runtime entry points**: `Solver.solve(...)`, `Solver.analyze(...)`, and
  `SolverManager(config=None)` over one compiled SolverForge 0.32.2 runtime graph,
  with `score_director.constraint_provider` naming the solution's provider.
- **Termination and config**: every configured termination criterion applies
  with no implicit time limit; the core rejects unknown keys and zero-valued
  count fields before solving. `move_thread_count = "auto"` decides per step
  whether to evaluate in parallel.
- **Parallel evaluation**: config dictionaries and `solver.toml` pass
  `move_thread_count` to the core acceptor-forager runtime. Explicit counts of
  two or more enable evaluator replicas, capped by the Rayon pool and 32;
  `auto` selects sequential or parallel evaluation per step, with up to four evaluators. The synchronous solve releases the GIL so workers
  can attach; callbacks serialize on GIL-enabled Python and must avoid shared
  mutable state on free-threaded Python.
