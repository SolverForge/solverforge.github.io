---
title: "Joiners"
linkTitle: "Joiners"
weight: 20
description: >
  Control which tuples are created when joining constraint streams.
---

Joiners define the matching criteria when sources are joined. Fluent cross
joins take a target plus a condition or predicate; structural joiners narrow
the candidate pairs, while a general predicate scans retained opposite rows.
Use an indexed condition when the relationship can be expressed with keys,
comparisons, or intervals.

The examples on this page use the
[example model](/docs/solverforge/constraints/#example-model) and compile in
its `src/examples.rs`.

## Available Joiners

### `equal`

For a same-source self-join, `.join(equal(key))` takes a single key extractor
and emits each unordered pair of distinct rows with equal keys once. A `None`
key equals another `None`, so filter unassigned rows when they must not pair:

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join(equal(|shift: &Shift| shift.employee_idx))
```

### `equal_bi`

For the first unary cross-join or a directed projected self-join, takes separate
left and right entity/output key extractors. It is not the entity-key API for
later joins in a chain:

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::unavailability()),
        equal_bi(|shift: &Shift| shift.employee_idx, |u: &Unavailability| Some(u.employee_idx)),
    ))
```

### `equal_on`

For chained joins, takes keys over the whole borrowed left row and the new
right leaf. It does not inherit the first join's key domain:

<!-- rust: crate=schedule in=example -->
```rust
use solverforge::stream::relational::{operator::Pair, Leaf};

Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::employees()),
        equal_bi(|shift: &Shift| shift.employee_idx, |employee: &Employee| Some(employee.index)),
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
```

The right key receives `Leaf<Unavailability>`, not `&Unavailability`.
Use `.entity` to read its value. The left key can inspect either existing
binding or combine them. Comparison joiners also provide row-aware variants
such as `less_than_on` and `greater_than_on`; their left and right arguments
use borrowed row views too. At every second or later join, `equal_bi` with
plain entity closures fails to typecheck (`E0631`): the left input is the whole
prior row, not one ambiguous entity binding. Use `equal_on` and select the
intended binding explicitly, including when an earlier join repeats a type.

### Equal keys at a boundary

`less_than` and `greater_than` exclude ties. `less_than_or_equal` and
`greater_than_or_equal` include them. For two shifts meeting at 12:00, use
`less_than_or_equal_on` to accept an end at the next start. Use
`greater_than_or_equal_on` for the reversed comparison. Equal keys can admit
self-pairs: exclude identical IDs when the rule needs distinct rows.

### `less_than`

Matches when the left value is less than the right. Takes two extractors.
`less_than(|a| a.id, |b| b.id)` also keeps one orientation of each pair, so
`equal_bi(...).and(less_than(...))` is the indexed unique-pair form of a keyed
cross-join.

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::shifts()),
        less_than(|a: &Shift| a.id, |b: &Shift| b.id),
    ))
```

### `greater_than`

Matches when the left value is greater than the right. Takes two extractors.

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::shifts()),
        greater_than(|a: &Shift| a.start, |b: &Shift| b.start),
    ))
```

### `overlapping`

Matches when two half-open ranges `[start, end)` overlap, so `8..12` and
`12..16` do not. Takes four extractors: start and end for each side. On a
same-collection cross-join every row overlaps itself; filter `a.id != b.id`
(or `a.id < b.id` for unordered pairs).

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::shifts()),
        overlapping(
            |a: &Shift| a.start, |a: &Shift| a.end,
            |b: &Shift| b.start, |b: &Shift| b.end,
        ),
    ))
```

### Predicate joins

A closure in the condition position joins on an arbitrary predicate over both
elements. It has no index, so each change scans the other side:

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::shifts()),
        |a: &Shift, b: &Shift| a.date == b.date && a.required_skill != b.required_skill,
    ))
```

## Using Joiners with `join`

**Same-collection keyed cross-join** — pass the same generated source on the
right. The tuple form uses keyed cross-join dispatch, not the same-source
unique-combination dispatch of `.join(equal(|row| key))`. It emits every
ordered pair with equal keys: each row with itself, and both `(a, b)` and
`(b, a)`:

<!-- rust: crate=schedule in=example -->
```rust
type Streams = ConstraintFactory<Schedule, HardSoftScore>;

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

**Cross-join** - pass a tuple of (stream, joiner):

<!-- rust: crate=schedule in=example -->
```rust
Streams::new()
    .for_each(Schedule::shifts())
    .join((
        Streams::new().for_each(Schedule::unavailability()),
        equal_bi(|shift: &Shift| shift.date, |u: &Unavailability| u.date),
    ))
```

**Third source with an independent relationship** - pass the new collection
extractor and a row-aware joiner to `.join((target, equal_on(...)))`:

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
```

