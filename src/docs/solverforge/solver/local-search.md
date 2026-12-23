---
title: "Local Search"
linkTitle: "Local Search"
weight: 14
description: >
  Local-search acceptors, foragers, move selectors, and score-level annealing.
---

Local search repeatedly generates candidate moves, scores them, accepts or
rejects them, and commits one accepted candidate. It is the normal improvement
phase after construction.

```toml
[[phases]]
type = "local_search"

[phases.acceptor]
type = "late_acceptance"
late_acceptance_size = 400

[phases.forager]
type = "accepted_count"
limit = 4

[phases.move_selector]
type = "change_move_selector"
value_candidate_limit = 32
```

## Default Phase Eligibility

When `phases` are omitted, one streaming local-search phase follows state-aware
construction only if top-level termination contains an effective parsed limit.
Absent termination or an empty termination object leaves the solve
construction-only; a `best_score_limit` that does not parse fails the solve. Omitted selector/acceptor/forager
defaults inside an explicit local-search phase are a separate policy. VND must
be selected explicitly; it is never inserted before default local search.

## Default Policy

The default local search, and an explicit `local_search` phase that omits its
`acceptor` or `forager`, take the acceptor and forager for the model's shape:

| Model | Acceptor | Forager |
| ----- | -------- | ------- |
| list variables, precedence moves available | Late Acceptance, history 400 | first last-step-score improving, accepted-count ceiling 32 |
| list variables | Late Acceptance, history 400 | accepted count 4 |
| scalar groups, no list variables | Diversified Late Acceptance, history 400 | accepted count 32 |
| scalar variables with nearby hooks or conflict repairs | Simulated Annealing, auto-calibrated | accepted count 32 |
| other scalar variables | Simulated Annealing, auto-calibrated | accepted count 1 |

The accepted counts come from five-seed runs of the solverforge-bench CVRP,
rostering and job-shop suites at a 10 s budget: fewer accepted moves per step
buy more steps, and each model shape has its own best count. An omitted
forager after a Tabu Search acceptor is the best-score forager.

An explicit value is used as written. An explicit forager with omitted fields
uses that forager's own field defaults, not the default policy's:
`type = "accepted_count"` without `limit` collects 1 accepted move per step,
while an omitted forager on a list model collects 4. An explicit phase list
replaces the defaults and adds no construction phase in front, and an explicit
`local_search` phase without `move_selector` gets the default families.

