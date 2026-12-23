---
title: "Constraint Streams"
linkTitle: "Constraint Streams"
weight: 10
description: >
  Declarative constraint definition using the stream API.
---

Constraint streams are the primary way to define constraints in SolverForge.
They provide a pipeline-style API where you select entities or facts, transform
the stream, and terminate with a scoring impact.

## Defining Constraints

The examples on this page use the
[example model](/docs/solverforge/constraints/#example-model) and compile in
its `src/examples.rs`.

Constraints are defined as a function that returns a constraint set, usually a
tuple of fluent terminal constraints. The `#[planning_solution]` macro wires
this up automatically. Use `#[solverforge_constraints]` when the function owns
reusable stream bindings or grouped chains that should be compiled as one
shared retained node.

<!-- rust: crate=schedule in=example -->
```rust
use solverforge::prelude::*;
use solverforge::stream::{joiner::*, ConstraintFactory};

#[solverforge_constraints]
fn define_constraints() -> impl ConstraintSet<Schedule, HardSoftScore> {
    let factory = ConstraintFactory::<Schedule, HardSoftScore>::new();

    (
        factory.for_each(Schedule::shifts())
            .filter(|shift| shift.employee_idx.is_none())
            .penalize(HardSoftScore::ONE_HARD)
            .named("Unassigned shift"),
    )
}
```

Each constraint builder chain finalizes through `.named()`. Direct pair
scoring, chained joins, existence, flattening, and unary complemented grouping
execute over concrete `stream::relational::operator` trees and the generic
`constraint::relational::OperatorTerminal`; unary scoring keeps its fluent
terminal. Return terminals as a tuple; SolverForge implements `ConstraintSet`
for singleton incremental constraints and for nested typed constraint sets,
with tuple support up to 32 members.

## Source Operations

### Generated Source Methods

Generated solution source methods select all items from a solution collection
and carry hidden source metadata for localized incremental scoring.

<!-- rust: crate=schedule in=example -->
```rust
let shifts = Streams::new().for_each(Schedule::shifts());
let employees = Streams::new().for_each(Schedule::employees());
```

These should be the default source arguments for planning entity and problem fact
collections. See [Constraint Factory Methods](/docs/solverforge/constraints/constraint-factory-methods/)
for the generated method contract.

### `for_each`

`for_each` starts a stream from a collection extractor. Pass the generated
source methods such as `Schedule::shifts()` for model collections. A closure or
plain `fn` item is not a stream source; a hand-written extractor wraps a
`fn` pointer with `source(...)` and states how its rows change:

<!-- rust: crate=schedule in=example -->
```rust
use solverforge::stream::{source, ChangeSource};

fn rows(schedule: &Schedule) -> &[Unavailability] {
    &schedule.unavailability
}

Streams::new().for_each(source(rows as fn(&Schedule) -> &[Unavailability], ChangeSource::Static))
```

## Intermediate Operations

| Operation | Purpose |
| --------- | ------- |
| `filter` | Keep only matches that satisfy a predicate |
| `join` | Combine sources; chained `.join((target, equal_on(left_row_key, right_leaf_key)))` adds relationships with independent key domains |
| `project` | Create retained scoring-only rows |
| `flatten_last` | Expand a collection carried by the last joined item |
| `group_by` | Group unary rows, projected rows, or cross-join pairs and apply a collector |
| `balance` | Score load balance without manual grouped unfairness logic |
| `complement` | Fill missing grouped keys from a generated fact or entity source after unary, projected, or direct cross-join grouping |
| `if_exists` / `if_not_exists` | Keep rows based on matching rows in another collection |

`Tri`, `Quad`, and `Penta` streams group directly after their joins with
`.group_by(key, collector)`: the key closure takes one entity argument per
binding, collector mappers take the borrowed tuple, and grouped terminals
receive `(&key, &result)`. The
[Shift-Group Uniformity](/docs/solverforge/constraints/shift-group-uniformity/)
worked example builds one end to end: assignments joined to shifts and
employees, grouped per shift or per time/location block, scoring mixed shift
groups with a medium penalty.

### `filter`

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .filter(|shift: &Shift| shift.employee_idx.is_none())
```

### `join`

`join` dispatches on the target shape. Fluent right-hand collection targets
implement `CollectionExtract`, including generated sources and filtered unary
streams. Arbitrary joined, projected, grouped, or complemented producers are
not interchangeable fluent targets; compatible derived producers can be inputs
on either side of a low-level `JoinNode`.

#### Unary source membership before equality keys

On the first unary keyed equality cross-join (`join((target, equal_bi(...)))`),
an accumulated left unary filter excludes rows before key extraction, index
insertion, and pair creation. A filtered unary right target preserves its own
source membership. Put nullable-row filters on each unary input whose keys
require an assignment:

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .filter(|shift: &Shift| shift.employee_idx.is_some())
    .join((
        Streams::new()
            .for_each(Schedule::unavailability())
            .filter(|u: &Unavailability| u.date < 7),
        equal_bi(
            |shift: &Shift| shift.employee_idx.expect("filtered assigned shift"),
            |u: &Unavailability| u.employee_idx,
        ),
    ))
    .penalize(HardSoftScore::ONE_HARD)
    .named("Assigned employee unavailable this week")
```

Original source indexes and change metadata survive incremental transitions
into and out of membership. A filter after the join operates on joined rows;
it cannot protect a key extractor from an excluded unary row. This left-source
pushdown does **not** apply to comparison, overlap, composed-condition,
predicate, or same-source self-join dispatch. In particular,
`equal_bi(...).and(...)` is composed dispatch, not this first equality path.
The membership adapter is hidden implementation detail, not a modeling API.

To relate two independently oriented rows from the same collection, pass that
collection as the right target of a keyed cross-join. This tuple form still
uses the first unary equality cross-join dispatch and its source-membership
boundary:

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::shifts()),
        equal_bi(
            |left: &Shift| left.employee_idx,
            |right: &Shift| right.employee_idx,
        ),
    ))
