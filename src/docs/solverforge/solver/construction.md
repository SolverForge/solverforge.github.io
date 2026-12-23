---
title: "Construction"
linkTitle: "Construction"
weight: 12
description: >
  Construction heuristic policy, nullable obligations, candidate limits, and
  grouped scalar construction.
---

Construction creates the first workable solution before local search improves
it. A production config usually starts with one construction phase and then
hands the result to local search.

```toml
[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "first_fit"
construction_obligation = "preserve_unassigned"
value_candidate_limit = 32
```

With `phases` omitted, construction is state-aware: matching specialized list
construction runs alongside named grouped `FirstFit` for required assignment
rows, grouped `CheapestInsertion` for optional rows, and single-slot construction
for remaining non-assignment-owned scalar variables. Default local search is
eligible afterward only with an effective parsed top-level termination limit.
See [Phases](/docs/solverforge/solver/phases/) for the distinction from explicit
phases.

## Heuristic Types

| Type | Use |
| ---- | --- |
| `first_fit` | assign the first doable value that improves or preserves the current construction policy |
| `cheapest_insertion` | evaluate bounded candidates and pick the cheapest insertion |
| grouped scalar with `group_name` | cover required nullable scalar slots or apply atomic multi-scalar candidates from a named `ScalarGroup` |
| list-specific constructors | route and sequence initialization where list work is present |

Generic `FirstFit` and `CheapestInsertion` are compiled before the phase starts.
Scalar-only targets use the graph's descriptor-placement schedule; mixed or
list-bearing targets use its declaration-order global scan. Specialized scalar
and list heuristics become compiled nodes that call the same public kernels,
rather than entering a parallel phase-builder lifecycle.

Generic and specialized constructors emit one engine-owned phase lifecycle.
With verbose logging, the first observed construction work is published
promptly and long-running work continues at roughly one-second intervals.
Candidate, score-calculation, generation-time, and evaluation-time counters are
the runtime's authoritative values; Rust apps and bindings do not reconstruct
construction progress from callbacks or terminal output.

List-specific construction such as Clarke-Wright consumes savings hooks from
the list variable. Stock CVRP lists can declare `domain = "cvrp"` to get the
standard `solverforge::cvrp::savings_hooks`, `savings_metric_class`, and
`savings_neighbors` without repeating hook paths. Custom route domains can omit
the profile and wire `savings_hooks` explicitly; the module must export
`depot`, `distance`, and `feasible`, while optional `savings_metric_class_fn`
lets owners with the same construction depot and distance behavior share
savings rows, `savings_feasible_shared_by_metric_class = true` lets
Clarke-Wright ask one owner per class whether a merge is feasible, and optional
`savings_neighbors_fn` supplies the nearest
neighbours that bounded savings need. Route-local behavior stays separate in
`route_hooks`, which exports `get`, `set`, `depot`, `distance`, and `feasible`
for route assignment and k-opt improvement. Stock CVRP distance hooks turn
unreachable or undefined legs into large finite construction costs, and strict
route hooks reject unreachable travel-time legs before route-local
improvements commit them.

### Bounded Clarke-Wright savings

An explicit `list_clarke_wright` phase scores every pair of unassigned
elements, so its savings list is quadratic in the element count. Set
`savings_neighbors` on the phase to score a pair only when one element is among the other's nearest
`savings_neighbors`:

```toml
[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "list_clarke_wright"
savings_neighbors = 40
```

