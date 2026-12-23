---
title: "Positions and arrival times"
description: "Update derived state after an insertion, removal or change of owner."
---

## Shadow Updates

Previous, next, index, inverse, and aggregate views are derived from the owner
list. Configure them on the planning solution with
`#[shadow_variable_updates(...)]` plus matching shadow fields on the relevant
entity types. For example, an element field declared as
`#[index_shadow_variable(source_variable_name = "visits")]` with type
`Option<usize>` is maintained by
`#[shadow_variable_updates(list_owner = "routes", index_field = "index")]` on
the planning solution.

Stock list solving does **not** require shadow updates. Add them only when your
domain model needs derived state such as owner/index lookup, previous/next
pointers, or per-route aggregates. When you do configure them, the canonical
`ScoreDirector` invokes
those solution hooks automatically.

Element streams can read those maintained shadows directly. Generated sources
for shadow-bearing `#[problem_fact_collection]` and
`#[planning_list_element_collection]` rows carry a change source rather than
remaining static. Before an owner edit, the director retracts its element rows
with their old shadows; after the edit it refreshes shadows and reinserts the
owner and its current elements. Elements that leave all lists have their
configured inverse, index, previous, and next fields cleared and are reinserted
as unassigned. Full shadow refresh clears those fields on every element before
visiting owners, so an unassigned element cannot retain stale topology.

`planning_model!` and `#[planning_solution]` generate the
`PlanningSolution::list_shadow_elements`, `clear_list_shadows`, and
`list_shadow_source` hooks for configured element-shadow writes, including
cascading updates. Hand-written solution implementations must supply the same
reporting contract when their owner updates write element rows. Custom moves
must pair before/after owner notifications for both edits and undo; changing
shadow fields behind the director bypasses incremental stream maintenance.

### Cascading Shadows Across Lists

A cascading shadow is an element value computed from the element's previous
element in its list and from elements it waits on, which other owners' lists
may hold: a start time with precedence across machines, employees or
vehicles. Declare the field, the per-element compute and the dependencies on
`#[shadow_variable_updates]`, and SolverForge owns the ordering, propagation
and change reporting.

`src/domain/mod.rs`:

<!-- rust: crate=shop file=src/domain/mod.rs -->
```rust
solverforge::planning_model! {
    root = "src/domain";

    mod model;

    pub use model::{Machine, Shop, Task};
}
```

`src/domain/model.rs`. A task starts once the previous task on its machine and
the task it waits on have ended:

<!-- rust: crate=shop file=src/domain/model.rs -->
```rust
use solverforge::prelude::*;

#[planning_entity]
pub struct Machine {
    #[planning_id]
    pub id: usize,
    #[planning_list_variable(element_collection = "tasks")]
    pub tasks: Vec<usize>,
}

#[problem_fact]
pub struct Task {
    #[planning_id]
    pub id: usize,
    pub duration: i64,
    pub waits_on: Option<usize>,
    pub machine: Option<usize>,
    pub previous: Option<usize>,
    pub next: Option<usize>,
    pub start: Option<i64>,
}

#[planning_solution(constraints = "crate::constraints::define_constraints")]
#[shadow_variable_updates(
    list_owner = "machines",
    inverse_field = "machine",
    previous_field = "previous",
    next_field = "next",
    cascading_field = "start",
    cascading_compute = "compute_start",
    cascading_dependencies = "task_dependencies"
)]
pub struct Shop {
    #[planning_entity_collection]
    pub machines: Vec<Machine>,
    #[problem_fact_collection]
    pub tasks: Vec<Task>,
    #[planning_score]
    pub score: Option<HardSoftScore>,
}

impl Shop {
    fn end(&self, task: usize) -> Option<i64> {
        let task = &self.tasks[task];
        task.start.map(|start| start + task.duration)
    }

    /// After the previous task on the machine and the task it waits on.
    pub fn compute_start(&self, task: usize) -> Option<i64> {
        let mut start = 0;
        if let Some(previous) = self.tasks[task].previous {
            start = start.max(self.end(previous)?);
        }
        if let Some(dependency) = self.tasks[task].waits_on {
            start = start.max(self.end(dependency)?);
        }
        Some(start)
    }

    pub fn task_dependencies(&self, task: usize) -> Option<usize> {
        self.tasks[task].waits_on
    }
}
```

- `cascading_field` names an `Option<_>` element field; its value type must
  implement `PartialEq`.
- `cascading_compute` names a solution method
  `fn(&self, element: usize) -> Option<_>`. It runs only for an element held
  by a list, after the previous element in that list and every dependency
  hold their final values for the move.
- `cascading_dependencies` (optional) names a solution method returning the
  elements `element` waits on, as any `IntoIterator<Item = usize>` (an
  `Option<usize>`, a slice, a `Vec`). Dependencies are problem facts; moves
  never change them, and a problem change that does is applied through a
  reset.
