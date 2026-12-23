---
title: "Pickups and deliveries"
description: "Keep the stops of one job together and in order."
---

## Element Groups

Some elements must travel together: the pick-up and drop-off of one ride, or
every stop of a multi-stop job. Name a hook with
`element_group_fn` on `#[planning_list_variable]`. It has the signature
`fn(&Solution, usize, &mut Vec<usize>)` and appends the members of the
element's group, in order and including the element, or nothing for an element
without a group. Only groups of two or more members count, and every member
must report the same group; a conflicting answer panics. Groups are read once
per step and once per construction phase.

`src/domain/mod.rs`:

<!-- rust: crate=rides file=src/domain/mod.rs -->
```rust
solverforge::planning_model! {
    root = "src/domain";

    mod model;

    pub use model::{Rides, Stop, Vehicle};
}
```

`src/domain/model.rs`. Ride `r` is stops `2r` (pick-up) and `2r + 1`
(drop-off); a stop without a ride is a single stop:

<!-- rust: crate=rides file=src/domain/model.rs -->
```rust
use solverforge::prelude::*;

#[problem_fact]
pub struct Stop {
    #[planning_id]
    pub id: usize,
    pub ride: Option<usize>,
    pub pickup: bool,
    pub location: i64,
    pub vehicle: Option<usize>,
    pub index: Option<usize>,
    pub previous: Option<usize>,
}

#[planning_entity]
pub struct Vehicle {
    #[planning_id]
    pub id: usize,
    #[planning_list_variable(element_collection = "stops", element_group_fn = "ride_stops")]
    pub stops: Vec<usize>,
}

/// A ride's pick-up and drop-off, in that order; a single stop has no group.
pub(super) fn ride_stops(plan: &super::Rides, stop: usize, members: &mut Vec<usize>) {
    if let Some(ride) = plan.stops[stop].ride {
        members.extend([2 * ride, 2 * ride + 1]);
    }
}

#[planning_solution(constraints = "crate::constraints::define_constraints")]
#[shadow_variable_updates(
    list_owner = "vehicles",
    inverse_field = "vehicle",
    index_field = "index",
    previous_field = "previous"
)]
pub struct Rides {
    #[planning_entity_collection]
    pub vehicles: Vec<Vehicle>,
    #[problem_fact_collection]
    pub stops: Vec<Stop>,
    #[planning_score]
    pub score: Option<HardSoftScore>,
}
```

A group's members always share one owner. Their order within the route is
the model's business: a single-element move may reorder a grouped stop inside
its route, so the constraints below penalize a drop-off before its pick-up.

`src/constraints.rs`:

<!-- rust: crate=rides file=src/constraints.rs -->
```rust
use solverforge::prelude::*;
use solverforge::stream::joiner::equal_bi;

use crate::domain::{Rides, Stop};

pub fn define_constraints() -> impl ConstraintSet<Rides, HardSoftScore> {
    type Streams = ConstraintFactory<Rides, HardSoftScore>;

    (
        Streams::new()
            .for_each(Rides::stops())
            .filter(|stop: &Stop| stop.vehicle.is_none())
            .penalize(HardSoftScore::ONE_HARD)
            .named("Unassigned stop"),
        Streams::new()
            .for_each(Rides::stops())
            .filter(|stop: &Stop| stop.pickup)
            .join((
                Streams::new().for_each(Rides::stops()),
                equal_bi(|pickup: &Stop| pickup.ride, |stop: &Stop| stop.ride),
            ))
            .filter(|pickup: &Stop, dropoff: &Stop| !dropoff.pickup && pickup.index > dropoff.index)
            .penalize(HardSoftScore::ONE_HARD)
            .named("Drop-off before pick-up"),
        Streams::new()
            .for_each(Rides::stops())
            .join((
                Streams::new().for_each(Rides::stops()),
                equal_bi(|stop: &Stop| stop.previous, |before: &Stop| Some(before.id)),
            ))
            .penalize(|stop: &Stop, before: &Stop| {
                HardSoftScore::of_soft((stop.location - before.location).abs())
            })
            .named("Driving"),
        Streams::new()
            .for_each(Rides::stops())
            .filter(|stop: &Stop| stop.vehicle.is_some() && stop.previous.is_none())
            .penalize(|stop: &Stop| HardSoftScore::of_soft(stop.location.abs()))
            .named("Leaving the depot"),
    )
}
```