The default move selector is a union of the families the model's
declarations support, in a fixed order (see
[Extend the Solver](/reference/extend-solver/#canonical-selector-defaults)).
A single family uses `sequential` order; several use `stratified_random`,
weighted by candidate cost: list ruin and unbounded k-opt rebuild or scan
whole routes per candidate, so they draw weight 1 against 4 for every other
family. They stay in the neighborhood for diversification without taking an
equal share of the step. The
[resolved phase plan](/docs/solverforge/solver/phases/#resolved-phase-plan)
reports the acceptor, the forager with its effective
`forager_accepted_count_limit`, the families, and their `weighting`.

## Parallel Candidate Evaluation

Top-level `move_thread_count` controls how compiled acceptor-forager local
search evaluates candidates. The default `"auto"` uses up to four evaluators,
bounded by the solve's Rayon pool, and decides per step whether to run
sequentially or in parallel windows from the step's measured trial time, the
previous step's candidate count, the calibrated cost of one window, and the
last replica rebuild. It switches mode only after 8 consecutive steps favour
the other one, and leaving parallel mode releases the replicas.
`move_thread_count = { count = 4 }` runs every step in parallel windows on four
evaluators, capped by the Rayon pool and by 32. `"none"` and `{ count = 1 }` stay sequential, and
`{ count = 0 }` is a configuration error. Each count includes the main score
director.

The coordinator generates candidates serially in canonical order, evaluates a
window on the main director and persistent replicas, then consumes results in
that same order through the acceptor and forager. Windows target the previous
step's consumed-candidate count, in batches of at most 32; after that target,
they continue one candidate per evaluator. Each replica owns a working-solution
clone and independent constraint state, sharing the borrowed descriptor. The
selected move advances every replica to the committed score. External writes
to the working solution cause replicas to be rebuilt before further trials.

At fixed work and seed, selectors with no cross-step stream state follow the
sequential trajectory across evaluator counts, so `auto` changes how fast a
step runs, not which move it selects. Ruin selectors with cross-step RNG
streams and lazily activated providers observe speculative pulls, so their
trajectory can depend on the evaluator count and on which steps ran in
parallel windows; set `"none"` or a fixed count when such a run must repeat.
A wall-clock-limited run need not return the same result across counts.

`moves_evaluated`, `score_calculations`, and their termination limits count
consumed candidates only. Windows respect the remaining in-phase move and
score-calculation budgets. Trials evaluated ahead of the decision point but not
consumed are recorded separately as `moves_speculative`, with candidate-trace
disposition `DiscardedSpeculative`; they do not inflate consumed-work counters.

This parallel path belongs to the compiled runtime, including the child phases
of a configured `partitioned_search`. The lower-level phase that
`solverforge::local_search(...)` builds for custom search, VND, construction,
and exhaustive search evaluate sequentially.

## Acceptor

The acceptor decides whether a scored candidate can be accepted.

| Acceptor | Use |
| -------- | --- |
| `hill_climbing` | accept only improving moves |
| `simulated_annealing` | allow controlled regressions while cooling |
| `tabu_search` | avoid recently visited entities, values, or moves |
| `late_acceptance` | compare against a historical score window |
| `great_deluge` | accept scores at or above a water level that rises each step |
| `step_counting_hill_climbing` | hold a boundary for a fixed step interval |
| `diversified_late_acceptance` | late acceptance with diversification pressure |

## Late Acceptance

`late_acceptance` accepts a candidate whose score is at least the current step
score or at least the score in the current history slot. Its history starts
filled with the phase's initial score. Each committed step records its score
and advances the ring. A new phase-best committed score refills the entire ring
with that score only when one of its hard or medium levels differs from the
previous best: the hard level of a hard/soft score, the hard or medium level of
a hard/medium/soft score, or a hard level of a bendable score. Entries from
before a feasibility change therefore cannot admit moves that keep the new hard
level but give up the soft levels. A new best that improves only soft levels
leaves the ring as it is, so the phase keeps accepting moves worse than the
best for as long as they beat the score `late_acceptance_size` steps back; a
score with only soft levels never refills the ring.

## Diversified Late Acceptance

```toml
[phases.acceptor]
type = "diversified_late_acceptance"
late_acceptance_size = 400
```

Diversified Late Acceptance Search (DLAS) accepts a candidate if its score equals
the current step score or is strictly better than the worst score in its
history. Equality with the worst history score alone is not sufficient. The
ring starts filled with the phase's initial score and advances for every scored
candidate checked by the acceptor, including rejected candidates, rather than
once per committed step.

For a rejection, the current step score is the score used for the ring update;
for an acceptance, the candidate score is used. A slot is replaced when that
score is worse than the slot, or when it is better than both the slot and the
current step score. Exact occurrence counts track the worst history score;
when its last occurrence disappears the ring is rescanned. DLAS has no
best-score percentage `tolerance` setting. The default history size is 400.

## Tabu Identity

Tabu search tracks scoped entity and destination-value tokens plus exact move
and reverse-move identities. Descriptor, variable, and source scopes distinguish
otherwise equal row/value indexes. A committed candidate hands its signature
to `Acceptor::step_ended` by ownership; rejected trials do not enter the tabu
memories. Self-undoing moves build their signature with
`MoveTabuSignature::new_self_undoing(...)`, so `undo_id()` returns the move ID;
other moves pass an explicit reverse ID to `MoveTabuSignature::new(...)`. Tabu IDs are opaque implementation tokens, not candidate-trace
identities or a cross-release interchange format.

Custom `Move` implementations return `Cow<'_, MoveTabuSignature>` from
`tabu_signature(&director)`: lend a stored signature with `Cow::Borrowed`, or
return a computed signature with `Cow::Owned`. Wrappers preserve that borrowing;
there is no separate `borrowed_tabu_signature` hook.

## Score-Level Simulated Annealing

Simulated annealing supports per-score-level temperatures and hard-regression
policy.

```toml
[phases.acceptor]
type = "simulated_annealing"
level_temperatures = [5.0, 500.0]
hard_regression_policy = "temperature_controlled"
```

`level_temperatures` are ordered from highest-priority score level to
lowest-priority score level. `hard_regression_policy` decides whether hard-score
regressions can be temperature-controlled or are never accepted.

Without `level_temperatures`, a `calibration` table samples candidate deltas
and derives the temperatures per level:

```toml
[phases.acceptor]
type = "simulated_annealing"

[phases.acceptor.calibration]
sample_size = 64
target_acceptance_probability = 0.75
fallback_temperature = 2.0
```

The two are alternatives: setting both fails the solve at
`phases[i].local_search.acceptor.calibration`.

`step_counting_hill_climbing.step_count_limit` must be greater than 0, and
`great_deluge.water_level_increase_ratio` must be positive and finite.

## Forager

The forager decides which accepted candidate is committed.

```toml
[phases.forager]
type = "accepted_count"
limit = 4
```

The accepted-count forager stops the current selector step after collecting
`limit` accepted candidates, then picks the best candidate inside that finite
horizon. It is the default for broad stock models because it lets streaming
selectors improve incumbents under short budgets. Use `best_score` when you
intentionally want a full-neighborhood greedy scan, and use
`limited_neighborhood` when a selector itself needs a hard pre-scoring cap.

## Move Selector

Move selection lives under `[phases.move_selector]`.

```toml
[phases.move_selector]
type = "union_move_selector"
selection_order = "stratified_random"
weighting = "equal"

[[phases.move_selector.selectors]]
type = "change_move_selector"
value_candidate_limit = 32

[[phases.move_selector.selectors]]
type = "swap_move_selector"
```

For selector details, start with [Moves](/docs/solverforge/solver/moves/).

Union selectors can use `sequential`, `round_robin`,
`rotating_round_robin`, `random`, or `stratified_random` selection order.
`stratified_random` is the default. Union scheduling can weight children
equally, by an explicit fixed vector, or by declared candidate count. A zero
fixed weight disables its child; at least one fixed weight must be positive.

Leaf selectors separately support `original`, seeded `random`, `shuffled`,
`sorted`, and `probabilistic` ordering. Sorted and probabilistic leaves require
a registered named candidate metric. Omitted stock local search uses randomized
leaves; a multi-family default uses a stratified-random union, while a single
family uses sequential union order. The phase's seeded `score_tie_break`
defaults to `random`; choose `first` only when first-equal behavior is part of
the intended policy. VND phases honour the same setting among equally scored
best improving moves.

Assignment-backed grouped scalar selectors are regular local-search selectors.
Use them when a model-owned `ScalarGroup::assignment(...)` should repair
uncovered required nullable slots, capacity conflicts, bounded reassignments,
same-sequence run gaps, value-window swaps, block reassignments, optional
occupant releases, or value rotations:

```toml
[phases.move_selector]
type = "grouped_scalar_move_selector"
group_name = "required_shift_assignment"
max_moves_per_step = 64
require_hard_improvement = true
```

## Telemetry

Retained status and events preserve exact generated, evaluated, accepted,
not-doable, acceptor-rejected, forager-ignored, hard-delta, conflict-repair,
construction-slot, speculative-work, and per-phase counters plus generation and
evaluation durations. `moves_generated` counts candidates actually yielded to the engine;
it does not claim the unrequested tail of a short-circuited cursor.
Per-move-label telemetry reports generated, evaluated, accepted, applied,
not-doable, acceptor-rejected, forager-ignored, score-improving, score-equal,
score-worse, rejected-improving, and applied score-improvement totals. The
bounded applied-move trace records the selected candidate index, per-step
generated/evaluated/accepted/ignored counts, score delta, and hard feasibility
before and after the applied move. Displayed `moves/s` is a human-facing
derived value.

When `[candidate_trace]` is enabled, SolverForge also retains a bounded ordered
prefix of actual pulls with canonical plan/policy/input headers, logical
operation identities, and disposition transitions. Fetch that large diagnostic
payload explicitly with `SolverManager::get_telemetry_detail(...)`; routine
progress events and snapshots intentionally omit it.

Candidate accounting follows the engine boundary: a yielded but not-doable
candidate is generated, not evaluated. An evaluated candidate can be accepted
without being selected, and an accepted non-winner is forager-ignored. Preview
generation and rollback do not count as committed applied moves. Undoing a
trial restores the exact state the move started from, so the order in which
trials run does not change score deltas or trace disposition order.

## Variable Neighborhood Descent

VND is configured as `local_search_type = "variable_neighborhood_descent"` on a
local-search phase. It uses ordered `neighborhoods` and does not combine with
`acceptor`, `forager`, or `move_selector` in the same phase.

```toml
[[phases]]
type = "local_search"
local_search_type = "variable_neighborhood_descent"

[[phases.neighborhoods]]
type = "change_move_selector"
variable_name = "employee_idx"

[[phases.neighborhoods]]
type = "swap_move_selector"
variable_name = "employee_idx"
```

## See Also

- [Construction](/docs/solverforge/solver/construction/) - creating the first solution
- [Moves](/docs/solverforge/solver/moves/) - selector family guide
- [Termination](/docs/solverforge/solver/termination/) - stopping local search

## Runtime details

- **Parallel local search**: the default `move_thread_count = "auto"` uses up
  to four evaluators and chooses, per step, between sequential evaluation and
  acceptor-forager evaluation windows from measured costs; an explicit count of
  two or more uses that many. Candidate generation and acceptor/forager
  decisions remain serial and ordered. Each additional evaluator owns a
  solution copy and independent incremental scoring state. `"none"` and a count
  of one are sequential, and a count of zero is a configuration error;
  construction and VND are not parallelized by this setting. Fixed-work scalar/list selectors
  without cross-step stream state preserve the sequential trajectory; ruin
  selectors and lazy providers remain reproducible at a fixed evaluator count.
  Time-limited runs are not a cross-count trajectory guarantee.
- **Measured default policy**: default local search collects a measured
  number of accepted moves per step for each model shape — `AcceptedCount(4)`
  for list models, `AcceptedCount(32)` for scalar groups and for scalar models
  with nearby hooks or conflict repairs, 1 for other scalar models, and a
  precedence forager ceiling of 32 — and weights list ruin and unbounded k-opt
  1 against 4 for every other family. Explicitly configured foragers keep
  their pinned behavior.
- **Late acceptance**: DLAS compares each evaluated candidate with the step
  score and the exact worst history score, advancing its ring per candidate;
  it has no tolerance parameter. Plain late acceptance advances per step and
  refills its window with a new phase best only when a hard or medium level of
  the best score changes; soft-only improvements leave the window as it is.
- **Contiguous list ruin**: `source_strategy = "contiguous"` on
  `list_ruin_move_selector` removes consecutive elements around a random seed
  and around its nearest element on up to `max_source_routes - 1` other lists;
  the default random strategy is unchanged.