```

This keyed cross-join emits every ordered pair whose keys match, including a
shift paired with itself and both `(a, b)` and `(b, a)`, and `None` keys match
each other. Filter on assignment and on `a.id < b.id` when the rule counts
each pair once, as the full example below does, or use
`.join(equal(...))`. [Joiners](/docs/solverforge/constraints/joiners/#pair-counts)
runs both forms and prints their pair counts.

For same-source unique combinations instead, use `.join(equal(|row| key))`.
That dispatch creates the same-source `BiConstraintStream`; it does not receive
the left-source key-extraction pushdown described above. Do not confuse it with
the keyed cross-stream tuple form, even when both tuple inputs name the same
collection.

Cross-join with a generated accessor plus `equal_bi`:

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::unavailability()),
        equal_bi(
            |shift: &Shift| shift.employee_idx,
            |u: &Unavailability| Some(u.employee_idx),
        ),
    ))
```

See [Joiners](/docs/solverforge/constraints/joiners/) for joiner types and
composition.

After a cross join, choose the operation that matches the rule:

- score the joined pair directly with `penalize(...)` or `reward(...)`
- group joined pairs directly with `.group_by(|left, right| key, collector)`
- emit one retained scoring row per pair with `.project(|left, right| row)`

A cross join does not stop at two sources. A subsequent `.join((target,
equal_on(left_row_key, right_leaf_key)))` relates the whole existing row to
the new source. Each join has its own key type and domain; it need not reuse
the first join's key. For example, match a shift's employee by index, then
match that employee's unavailability by `(employee index, date)`:

<!-- rust: crate=schedule in=example -->
```rust
use solverforge::stream::relational::{operator::Pair, Leaf};

Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::employees()),
        equal_bi(
            |shift: &Shift| shift.employee_idx,
            |employee: &Employee| Some(employee.index),
        ),
    ))
    .join((
        Schedule::unavailability(),
        equal_on(
            |row: &Pair<Leaf<'_, Shift>, Leaf<'_, Employee>>| {
                (row.right.entity.index, row.left.entity.date)
            },
            |u: &Leaf<'_, Unavailability>| (u.entity.employee_idx, u.entity.date),
        ),
    ))
    .penalize(|_shift: &Shift, _employee: &Employee, _u: &Unavailability| HardSoftScore::ONE_HARD)
    .named("Shift falls on an unavailability day")
```

The first equality remains the employee-index relationship. The second uses a
compound key and can inspect either member of the borrowed pair. `equal_on`
receives `Pair<Leaf<A>, Leaf<B>>` on the left and `Leaf<C>` on the right;
access entity values through `.entity`. The target is a collection extractor,
such as the generated `Schedule::unavailability()`, not just a new key function.