The first join matches the employee index; the second matches employee index
and date. Each relationship compiles its own condition and indexes. The
retained rows satisfy both relationships, not one equality across all sources.

The fluent adapters continue through `Bi`, `Tri`, `Quad`, and `Penta`.
Each added source nests the row view: the next left row after a triple is
`Pair<Pair<Leaf<A>, Leaf<B>>, Leaf<C>>`. `stream::cross::Penta::join` continues at six sources
as `Chain`, which accepts further `.join((target, condition))` calls without a
fixed depth ceiling. `Chain` filters and weights take the solution and the
borrowed nested row; the named arity adapters retain separate entity arguments
for filters and weights. See [Constraint Streams](/docs/solverforge/constraints/constraint-streams/)
for these terminal and lifetime boundaries.

The key-shape rule applies separately at every continuation:

| Method | Left key input | Right key input |
| --- | --- | --- |
| First unary `.join(...)` | `&A` with `equal_bi` | `&B` with `equal_bi` |
| `Bi::join` (third source) | `&Pair<Leaf<A>, Leaf<B>>` | `&Leaf<C>` |
| `Tri::join` (fourth source) | `&Pair<Pair<Leaf<A>, Leaf<B>>, Leaf<C>>` | `&Leaf<D>` |
| `Quad::join` (fifth source) | Borrowed nested `(A, B, C, D)` row | `&Leaf<E>` |
| `Penta::join` (sixth source) | Borrowed nested `(A, B, C, D, E)` row | `&Leaf<G>` |
| `Chain::join` (each further source) | `&O::View<'_>` for the whole existing tree | `&Leaf<NewEntity>` |

The table abbreviates `Leaf<'_, T>` as `Leaf<T>`. All continuation equality
keys use `equal_on`; select earlier bindings via nested `.left` / `.right`
and read entity fields via `.entity`. Each relationship compiles fresh and may
use its own key type. These rules describe the tagged fluent source
documentation and do not change the method signatures.

After a cross join, the stream can score pairs directly, group the joined pairs
with `.group_by(|left, right| key, collector)` (higher joined arities take one
entity argument per binding in their key closure), or project each pair into a
retained scoring row with `.project(|left, right| row)`.

After a projected stream, `join(equal(|row| key))` creates a symmetric
projected self-join. `join(equal_bi(left_key, right_key))` creates a directed
projected self-join where row orientation is part of the rule.

## Pair Counts

