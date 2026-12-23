---
title: "List Variables"
linkTitle: "List Variables"
weight: 40
description: >
  Ordered sequence variables for routing, sequencing, and scheduling problems.
---

**List variables** model problems where the solver must determine the **order** of elements in a sequence — not just which value is assigned, but what comes before and after. This is essential for vehicle routing (stop ordering), job shop scheduling (operation sequencing), and similar problems.

SolverForge uses owner-held lists for ordered assignments. Scalar variables
model one direct assignment and do not have a chained predecessor mode.

## When to Use List Variables

Use list variables when:

- The order of assignments matters (routes, sequences)
- Each element belongs to exactly one list
- The solver needs to optimize both assignment and ordering

Use scalar planning variables when:

- Only the assignment matters, not the order
- Multiple entities can share the same value

## Stock Representation

The canonical sequence is a `Vec<usize>` on the owner entity. The indices
refer to the solution collection named by `element_collection`. This
complete vehicle-routing model keeps each vehicle's load and distance as
shadow state, refreshed after every route change.

`src/domain/mod.rs`:

<!-- rust: crate=routes file=src/domain/mod.rs -->
```rust
solverforge::planning_model! {
    root = "src/domain";

    mod model;

    pub use model::{Vehicle, VehicleRoutePlan, Visit};
}
```

`src/domain/model.rs`. A location is an index into the plan's distance
matrix; location 0 is the depot:

<!-- rust: crate=routes file=src/domain/model.rs -->
```rust
use solverforge::prelude::*;

#[planning_entity]
pub struct Visit {
    #[planning_id]
    pub id: usize,
    pub location: usize,
    pub demand: i64,
    #[inverse_relation_shadow_variable(source_variable_name = "visits")]
    pub vehicle: Option<usize>,
    #[previous_element_shadow_variable(source_variable_name = "visits")]
    pub previous_stop: Option<usize>,
    #[next_element_shadow_variable(source_variable_name = "visits")]
    pub next_stop: Option<usize>,
}

#[planning_entity]
pub struct Vehicle {
    #[planning_id]
    pub id: usize,
    pub capacity: i64,
    #[planning_list_variable(element_collection = "visits")]
    pub visits: Vec<usize>,
    pub load: i64,
    pub distance: i64,
}

#[planning_solution(constraints = "crate::constraints::define_constraints")]
#[shadow_variable_updates(
    list_owner = "vehicles",
    inverse_field = "vehicle",
    previous_field = "previous_stop",
    next_field = "next_stop",
    post_update_listener = "refresh_vehicle_totals"
)]
pub struct VehicleRoutePlan {
    pub distances: Vec<Vec<i64>>,
    #[planning_entity_collection]
    pub visits: Vec<Visit>,
    #[planning_entity_collection]
    pub vehicles: Vec<Vehicle>,
    #[planning_score]
    pub score: Option<HardSoftScore>,
}

impl VehicleRoutePlan {
    /// Recomputes one vehicle's load and its depot-to-depot distance.
    pub fn refresh_vehicle_totals(&mut self, vehicle_idx: usize) {
        let route = &self.vehicles[vehicle_idx].visits;
        let load = route.iter().map(|&visit| self.visits[visit].demand).sum();
        let mut distance = 0;
        let mut at = 0;
        for &visit in route {
            let next = self.visits[visit].location;
            distance += self.distances[at][next];
            at = next;
        }
        distance += self.distances[at][0];
        let vehicle = &mut self.vehicles[vehicle_idx];
        vehicle.load = load;
        vehicle.distance = distance;
    }
}
```

The list variable stores visit indices, not `Visit` structs. `Visit` is a
planning entity without planning variables only so its fields can carry the
shadow attributes; the solver assigns nothing on it. The shadow updates keep each visit's `vehicle`, `previous_stop` and `next_stop` in step
with the owner lists, and `post_update_listener` names a solution method the
score director calls with the owner index after each change, so constraints
can read `load` and `distance` from the vehicle itself.

`src/constraints.rs`:

<!-- rust: crate=routes file=src/constraints.rs -->
```rust
use solverforge::prelude::*;

use crate::domain::{Vehicle, VehicleRoutePlan, Visit};

pub fn define_constraints() -> impl ConstraintSet<VehicleRoutePlan, HardSoftScore> {
    type Streams = ConstraintFactory<VehicleRoutePlan, HardSoftScore>;

    (
        Streams::new()
            .for_each(VehicleRoutePlan::visits())
            .filter(|visit: &Visit| visit.vehicle.is_none())
            .penalize(HardSoftScore::ONE_HARD)
            .named("Unassigned visit"),
        Streams::new()
            .for_each(VehicleRoutePlan::vehicles())
            .filter(|vehicle: &Vehicle| vehicle.load > vehicle.capacity)
            .penalize(hard_weight(|vehicle: &Vehicle| {
                HardSoftScore::of_hard(vehicle.load - vehicle.capacity)
            }))
            .named("Capacity"),
        Streams::new()
            .for_each(VehicleRoutePlan::vehicles())
            .penalize(|vehicle: &Vehicle| HardSoftScore::of_soft(vehicle.distance))
            .named("Distance"),
    )
}
```

This program scores a fixed plan: one vehicle of capacity 3 serves visits 0
and 1 (demand 2 each), and visit 2 is on no route. Its load and distance
start at zero; analysis refreshes them through the listener:

<!-- rust: crate=routes file=src/main.rs -->
```rust
mod constraints;
mod domain;

use domain::{Vehicle, VehicleRoutePlan, Visit};
use solverforge::Analyzable;

fn visit(id: usize, location: usize) -> Visit {
    Visit { id, location, demand: 2, vehicle: None, previous_stop: None, next_stop: None }
}

fn main() {
    let plan = VehicleRoutePlan {
        distances: vec![
            vec![0, 4, 5, 9],
            vec![4, 0, 3, 7],
            vec![5, 3, 0, 6],
            vec![9, 7, 6, 0],
        ],
        visits: vec![visit(0, 1), visit(1, 2), visit(2, 3)],
        vehicles: vec![Vehicle { id: 0, capacity: 3, visits: vec![0, 1], load: 0, distance: 0 }],
        score: None,
    };

    let analysis = plan.analyze();
    println!("score: {}", analysis.score);
    for constraint in &analysis.constraints {
        println!("{}: {} ({} matches)", constraint.name, constraint.score, constraint.match_count);
    }
}
```

`cargo run` prints:

<!-- rust: crate=routes output -->
```text
score: -2hard/-12soft
Unassigned visit: -1hard/0soft (1 matches)
Capacity: -1hard/0soft (1 matches)
Distance: 0hard/-12soft (1 matches)
```

The route depot → 1 → 2 → depot is 4 + 3 + 5 = 12, its load 4 exceeds the
capacity by 1, and visit 2 has no `vehicle`.

## Solution-Side Trait Bounds

Some list-variable helpers, distance meters, or route utilities need more from
the planning solution than the base `PlanningSolution` contract. Name that
extra trait with `solution_trait = "crate::routing::RouteContext"` on
`#[planning_list_variable]`; generated stock list helpers then require the
solution to implement it. Use `solution_trait` only when stock list-variable
helpers must see an explicit extra trait on the solution type.

## CVRP Route Profile