- `cascading_peers` (optional) names the elements computed together with
  `element`; see [Joint Groups](#joint-groups).
- `inverse_field`, `previous_field` and `next_field` are required.
  `cascading_listener`, `post_update_listener`, `entity_aggregate` and
  `entity_compute` cannot be combined with a cascading shadow: they run per
  changed owner and would not see the values a move changes in other owners'
  lists.

`src/constraints.rs` penalizes an unscheduled task and every task's end:

<!-- rust: crate=shop file=src/constraints.rs -->
```rust
use solverforge::prelude::*;

use crate::domain::{Shop, Task};

pub fn define_constraints() -> impl ConstraintSet<Shop, HardSoftScore> {
    type Streams = ConstraintFactory<Shop, HardSoftScore>;

    (
        Streams::new()
            .for_each(Shop::tasks())
            .filter(|task: &Task| task.start.is_none())
            .penalize(HardSoftScore::ONE_HARD)
            .named("Unscheduled task"),
        Streams::new()
            .for_each(Shop::tasks())
            .penalize(|task: &Task| {
                HardSoftScore::of_soft(task.start.map_or(0, |start| start + task.duration))
            })
            .named("Task end"),
    )
}
```

`src/main.rs` puts a long task on the saw in front of the cut, through the
same score-director notifications the solver sends for every move:

<!-- rust: crate=shop file=src/main.rs -->
```rust
mod constraints;
mod domain;

use constraints::define_constraints;
use domain::{Machine, Shop, Task};
use solverforge::ScoreDirector;

fn task(id: usize, duration: i64, waits_on: Option<usize>) -> Task {
    Task { id, duration, waits_on, machine: None, previous: None, next: None, start: None }
}

fn starts(shop: &Shop) -> Vec<Option<i64>> {
    shop.tasks.iter().map(|task| task.start).collect()
}

fn main() {
    // The saw cuts (task 0); the mill mills the cut part (task 1, which waits
    // on task 0), then drills (task 2). Task 3 is on no machine yet.
    let shop = Shop {
        machines: vec![
            Machine { id: 0, tasks: vec![0] },
            Machine { id: 1, tasks: vec![1, 2] },
        ],
        tasks: vec![task(0, 4, None), task(1, 3, Some(0)), task(2, 2, None), task(3, 10, None)],
        score: None,
    };

    let mut director = ScoreDirector::new(shop, define_constraints());
    println!("{} {:?}", director.calculate_score(), starts(director.working_solution()));

    // Put task 3 on the saw, in front of the cut.
    director.before_variable_changed(0, 0);
    director.working_solution_mut().machines[0].tasks.insert(0, 3);
    director.after_variable_changed(0, 0);
    println!("{} {:?}", director.calculate_score(), starts(director.working_solution()));
}
```

`cargo run` prints:

<!-- rust: crate=shop output -->
```text
-1hard/-20soft [Some(0), Some(4), Some(7), None]
0hard/-60soft [Some(10), Some(14), Some(17), Some(0)]
```

Changing the saw's list moved the milling and drilling on the mill: the
milling waits on the cut, which now ends at 14.

After each move the score director recomputes the downstream cone of the
changed elements in dependency order: each element once, after its inputs,
and only when an input changed, so propagation stops where a value is
unchanged. Every element whose value changes is rescored exactly once, and so
is every element whose owner, previous or next element changes (or whose
index changes, when `index_field` is configured); the other elements keep
their stream rows, so a change near the end of a long route rescores only
what it touches. An element in no list, or on a dependency cycle a move
creates (a task that waits on a task queued after it), is unset (`None`),
which constraints can penalize. Models without a cascading shadow compile
none of this into their move path.

### Joint Groups

Some elements in different lists must be timed together: a job that needs two
technicians starts when the later of them arrives, so each technician's visit
waits on the other's arrival. Declaring that as two dependencies would be a
cycle. Declare the visits peers with `cascading_peers` instead.

`src/domain/mod.rs`:

<!-- rust: crate=crew file=src/domain/mod.rs -->
```rust
solverforge::planning_model! {
    root = "src/domain";

    mod model;

    pub use model::{Crew, Technician, Visit};
}
```

`src/domain/model.rs`:

<!-- rust: crate=crew file=src/domain/model.rs -->
```rust
use solverforge::prelude::*;

#[planning_entity]
pub struct Technician {
    #[planning_id]
    pub id: usize,
    #[planning_list_variable(element_collection = "visits")]
    pub visits: Vec<usize>,
}

#[problem_fact]
pub struct Visit {
    #[planning_id]
    pub id: usize,
    pub duration: i64,
    /// The other visits of the same job, made by other technicians.
    pub partners: Vec<usize>,
    pub technician: Option<usize>,
    pub previous: Option<usize>,
    pub next: Option<usize>,
    pub start: Option<i64>,
}

#[planning_solution(constraints = "crate::constraints::define_constraints")]
#[shadow_variable_updates(
    list_owner = "technicians",
    inverse_field = "technician",
    previous_field = "previous",
    next_field = "next",
    cascading_field = "start",
    cascading_compute = "compute_start",
    cascading_peers = "visit_partners"
)]
pub struct Crew {
    #[planning_entity_collection]
    pub technicians: Vec<Technician>,
    #[problem_fact_collection]
    pub visits: Vec<Visit>,
    #[planning_score]
    pub score: Option<HardSoftScore>,
}

impl Crew {
    /// When the technician can be at the visit: one unit of travel after the
    /// previous visit ends.
    fn arrival(&self, visit: usize) -> Option<i64> {
        match self.visits[visit].previous {
            Some(previous) => {
                let previous = &self.visits[previous];
                Some(previous.start? + previous.duration + 1)
            }
            None => Some(0),
        }
    }

    /// When the last assigned technician of the job arrives.
    pub fn compute_start(&self, visit: usize) -> Option<i64> {
        let mut start = self.arrival(visit)?;
        for &partner in &self.visits[visit].partners {
            if self.visits[partner].technician.is_some() {
                start = start.max(self.arrival(partner)?);
            }
        }
        Some(start)
    }

    pub fn visit_partners(&self, visit: usize) -> Vec<usize> {
        self.visits[visit].partners.clone()
    }
}
```

`src/constraints.rs`:

<!-- rust: crate=crew file=src/constraints.rs -->
```rust
use solverforge::prelude::*;

use crate::domain::{Crew, Visit};

pub fn define_constraints() -> impl ConstraintSet<Crew, HardSoftScore> {
    type Streams = ConstraintFactory<Crew, HardSoftScore>;

    (
        Streams::new()
            .for_each(Crew::visits())
            .filter(|visit: &Visit| visit.start.is_none())
            .penalize(HardSoftScore::ONE_HARD)
            .named("Unscheduled visit"),
        Streams::new()
            .for_each(Crew::visits())
            .penalize(|visit: &Visit| {
                HardSoftScore::of_soft(visit.start.map_or(0, |start| start + visit.duration))
            })
            .named("Visit end"),
    )
}
```

`src/main.rs` gives Ann a long visit before the joint one:

<!-- rust: crate=crew file=src/main.rs -->
```rust
mod constraints;
mod domain;

use constraints::define_constraints;
use domain::{Crew, Technician, Visit};
use solverforge::ScoreDirector;

fn visit(id: usize, duration: i64, partners: &[usize]) -> Visit {
    Visit {
        id,
        duration,
        partners: partners.to_vec(),
        technician: None,
        previous: None,
        next: None,
        start: None,
    }
}

fn starts(crew: &Crew) -> Vec<Option<i64>> {
    crew.visits.iter().map(|visit| visit.start).collect()
}

fn main() {
    // Visits 2 and 3 are one job for two technicians. Ann makes visit 0, then
    // visit 2; Bob starts with visit 3. Visit 4 is on no route yet.
    let crew = Crew {
        technicians: vec![
            Technician { id: 0, visits: vec![0, 2] },
            Technician { id: 1, visits: vec![3, 1] },
        ],
        visits: vec![
            visit(0, 4, &[]),
            visit(1, 3, &[]),
            visit(2, 6, &[3]),
            visit(3, 6, &[2]),
            visit(4, 10, &[]),
        ],
        score: None,
    };

    let mut director = ScoreDirector::new(crew, define_constraints());
    director.calculate_score();
    println!("{:?}", starts(director.working_solution()));

    // Ann makes the long visit 4 first.
    director.before_variable_changed(0, 0);
    director.working_solution_mut().technicians[0].visits.insert(0, 4);
    director.after_variable_changed(0, 0);
    director.calculate_score();
    println!("{:?}", starts(director.working_solution()));
}
```

`cargo run` prints:

<!-- rust: crate=crew output -->
```text
[Some(0), Some(12), Some(5), Some(5), None]
[Some(11), Some(23), Some(16), Some(16), Some(0)]
```

Bob reaches the joint job at 0 but waits for Ann, who arrives at 5; once Ann
makes visit 4 first she arrives at 16, and Bob's joint visit and the visit
after it move with her.

Peers are joined transitively into a joint group, and propagation treats the
group as one node: it waits until the previous element and every dependency
of every member hold their final values, then computes the members once each,
in ascending element order. A member's compute may read those inputs of its
peers; it must not read a peer's cascading value, which is being computed in
the same step. Peers are problem facts, like dependencies. A group whose
members wait on each other through their lists (two members on one route, or
a member after an element that waits on its peer) is a cycle, and its members
are unset. A model without peers maps every element to its own node and pays
nothing for the feature.

[Return to the guide](/docs/solverforge/modeling/list-variables/).

## Runtime details

- **List-shadow scoring**: inverse, index, previous, and next shadow writes
  retract and reinsert element rows, including clearing elements that leave all
  lists. Constraints over those rows observe the updated shadows.
- **Cascading list shadows**: `cascading_field`, `cascading_compute`, and
  `cascading_dependencies` keep a value such as a start time correct across
  owners after every move, recomputing only the changed elements' downstream
  cone and rescoring only rows whose value or list structure changed;
  `cascading_peers` computes joint groups together.