`src/main.rs` solves three rides and one single stop on a line with the
default policy, which constructs a grouped list with `list_cheapest_insertion`
and searches it with group moves among the other list families:

<!-- rust: crate=rides file=src/main.rs -->
```rust
mod constraints;
mod domain;

use domain::{Rides, Stop, Vehicle};
use solverforge::SolverConfig;

fn stop(id: usize, ride: Option<usize>, location: i64) -> Stop {
    let pickup = ride.is_some() && id % 2 == 0;
    Stop { id, ride, pickup, location, vehicle: None, index: None, previous: None }
}

const CONFIG: &str = r#"
random_seed = 7
move_thread_count = "none"

[termination]
step_count_limit = 200
"#;

fn main() {
    let mut stops = Vec::new();
    for (ride, (from, to)) in [(5, 60), (70, 12), (33, 90)].into_iter().enumerate() {
        stops.push(stop(2 * ride, Some(ride), from));
        stops.push(stop(2 * ride + 1, Some(ride), to));
    }
    stops.push(stop(6, None, 25));
    let plan = Rides {
        vehicles: (0..2).map(|id| Vehicle { id, stops: Vec::new() }).collect(),
        stops,
        score: None,
    };

    let config = SolverConfig::from_toml_str(CONFIG).expect("config parses");
    let solved = plan.solve_with_config(config).expect("solve completes");
    println!("score {:?}", solved.score);
    for vehicle in &solved.vehicles {
        println!("vehicle {}: {:?}", vehicle.id, vehicle.stops);
    }
}
```

`cargo run` prints:

<!-- rust: crate=rides output -->
```text
score Some(HardSoftScore(0, -168))
vehicle 0: [0, 6, 4, 5, 2, 1, 3]
vehicle 1: []
```

Every ride rides one vehicle, pick-up first, with other stops between its
members: ride 2 (stops 4 and 5) sits inside ride 0, as a shared ride needs.

The stock list moves respect groups:

- `list_group_change_move_selector` moves a whole group to positions of one
  owner, its own included; `max_member_distance` caps the positions from one
  member to the next.
- `list_group_swap_move_selector` exchanges two groups of the same size on
  different owners, member slot for member slot.
- `list_ruin_move_selector` ruins whole groups and recreates them in one pass,
  each group jointly at its best placement given the groups placed before it.
- `list_cheapest_insertion` and `list_regret_insertion` place a group as one
  unit. A member is never placed alone, and members already assigned pin the
  rest of their group to that owner.
- The single-element list moves keep a grouped element on its owner, so they
  can reorder it within its route but never split a group.

A group moves only to an owner that every member allows under
`element_owner_fn` and that is not pinned. Placing a group of `m` members
jointly tries O(L^m) position tuples per owner; `max_member_distance` and
`max_group_owners` (an owner shortlist, by best contiguous fit) bound it. See
[List Move Selectors](/docs/solverforge/solver/list-move-selectors/#element-groups)
for the selectors and their defaults.

`element_group_fn` cannot be combined with precedence hooks, and
`list_round_robin`, `list_clarke_wright` and the global `first_fit` and
`cheapest_insertion` construction reject a list with groups, since they place
elements one at a time. A list without the hook compiles none of this.

[Return to the guide](/docs/solverforge/modeling/list-variables/).

## Runtime details

- **List element groups**: `element_group_fn` on a list variable declares
  elements that share one owner, such as a pick-up and its drop-off. Group
  change, group swap, grouped ruin, and joint insertion construction move them
  as units, bounded by `max_member_distance` and `max_group_owners`.