Which pairs a join emits decides how often a rule fires. This program counts
them for three shifts assigned to one employee and two unassigned shifts. It
adds `src/main.rs` to the
[example model](/docs/solverforge/constraints/#example-model):

<!-- rust: crate=joiner-pairs extends=schedule file=src/main.rs -->
```rust
mod constraints;
mod domain;

use domain::{Employee, Schedule, Shift};
use solverforge::prelude::*;
use solverforge::stream::joiner::*;
use solverforge::IncrementalConstraint;

type Streams = ConstraintFactory<Schedule, HardSoftScore>;

fn shift(id: usize, employee_idx: Option<usize>) -> Shift {
    Shift {
        id,
        date: 1,
        start: 8,
        end: 16,
        required_skill: "nurse".into(),
        preferred_employee: None,
        employee_idx,
    }
}

fn main() {
    let schedule = Schedule {
        employees: vec![Employee {
            index: 0,
            name: "Amina".into(),
            skills: vec!["nurse".into()],
            available_days: vec![1],
            max_hours: 40,
        }],
        unavailability: vec![],
        shifts: vec![
            shift(0, Some(0)),
            shift(1, Some(0)),
            shift(2, Some(0)),
            shift(3, None),
            shift(4, None),
        ],
        score: None,
    };

    let self_join = Streams::new()
        .for_each(Schedule::shifts())
        .join(equal(|shift: &Shift| shift.employee_idx))
        .penalize(HardSoftScore::ONE_HARD)
        .named("equal self-join");
    let self_join_assigned = Streams::new()
        .for_each(Schedule::shifts())
        .join(equal(|shift: &Shift| shift.employee_idx))
        .filter(|a: &Shift, _b: &Shift| a.employee_idx.is_some())
        .penalize(HardSoftScore::ONE_HARD)
        .named("equal self-join, assigned");
    let cross_join = Streams::new()
        .for_each(Schedule::shifts())
        .join((
            Streams::new().for_each(Schedule::shifts()),
            equal_bi(|a: &Shift| a.employee_idx, |b: &Shift| b.employee_idx),
        ))
        .penalize(HardSoftScore::ONE_HARD)
        .named("keyed cross-join");
    let cross_join_unique = Streams::new()
        .for_each(Schedule::shifts())
        .filter(|shift: &Shift| shift.employee_idx.is_some())
        .join((
            Streams::new().for_each(Schedule::shifts()),
            equal_bi(|a: &Shift| a.employee_idx, |b: &Shift| b.employee_idx)
                .and(less_than(|a: &Shift| a.id, |b: &Shift| b.id)),
        ))
        .penalize(HardSoftScore::ONE_HARD)
        .named("keyed cross-join, unique");

    println!("{}: {} pairs", self_join.name(), self_join.match_count(&schedule));
    println!("{}: {} pairs", self_join_assigned.name(), self_join_assigned.match_count(&schedule));
    println!("{}: {} pairs", cross_join.name(), cross_join.match_count(&schedule));
    println!("{}: {} pairs", cross_join_unique.name(), cross_join_unique.match_count(&schedule));
}
```

`cargo run` prints:

<!-- rust: crate=joiner-pairs output -->
```text
equal self-join: 4 pairs
equal self-join, assigned: 3 pairs
keyed cross-join: 13 pairs
keyed cross-join, unique: 3 pairs
```

The self-join emits the three pairs among the assigned shifts once each, plus
one pair of the two unassigned shifts, whose `None` keys are equal. The keyed
cross-join emits 3 × 3 ordered pairs for the assigned shifts and 2 × 2 for the
unassigned ones, each shift paired with itself included. Filtering assigned
rows before the join and adding `less_than` on the id leaves each pair once.

## Source Filters and Target Boundaries

For the first unary keyed equality cross-join, apply nullable-row filters on
both unary inputs before `join((target, equal_bi(...)))`. Left unary membership
is checked before key extraction and pair creation; a filtered unary right
target preserves its own membership. Original indexes and incremental change
metadata are retained. The join evaluates an authored row filter after finding
candidate pairs and retains only accepted pairs. A row filter does not prevent
key extraction; use an input filter when the condition applies to one source.
This left-source pushdown is not implemented for
comparison, overlap, composed-condition (`.and(...)`), predicate, or same-source
self-join dispatch.

Fluent right-hand targets implement `CollectionExtract`, including filtered
unary streams. Compatible arbitrary derived producers belong at the low-level
`JoinNode` input boundary, not as interchangeable fluent targets.

`stream::cross::Penta::join` carries the authored penta filter into the
returned `Chain`. The next join reads only the five-source rows that pass it.
Same-source `PentaConstraintStream` is terminal.

## Performance Note

Equality conditions compile to hash-indexed plans; comparison conditions use
ordered scans, and overlap conditions use interval narrowing. A predicate
join uses a scan. Prefer a structural condition that narrows
candidates before applying an arbitrary predicate. Compose indexed conditions
with `.and(...)`; the compiled plan still checks the complete condition. These
strategies are shared across the relational operator tree rather than selected
by a separate retained engine for each tuple arity.

The relational `ViewEqualPlan` treats membership in the exact equality-key
bucket as proof of that equality: candidate validation does not repeat the
same key extractors for every candidate. Keys are still extracted when
indexing and probing. Composed plans still evaluate residual conditions, and
ordinary unindexed `matches(...)` still compares the keys.

Occupied hash buckets are updated in place on retraction; only an empty bucket
is removed and its vector recycled. Retained old keys still remove
the exact prior entry after a value changes, duplicate insertion of the same
live handle does not multiply matches, and generational identities still
protect slot reuse. This reduces internal work without changing join
results or providing a public bucket-order guarantee.

Existence relationships do not scan derived candidate rows:
`ExistenceNode` keeps no child rows and no pair links, so a semi/anti stream's
incremental path reads only relationship keys and the touched keys' left rows.
The compiled per-pair path remains where a relationship needs it —
`JoinerExistenceNode` for residual-predicate existence, and the complement node
for scored defaults — together with the `JoinNode` and `SelfJoinNode`, which
retain their pair rows; grouped streams run on the common `GroupNode`
accumulator. Dense `usize`
count updates check table length before growth and inline touched-key marking;
the per-event membership pass still processes each changed key once from its
final count. This is internal bookkeeping, not a new indexing API or a
measured performance guarantee.

Low-level joined filters receive semantic source indexes in the current runtime.
The fluent predicate-join and `.filter(|left, right| ...)` closures remain
value-oriented.

## See Also

- [Constraint Streams](/docs/solverforge/constraints/constraint-streams/) - The core stream API
- [Constraint Factory Methods](/docs/solverforge/constraints/constraint-factory-methods/) - Generated collection sources
- [Projected Scoring Rows](/docs/solverforge/constraints/projected-scoring-rows/) - Directed projected self-joins
- [docs.rs/solverforge](https://docs.rs/solverforge) - Full joiner API reference