Cross-stream `Bi::join` produces `Tri`; further joins produce `Quad` and `Penta`.
`stream::cross::Penta::join` enters the arbitrary-depth `Chain`, and `Chain::join` can keep
nesting operators without a fixed arity ceiling. At each step the left row is
nested: a triple is `Pair<Pair<Leaf<A>, Leaf<B>>, Leaf<C>>`. Named key functions
with explicit borrowed row types are useful for deeper chains' higher-ranked
lifetime bounds. The view-key rule applies to every continuation: `Bi::join`
reads the borrowed pair, `Tri::join` the borrowed triple, `Quad::join` the
borrowed quadruple, `Penta::join` the borrowed quintuple, and `Chain::join`
the whole `O::View<'_>`. Each right key reads `&Leaf<'_, NewEntity>` through
`.entity`. Plain entity-closure `equal_bi` is only for the first unary join;
using it at a continuation produces a type mismatch (`E0631`). Use `equal_on`
and choose the prior binding explicitly. These signatures describe the tagged
fluent source documentation.

Continuing from cross `Penta` carries its row filter into the returned
`Chain`. Same-source
`PentaConstraintStream` is terminal and has no join continuation.

`Tri`, `Quad`, and `Penta` keep value-oriented filter and weight closures with
three, four, or five entity arguments. `Chain` instead passes `(&Solution,
&BorrowedRow)` to filters and score-weight closures. Its dynamic weights are
non-hard by default; use `.penalize(weight).hard().named(...)` (or the reward
builder's `.hard()`) when hard classification is required. Each relationship
keeps its own indexes, and updates from any source flow through the operator
tree to the terminal.

After `.project(...)`, the projected stream can self-join retained scoring rows.
Use `equal(|row| key)` for symmetric same-key pairs and
`equal_bi(left_key, right_key)` for directed same-output row relationships such
as parent-child or predecessor-successor rows.

### `group_by`

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .group_by(
        |shift: &Shift| shift.employee_idx,
        count(),
    )
```

See [Collectors](/docs/solverforge/constraints/collectors/) for `count`, `sum`,
`load_balance`, `consecutive_runs`, `collect_vec`, and `indexed_presence`.

Cross-join streams can group pairs without a projection step. The key function
receives the joined values as separate arguments, while the collector receives
the stream match shape as one tuple:

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::employees()),
        equal_bi(
            |shift: &Shift| shift.employee_idx,
            |employee: &Employee| Some(employee.index),
        ),
    ))
    .group_by(
        |shift: &Shift, employee: &Employee| (employee.index, shift.date),
        count(),
    )
```

Grouped cross-join streams can continue into `complement(...)` when the rule
needs a row for target keys that have no joined matches:

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::employees()),
        equal_bi(
            |shift: &Shift| shift.employee_idx,
            |employee: &Employee| Some(employee.index),
        ),
    ))
    .group_by(
        |_shift: &Shift, employee: &Employee| employee.index,
        sum(|(shift, _employee): (&Shift, &Employee)| shift.hours()),
    )
    .complement(
        Schedule::employees(),
        |employee: &Employee| employee.index,
        |_employee: &Employee| 0i64,
    )
```

For the first unary keyed equality cross-join, left and right unary source
membership is preserved before indexing. Filtered right-hand join sources,
flattened keyed targets, and complement sources also retain their membership
contracts. Do not generalize the left-source pushdown to other join dispatches
or to the cross-Penta continuation limitation described above.

The `if_exists`/`if_not_exists` terminal builds the count-backed
`ExistenceNode`: its right side is the right stream's collection,
whose key adapter expands flattened children in place, so flattened existence
creates no child rows. Incremental notifications emit into
caller-owned buffers. See
[Existence & Flattening](/docs/solverforge/constraints/existence-and-flattening/).

## Constraint Node Sharing

`#[solverforge_constraints]` gives the macro crate a whole-function compiler
boundary while preserving normal fluent Rust authoring. When repeated grouped
terminals reuse the same local grouped stream binding, SolverForge updates one
retained node and refreshes separate terminal scorers from that shared state:

<!-- rust: crate=schedule in=example -->
```rust
#[solverforge_constraints]
fn define_constraints() -> impl ConstraintSet<Schedule, HardSoftScore> {
    type Streams = ConstraintFactory<Schedule, HardSoftScore>;

    let shift_count_by_employee = Streams::new()
        .for_each(Schedule::shifts())
        .filter(|shift: &Shift| shift.employee_idx.is_some())
        .group_by(
            |shift: &Shift| shift.employee_idx.unwrap_or(usize::MAX),
            count(),
        );

    (
        shift_count_by_employee
            .penalize(|_employee_idx: &usize, count: &usize| {
                HardSoftScore::of_soft((*count as i64 - 5).max(0))
            })
            .named("Too many shifts"),
        shift_count_by_employee
            .reward(|_employee_idx: &usize, count: &usize| {
                HardSoftScore::of_soft((*count as i64).min(5))
            })
            .named("Assigned shifts"),
    )
}
```

Supported sharing covers grouped, projected grouped, direct cross grouped, and
complemented grouped streams. The compiler is conservative: same-binding reuse
shares directly, and separately written chains share only when their grouped
stream expression is syntax-proved identical inside the annotated function.
Opaque or mixed shapes that cannot be proven stay on the ordinary Rust path.
There is no public `share` or cache API.

### `balance`

`balance` calculates load imbalance across a grouping key. The key function
returns `Option<K>`; `None` values are skipped, which is useful for unassigned
entities.

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .balance(|shift: &Shift| shift.employee_idx)
```

## Terminal Operations

### `penalize` / `reward`

Apply a fixed score impact per match, then finalize with `.named()`.

<!-- rust: crate=schedule in=example -->
```rust
type Streams = ConstraintFactory<Schedule, HardSoftScore>;

let hard = Streams::new()
    .for_each(Schedule::shifts())
    .penalize(HardSoftScore::ONE_HARD)
    .named("Constraint name");

let soft = Streams::new()
    .for_each(Schedule::shifts())
    .reward(HardSoftScore::ONE_SOFT)
    .named("Preference bonus");
```

Fixed score values apply one hard or soft unit per match:

<!-- rust: crate=schedule in=example -->
```rust
let hard = Streams::new()
    .for_each(Schedule::shifts())
    .filter(|shift: &Shift| shift.hours() > 12)
    .penalize(HardSoftScore::ONE_HARD)
    .named("Shift longer than 12 hours");

let soft = Streams::new()
    .for_each(Schedule::shifts())
    .filter(|shift: &Shift| shift.is_preferred())
    .reward(HardSoftScore::ONE_SOFT)
    .named("Preferred employee");
```

Use a typed dynamic closure when the score depends on the match. Dynamic
closure weights are non-hard metadata by default; wrap the closure in
`hard_weight(...)` when score analysis and conflict repair should classify the
constraint as hard.

<!-- rust: crate=schedule in=example -->
```rust
let overtime = Streams::new()
    .for_each(Schedule::shifts())
    .penalize(hard_weight(|shift: &Shift| {
        HardSoftScore::of_hard((shift.hours() - 8).max(0))
    }))
    .named("Overtime");

let preference = Streams::new()
    .for_each(Schedule::shifts())
    .filter(|shift: &Shift| shift.preferred_employee.is_some() && !shift.is_preferred())
    .penalize(|shift: &Shift| HardSoftScore::of_soft(shift.hours()))
    .named("Preference missed");
```

Every `penalize` and `reward` argument implements `ConstraintWeight<Args, Sc>`,
exported from `solverforge` beside `FixedWeight` and `HardWeight`. Its
`score(&self, args)` scores one match from the borrowed row tuple (or key and
collector result for grouped streams), and `is_hard(&self)` decides the
constraint's hardness. Built-in score values are fixed weights that are hard
when their first level is non-zero; closures are soft; `fixed_weight(...)`
wraps a custom fixed score; `hard_weight(...)` forces hard metadata. Implement
`ConstraintWeight` for an application-owned weight type when none of these fit.

## Joined Filter Indexes

Normal `.filter(...)` predicates stay value-oriented. The lower-level retained
filter contract also receives semantic source indexes so localized incremental
scoring can retract and re-evaluate the correct joined rows:

- same-source joins pass canonical entity indexes
- cross joins pass the left and right source indexes
- named multi-source adapters pass the semantic index for each source
- flattened rows pass the left source index and the owning right-side source
  index
- projected self-joins, including directed projected self-joins, pass each
  projected row's primary owner entity index

This matters for advanced scoring extensions and retained match inspection; it
does not change ordinary fluent `.filter(|a, b| ...)` application code.

## Full Example

<!-- rust: crate=schedule in=example -->
```rust
use solverforge::prelude::*;
use solverforge::stream::{joiner::*, ConstraintFactory};