Use capacity, travel and time windows to build routes. [Vehicle routes](/docs/solverforge/modeling/vehicle-routes/#cvrp-route-profile).

## Custom Route Construction Hooks

Supply your own route metric or savings neighbours. [Vehicle routes](/docs/solverforge/modeling/vehicle-routes/#custom-route-construction-hooks).

## Ownership and Precedence Hooks

Fix an owner or require one task to follow another. [Ownership and precedence](/docs/solverforge/modeling/precedence/#ownership-and-precedence-hooks).

### Precedence Makespan Scoring

See how a delayed predecessor changes the last finish time. [Read Precedence Makespan Scoring →](/docs/solverforge/modeling/precedence/#precedence-makespan-scoring).

## Element Groups

Keep pickups and deliveries together and in order. [Pickups and deliveries](/docs/solverforge/modeling/element-groups/#element-groups).

## Stable Element Source Identity

Generated `usize` list models bind declared elements by a stable source key.
Construction uses that identity for declaration order, ownership, precedence,
candidate tracing, and static/dynamic parity; it does not fall back to payload
equality or hashing. Duplicate declarations, unknown or duplicate assigned
values, and inconsistent precedence successors fail when the reached
construction node binds its source.

If you build specialized list phases through lower-level APIs, supply the
required `element_source_key` explicitly. Multiple phases targeting the same
slot reuse the frozen declaration binding but refresh current assignments before
each phase, so later construction cannot reinsert work committed earlier.

## Shadow Updates

Recompute positions and times after an insertion or removal. [Positions and arrival times](/docs/solverforge/modeling/list-shadows/#shadow-updates).

### Cascading Shadows Across Lists

Propagate a change when a job moves between owners. [Read Cascading Shadows Across Lists →](/docs/solverforge/modeling/list-shadows/#cascading-shadows-across-lists).

### Joint Groups

Update related visits together. [Read Joint Groups →](/docs/solverforge/modeling/list-shadows/#joint-groups).

## Generated Runtime Surface

Generated list mutation helpers such as `list_len_static()`,
`element_count()`, and `assign_element()` are not part of the user-facing
model API. Keep application code on the public modeling,
constraint-stream, descriptor, solver, and configuration APIs instead of
calling hidden runtime operations directly.

The generated model publishes typed slot declarations to the runtime compiler.
The compiler validates access operations, distance/route/precedence bundles,
stable sources, and configured selector requirements once, then freezes the
result for the solve. Dynamic binding models declare the corresponding list
access and metadata capability bundles explicitly and enter the same graph.

For constraints over list-owner entities, start from the generated solution
source method and let the stream API preserve source ownership, as the
vehicle-routing constraints above do with `VehicleRoutePlan::vehicles()`.

## List Moves

The solver uses specialized moves for list variables:

| Move                | Description                                                        |
| ------------------- | ------------------------------------------------------------------ |
| `ListChangeMove`    | Move an element from one list to another (or within the same list) |
| `ListSwapMove`      | Swap two elements between or within lists                          |
| `ListPermuteMove`   | Permute a contiguous window inside one list                        |
| `ListReverseMove`   | Reverse a subsequence within a list                                |
| `SublistChangeMove` | Move a contiguous subsequence to another position                  |
| `SublistSwapMove`   | Swap two contiguous subsequences                                   |
| `KOptMove`          | K-opt style moves for routing problems                             |
| `ListRuinMove`      | Remove list elements and reinsert them (list ruin-and-recreate)    |
| precedence support  | Critical-path precedence repairs for list variables with precedence hooks |
| group change / swap | Move a whole element group to one owner, or exchange two groups (lists with `element_group_fn`) |

## Nearby and K-Opt Search

List-heavy problems often use nearby selectors or k-opt search. In config-driven
solving, that is expressed through `move_selector` variants such as:

- `nearby_list_change_move_selector`
- `nearby_list_swap_move_selector`
- `list_permute_move_selector`
- `list_precedence_move_selector`
- `k_opt_move_selector`
- `list_ruin_move_selector`
- `list_group_change_move_selector` and `list_group_swap_move_selector`, for
  lists with element groups

For ruin-and-recreate search, the current runtime samples only non-empty list
owners for the ruin step. That keeps a vehicle with no visits, or a machine
with no queued jobs, from using a local-search attempt that cannot remove
anything. Recreate reads from the constraints how edits to different lists
interact: when every constraint scores single entities (route distance, route
load) or counts which values the lists hold (every element assigned once), it
re-tries only the list its last placement changed instead of every list each
round, and places exactly what full rounds place. A constraint that compares
lists with each other, such as a balance across routes, keeps the full rounds.
See [List Ruin](/docs/solverforge/solver/list-move-selectors/#list-ruin) for
which lists recreate tries.

## See Also

- [Moves](/docs/solverforge/solver/moves/) — Move types including list-specific moves
- [Planning Entities](/docs/solverforge/modeling/planning-entities/) — Shadow variable attributes
- [SolverForge Deliveries Use Case](/docs/getting-started/solverforge-deliveries-use-case/) — List-variable vehicle routing with road-network scoring
- [SolverForge FSR Use Case](/docs/getting-started/solverforge-fsr-use-case/) — List-variable technician routing with skills, parts, and route geometry

## Runtime details

- **One sequence model**: planning list variables are the canonical model for
  routes and ordered assignments. They own the sequence directly and retain
  inverse, index, previous, next, custom, cascading, and piggyback shadows.
  Scalar variables remain direct single-slot assignments; the former
  predecessor-chain surface and its chain-only anchor shadow are no longer
  part of the public runtime.