The savings list then holds about `savings_neighbors` entries per element.
Each pair is scored once, so the bounded savings are an ordered subset of the
full list, and a bound of at least the element count minus one builds the same
routes as no bound. With the stock CVRP profile on `EuclideanMetric`,
neighbours come from a spatial grid and construction memory stays linear in
the stops. See
[Configuration](/docs/solverforge/solver/configuration/#bounded-clarke-wright-savings)
for the failure cases.

Merge admission is incremental: each merge attempt rechecks owner feasibility
only for the merged route, and the stock CVRP profile checks savings
feasibility once per savings metric class instead of once per owner, because
its `feasible` hook reads only the owner's `ProblemData`. Explicit hook paths
keep asking every owner.

### Clarke-Wright interruption and buffered merges

Interruption during the merge loop does not discard a complete, placeable
buffered route set merely because the merges have not yet been committed. If at least one merge was admitted and the
surviving routes can be assigned to distinct available owner slots from their
retained feasibility evidence, the phase commits that complete assignment and
its pending move telemetry atomically.

This final assignment reuses the feasibility already established for every
owner in a route's savings metric class (or every owner for an unscored route).
It does not run another owner-feasibility scan or consume another candidate
budget. If that evidence cannot place the buffered routes, the already committed
complete assignment is kept instead. Interruption while generating savings also
keeps the committed complete assignment; it is not permission to publish an
incomplete route set. Cancellation and configured termination retain their
normal lifecycle meanings, and the mandatory-construction publication gate
still applies across the whole model.

### Stable list-source identity

Generated `usize` list models supply a stable element-source key
automatically: declared elements, current assignments, and precedence
successors map to the same unique `usize` identity.

SolverForge freezes that declaration binding before a reached construction node
does candidate work. Duplicate declarations, unknown assigned keys, duplicate
assigned keys, or inconsistent successor keys are binding errors; the runtime
does not recover identity through payload equality or hashing. Later phases
reuse the frozen declaration but refresh current assignments, so they cannot
reinsert work accepted by an earlier phase or reread the declaration callback.

## Default Construction

With `phases` omitted, each list slot gets the first construction whose
declarations it has:

| Slot declares | Construction | Reported `reason` |
| ------------- | ------------ | ----------------- |
| element groups (`element_group_fn`) | `list_cheapest_insertion` with `max_group_owners = 4` | `element_groups_declared` |
| savings hooks (`domain = "cvrp"` or `savings_hooks`) | `list_clarke_wright` | `savings_hooks_declared` |
| precedence, construction order and ownership | `list_regret_insertion` | `precedence_construction_order_and_ownership_declared` |
| precedence and construction order | `list_round_robin` | `precedence_and_construction_order_declared` |
| none of these | `list_cheapest_insertion` | `no_specialized_list_policy_declared` |

The default `list_clarke_wright` keeps 40 savings per element when the slot
declares a savings neighbour hook (the `domain = "cvrp"` profile does), so its
memory grows linearly with the stop count; without the hook it scores every
pair.

Clarke-Wright builds its routes before it knows the fleet. When the savings
hooks reject merges (capacity or time windows in custom `savings_hooks`) and
the routes outnumber the vehicles that can take them, the routes that fit stay
committed and the rest of their elements stay unassigned. The default
construction then runs `list_cheapest_insertion` over those elements (reason
`list_elements_remain_unassigned`), so a fixed fleet always ends construction
with every element placed. An explicit `list_clarke_wright` phase does the
same partial commit; follow it with a `list_cheapest_insertion` phase on a
fixed fleet.

After list construction, a slot with route hooks and a non-empty route runs
`list_k_opt` (reason `route_hooks_declared_and_route_non_empty`). Scalar
assignment groups get grouped `FirstFit` for required rows
(`required_assignments_remain`) and grouped `CheapestInsertion` for optional
rows (`only_optional_assignments_remain`), and remaining scalar variables that
no assignment group owns use single-slot construction
(`scalar_slot_outside_assignment_groups`). The final telemetry's
[resolved phase plan](/docs/solverforge/solver/phases/#resolved-phase-plan)
reports each choice with its reason.

### Construction and the time limit

Construction and local search share a time-limited budget. Required work is
not capped: every list element, required assignment and non-optional scalar
must be placed before local search starts, and a solve whose limits end first
fails rather than publish a partial plan. The optional assignment pass is the
one construction step that can run long without being needed, so it stops
once a fifth of the solve's time limit has passed and leaves the rest to
local search, whose optional-assignment moves keep filling optional rows. The
step reports the share it got, in milliseconds, as `time_budget_ms`: a 1 s
solve gives the pass 200 ms and local search the rest. Inside a `partitioned_search` phase, a partition's
construction takes a fifth of the time its inherited deadline leaves it. A
solve without a time limit runs the pass to completion.

## Nullable Construction Obligation

Nullable scalar variables default to `preserve_unassigned`: construction may
leave `None` in place when that is legal and scores best.

Use `assign_when_candidate_exists` when construction should assign a doable
value whenever one exists:

```toml
[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "first_fit"
construction_obligation = "assign_when_candidate_exists"
```

This separates Rust nullability from construction policy. A field can be
nullable because later moves may unassign it, while construction can still be
told to fill it whenever a legal value exists.

## Candidate Limits

Scalar construction can use bounded candidates from model hooks or from config:

```toml
[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "cheapest_insertion"
value_candidate_limit = 32
```

`cheapest_insertion` for scalar construction requires one bounded candidate
source: either `candidate_values` on the model or a config candidate limit.

`value_candidate_limit`, `group_candidate_limit`, and `construction_obligation`
shape scalar construction only. A list heuristic (`list_round_robin`,
`list_cheapest_insertion`, `list_regret_insertion`, `list_clarke_wright`, or
`list_k_opt`) that sets either limit, or a `construction_obligation` other than
the default, fails the solve at that key's path. `list_k_opt` accepts `k` from
2 to 5 and polishes each route with that k-opt; every other heuristic rejects
any `k` but the default `2`.

### Element Group Placement

On a list with element groups (see
[List Variables](/docs/solverforge/modeling/list-variables/#element-groups)),
`list_cheapest_insertion` and `list_regret_insertion` place each group as one
unit, choosing all of its members' positions together. Both accept the
joint-placement bounds:

```toml
[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "list_regret_insertion"
max_member_distance = 5
max_group_owners = 6
```

`max_member_distance` caps the positions from one member of a group to the
next (`1` keeps members adjacent), and `max_group_owners` tries every
placement only on that many owners, the ones where the group fits best
contiguously. Both take 1 to 255; omitted, each is unbounded. Other
heuristics, and lists without groups, reject both keys, and
`list_round_robin`, `list_clarke_wright` and the global `first_fit` and
`cheapest_insertion` reject a list with groups:

<!-- sf-toml: expect="solve-error" message="applies only to `list_cheapest_insertion` and `list_regret_insertion` construction" -->
```toml
[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "first_fit"
max_group_owners = 2
```

## Construction Order Keys

Scalar construction heuristics that sort entities or values declare those
capabilities on `#[planning_variable]`:

- `construction_entity_order_key = "fn_name"`
- `construction_value_order_key = "fn_name"`

SolverForge re-evaluates construction order hooks on the current working
solution at every construction step. Queue-style and weakest/strongest-fit
heuristics therefore track live model state instead of a phase-start snapshot.

These hooks are construction-only. Ordinary local-search change and swap
ranking uses dedicated `search_entity_order_key` / `search_value_order_key`
hooks instead; construction keys do not change local-search order.

Candidate, order, legality, and ownership callbacks may depend on all of the
solution. Construction scans and placements read the committed live state on
each pull, so a commit elsewhere can change the next placement. Completion
markers describe exact construction slots, not a cached phase-start solution.

## Assignment-Backed ScalarGroup Construction

Use assignment-backed grouped scalar construction when the model has nullable
scalar assignments where some slots are required, some values share capacity,
and construction should cover every required slot that has a doable candidate.

The solution points the macro at its scalar-group provider, and the model
declares a named assignment-backed `ScalarGroup`:

```rust
#[planning_solution(
    constraints = "define_constraints",
    scalar_groups = "scalar_groups"
)]
pub struct Schedule {
    #[problem_fact_collection]
    pub employees: Vec<Employee>,

    #[planning_entity_collection]
    pub shifts: Vec<Shift>,

    #[planning_score]
    pub score: Option<HardSoftScore>,
}

pub(super) fn scalar_groups() -> Vec<ScalarGroup<Schedule>> {
    vec![
        ScalarGroup::assignment(
            "required_shift_assignment",
            Schedule::shifts().scalar("employee_idx"),
        )
        .with_required_entity(required_shift)
        .with_capacity_key(employee_day_capacity)
        .with_entity_order(shift_order)
        .with_value_order(employee_preference),
    ]
}

fn required_shift(_schedule: &Schedule, _shift_idx: usize) -> bool {
    true
}

fn employee_day_capacity(
    schedule: &Schedule,
    shift_idx: usize,
    employee_idx: usize,
) -> Option<usize> {
    let shift = &schedule.shifts[shift_idx];
    shift
        .date
        .checked_mul(schedule.employees.len())
        .and_then(|base| base.checked_add(employee_idx))
}

fn shift_order(schedule: &Schedule, shift_idx: usize) -> i64 {
    i64::try_from(schedule.shifts[shift_idx].date).unwrap_or(i64::MAX)
}

fn employee_preference(
    schedule: &Schedule,
    shift_idx: usize,
    employee_idx: usize,
) -> i64 {
    let preferred = schedule.shifts[shift_idx].date % schedule.employees.len();
    let distance = (employee_idx + schedule.employees.len() - preferred)
        % schedule.employees.len();
    i64::try_from(distance).unwrap_or(i64::MAX)
}
```

The solver policy selects that group by name. The grouped scalar construction
path owns required-slot assignment; there is no separate coverage-specific
phase type:

```toml
[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "first_fit"
construction_obligation = "assign_when_candidate_exists"
group_name = "required_shift_assignment"
value_candidate_limit = 8
group_candidate_limit = 64
```

Required entities are handled before optional entities. One live placer cursor
owns the required pass and places one assignment per move, each scored
incrementally, in two passes over the required rows, scarcest first. The
direct pass gives each row its first free value, ordering values by how many
rows could still take them as counted when the pass starts. The augmenting
pass then places the rows left over, moving blockers along bounded augmenting
paths and recounting the value degrees after each placement. The cursor keeps
its row order, degrees and buffers across placements, so a placement costs
the rows it touches rather than the whole group.
Single-slot required work remains a bounded stream so `cheapest_insertion` and
weakest/strongest ordering keep their normal semantics.

Configured solver and phase limits remain binding during this required pass.
If a limit fires before every required slot is assigned, the solve ends as
`Failed` without publishing an incomplete best solution or snapshot. Pause,
cancel, deadline, and parent-yield control are polled during preprocessing and
expensive candidate pulls as well as at phase boundaries, and accepted work
commits immediately. Required assignments may displace optional occupants or
move required blockers through bounded augmenting paths. Optional assignments
remain score-improving only unless the model marks them required and
configuration uses `assign_when_candidate_exists`.

Keeping an optional assignment unassigned completes that anchor decision, not
the optional pass. Completed optional roots are skipped before reading their
candidate domains or generating moves, so an earlier kept-unassigned row cannot
consume the candidate budget intended for later rows. Completion recognizes the
exact assignment group slot, including kept-unassigned decisions; it does not
mark assigned occupants unavailable to later required augmenting rematches.
Candidate-backed grouped decisions instead complete their exact group slot and
the scalar slots covered by that decision.

### Assignment Limits

`ScalarGroupLimits` separates `value_candidate_limit`, `group_candidate_limit`,
`max_moves_per_step`, `max_augmenting_depth`, and `max_rematch_size`. Construction
config overrides its corresponding candidate limits and otherwise uses the
model's `ScalarGroup::with_limits(...)` values. Local search exposes
`value_candidate_limit` and `max_moves_per_step` through the configured
`grouped_scalar_move_selector`.

Assignment augmenting depth and sequence/position rematch size are model-owned
limits set through `with_limits`, not extra TOML selector fields. Stock defaults
are depth 3 and rematch size 4; rematch size is clamped to at least 2.

```rust
let group = ScalarGroup::assignment(
    "required_shift_assignment",
    Schedule::shifts().scalar("employee_idx"),
)
.with_limits(ScalarGroupLimits {
    max_augmenting_depth: Some(3),
    max_rematch_size: Some(4),
    ..ScalarGroupLimits::new()
});
```

## Dynamic Construction Primitives

Normal app models keep construction on `ScalarGroup::assignment(...)`,
`group_name`, and solver config. The grouped-scalar construction cursors and
assignment-stream types are runtime-internal; they are assembled through the
`pub(crate)` solver builder and are not importable from the public crate
surface. Required assignment construction streams state internally while the
stock runtime still owns the ordinary hard-first required-slot fill policy.

## Grouped Scalar Construction

Use candidate-backed grouped scalar construction when the legal assignment is a
custom bundle of scalar edits instead of one stock nullable-scalar assignment.

```toml
[[phases]]
type = "construction_heuristic"
construction_heuristic_type = "first_fit"
group_name = "task_operator_assignment"
value_candidate_limit = 32
group_candidate_limit = 128
```

`group_name` selects a named model-provided `ScalarGroup`.
`group_candidate_limit` caps normalized grouped candidates after SolverForge
removes illegal, duplicate, no-op, and non-frontier edits, and requires
`group_name`. Config limits override model-owned
`ScalarGroup::with_limits(...)` values.

## See Also

- [Local Search](/docs/solverforge/solver/local-search/) - improving the constructed solution
- [Scalar Move Selectors](/docs/solverforge/solver/scalar-move-selectors/) - grouped scalar local-search counterpart

## Runtime details

- **Optional construction progress**: keeping an optional assignment unassigned
  completes that decision, not the whole optional pass. Completed optional roots
  are skipped before candidate-domain reads and move generation, preserving the
  candidate budget for later rows; assigned occupants remain available to
  required augmenting rematches.
- **Construction control and progress**: generic and specialized construction
  share one lifecycle and phase-telemetry path, publish first work promptly,
  continue roughly once per second under verbose logging, poll control during
  expensive generation, and commit route counters atomically.
- **Required assignment cursor**: the default hard-first required pass places
  one assignment per move through the construction cursor, with incremental
  scoring: a direct pass over every required row, scarcest first, then an
  augmenting pass with bounded rematches for the rows left over.
- **Grouped-scalar construction policy**: applications drive grouped
  construction and repair through `ScalarGroup::assignment(...)`, grouped
  construction `group_name`, and `grouped_scalar_move_selector`. The
  grouped-scalar construction cursors remain solver-internal rather than a
  public import surface. Required assignment construction carries its
  generator state across placements.
- **Bounded Clarke-Wright savings**: `savings_neighbors = K` on a
  `list_clarke_wright` phase scores a pair only when one element is among the
  other's K nearest, so the savings list holds about K entries per element.
  With `EuclideanMetric` the stock profile finds neighbours on a spatial grid.
  With `phases` omitted, the default Clarke-Wright keeps 40 savings per element
  whenever the slot declares a savings neighbour hook.
- **Clarke-Wright completion**: `ListClarkeWright` completes unmatched
  route elements instead of dropping work when no saving merge can place them.
  When strict savings hooks leave more routes than a fixed fleet can take, it
  commits the routes that fit, and the default construction places the rest
  with `list_cheapest_insertion`.