#[solverforge_constraints]
fn define_constraints() -> impl ConstraintSet<Schedule, HardSoftScore> {
    type Streams = ConstraintFactory<Schedule, HardSoftScore>;

    (
        Streams::new()
            .for_each(Schedule::shifts())
            .filter(|shift| shift.employee_idx.is_none())
            .penalize(HardSoftScore::ONE_HARD)
            .named("Unassigned shift"),

        Streams::new()
            .for_each(Schedule::shifts())
            .join((
                Streams::new().for_each(Schedule::shifts()),
                equal_bi(
                    |left: &Shift| left.employee_idx,
                    |right: &Shift| right.employee_idx,
                ),
            ))
            .filter(|a: &Shift, b: &Shift| {
                a.id < b.id && a.employee_idx.is_some() && a.overlaps(b)
            })
            .penalize(HardSoftScore::ONE_HARD)
            .named("Overlap"),

        Streams::new()
            .for_each(Schedule::shifts())
            .filter(|shift| shift.is_preferred())
            .reward(HardSoftScore::ONE_SOFT)
            .named("Preference"),
    )
}
```

## See Also

- [Projected Scoring Rows](/docs/solverforge/constraints/projected-scoring-rows/) - scoring-only derived rows
- [Constraint Factory Methods](/docs/solverforge/constraints/constraint-factory-methods/) - generated collection sources and `for_each`
- [Existence & Flattening](/docs/solverforge/constraints/existence-and-flattening/) - `if_exists`, `if_not_exists`, and `flatten_last`
- [Score Analysis](/docs/solverforge/constraints/score-analysis/) - inspecting score contributions

## Runtime details

- **Constraint Streams API**: source-aware generated source methods, `for_each`,
  `filter`, unified `join(...)`, direct cross-join `group_by(...)`,
  direct cross-join grouped complements, `flatten_last`, `project(...)`,
  projected grouped complements, `balance`, `complement(...)`,
  `if_exists(...)`, `if_not_exists(...)`,
  `collect_vec(...)`, `indexed_presence(...)`, explicit score weighting, and
  `.named(...)`
- **Joined-tuple grouping**: cross-source and same-source `Tri`, `Quad`, and
  `Penta` streams expose `group_by(key, collector)`. Key closures receive one
  entity argument per binding; collector mappers receive a borrowed tuple;
  grouped weights receive `(&key, &result)`. Filters keep their semantic source
  indexes, and collected payloads need not implement `Clone`.
- **Composable joins**: each later join uses `equal_on(left_row_key,
  right_row_key)` over the complete prior borrowed row and the new entity's
  `Leaf` view, with its own key type. Entity-key `equal_bi` closures belong to
  the first unary join; they do not typecheck on later joins. Named
  cross `Bi`, `Tri`, `Quad`, and `Penta` adapters use the same typed operator
  tree; `stream::cross::Penta::join` continues into `stream::chain::Chain` with no fixed arity
  ceiling and preserves the authored penta filter. Same-source
  `PentaConstraintStream` is terminal. Fluent
  targets implement `CollectionExtract`, including filtered unary streams;
  arbitrary derived producers belong at the low-level `JoinNode` boundary.
  Grouped results can join another collection. Equality, comparison,
  overlap, and composed relationships compile into concrete index plans.
- **Generated source methods**: `#[planning_solution]` now exposes collection
  sources as solution-associated functions such as `Schedule::shifts()`.
  Constraint streams use those generated methods through
  `ConstraintFactory::for_each(...)`.
- **Scoring terminals**: the current stream surface uses `penalize(score)`,
  `reward(score)`, typed dynamic closures, `fixed_weight(...)`, and
  `hard_weight(...)`; the older `penalize_hard`, `penalize_with`, and
  `reward_soft` helper family is historical.
- **Direct cross-join grouping**: cross joins can group joined pairs with
  `.group_by(|left, right| key, collector)` without projecting first.
- **Direct cross-join grouped complements**: direct cross joins can group joined
  pairs and then call `complement(...)` against a generated fact or entity
  source for zero-match target rows.
- **Filtered keyed joins**: filtered right-hand join sources, flattened keyed
  targets, custom keyed extractors, and filtered complement sources retain only
  rows that still satisfy their source filters.
