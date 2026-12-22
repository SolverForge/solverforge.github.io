---
title: Modeling & Generation
description: >
  Facts, entities, scalar variables, list variables, constraints, data
  generation, model-resource generation, and destroy flows in solverforge-cli.
weight: 3
---

# Modeling & Generation

`solverforge-cli` starts with one neutral shell, then grows the actual planning
model through generator commands and normal Rust edits.

The current workflow is:

1. define facts
2. define entities
3. add scalar or list planning variables
4. add or replace constraints
5. declare scalar groups or conflict repairs when the runtime model needs them
6. declare domain semantics when records have places or times
7. regenerate demo data
8. iterate on solver behavior and frontend presentation

## Generator Ownership

The CLI writes code, but not every generated line has the same ownership model.

| Surface | CLI behavior | Your responsibility |
| ------- | ------------ | ------------------- |
| `src/domain/*.rs` | creates structs and managed planning-variable blocks | keep real domain fields and semantics coherent |
| `src/domain/mod.rs` | maintains module exports and `planning_model!` wiring | avoid deleting managed exports by hand |
| `src/domain/plan.rs` | patches collections, score field, and solution metadata | keep solution-level custom fields intentional |
| `src/constraints/*.rs` | creates skeleton stream patterns | replace placeholder predicates and weights |
| `solverforge.app.toml` | syncs structural metadata | treat as derived scaffold contract |
| `static/generated/ui-model.json` | rewrites frontend model metadata | do not hand-edit |
| `solver.toml` | starts with defaults and can receive model-resource refs | own search policy explicitly |

When a generator uses managed markers, keep the `@solverforge:begin` and
`@solverforge:end` comments intact. They are the boundary that lets future CLI
operations patch generated regions without taking over the whole file. The
CLI runs rustfmt on the Rust files it writes, and `cargo fmt` leaves the
managed regions in a shape the CLI still accepts.

The `bash` examples on this page run in order in one project:

```bash
solverforge new planner
cd planner
```

## Choosing The Next Generator

| You need... | Command |
| ----------- | ------- |
| immutable input data | `solverforge generate fact ...` |
| a mutable planning record | `solverforge generate entity ...` |
| one selected value per entity | `solverforge generate variable ... --kind scalar ...` |
| an ordered sequence owned by an entity | `solverforge generate variable ... --kind list ...` |
| a hard or soft scoring rule skeleton | `solverforge generate constraint ...` |
| coupled scalar construction or grouped scalar search | `solverforge generate scalar-group ...` |
| constraint-specific repair moves | `solverforge generate conflict-repair ...` |
| where records are, when they happen, which constraint makes one late | `solverforge generate semantics ...` |
| deterministic sample data | `solverforge generate data --size ...` |
| a different score type | `solverforge generate score ...` |

## Facts

Create a problem fact:

```bash
solverforge generate fact resource --field category:String --field load:i32
```

What this changes:

- creates `src/domain/resource.rs`
- exports the new type from `src/domain/mod.rs`
- patches the planning solution in `src/domain/plan.rs`
- syncs `solverforge.app.toml`
- refreshes `static/generated/ui-model.json`

Useful flags:

- `--field <NAME:TYPE>` - repeatable extra fields
- `--force` - overwrite an existing fact file
- `--pretend` - preview without writing changes

Generated facts include:

- `#[problem_fact]`
- a `#[planning_id]` `id` field
- a `name` field
- a `new(...)` constructor
- a small construction test

Generated entities get the `id` field but no `name`. Do not pass either name
to `--field`: the CLI rejects a field it already writes. Field types from
`chrono` are imported and add `chrono` to `Cargo.toml`; any other type must be
defined in `src/domain/` before the app compiles, and the CLI warns until it
is. Facts and entities derive `Eq` (entities also `Hash`), so `f32` and `f64`
fields are refused: store coordinates in microdegrees (`lat:i64`, degrees ×
1,000,000) and durations or loads in whole units.

## Entities

Create a planning entity:

```bash
solverforge generate entity task --field label:String --field priority:i32
```

`generate entity` can also add a first scalar variable with
`--planning-variable <FIELD>`. That variable has no value range, so the next
section adds one explicitly instead.

Useful flags:

- `--planning-variable <FIELD>` - create the first scalar variable immediately
- `--field <NAME:TYPE>` - repeatable extra fields
- `--force` - overwrite an existing entity file
- `--pretend` - preview without writing changes

If an entity has no scalar or list variables yet, `solverforge check` warns that
the solver cannot optimize it.

## Scalar Variables

The canonical one-value assignment kind is `scalar`.

```bash
solverforge generate variable resource_idx \
  --entity Task \
  --kind scalar \
  --range resources \
  --allows-unassigned
```

This patches the entity file inside the managed blocks and produces a field like
this:

```rust
#[planning_variable(value_range_provider = "resources", allows_unassigned = true)]
pub resource_idx: Option<usize>,
```

Use scalar variables when each entity holds zero or one selected value from a
problem-fact collection.

Useful flags:

- `--entity <TYPE>` - target entity struct name
- `--kind scalar` - scalar assignment variable
- `--range <FACT_COLLECTION>` - value range collection name
- `--countable-range <FROM..TO>` - half-open integer range instead of a fact collection, such as `0..24`
- `--allows-unassigned` - allow `None`
- `--candidate-values <FN_PATH>` - app-owned candidate-value hook
- `--nearby-value-candidates <FN_PATH>` - app-owned nearby value hook
- `--nearby-entity-candidates <FN_PATH>` - app-owned nearby entity hook
- `--nearby-value-distance-meter <FN_PATH>` - app-owned value distance meter
- `--nearby-entity-distance-meter <FN_PATH>` - app-owned entity distance meter
- `--construction-entity-order-key <FN_PATH>` - app-owned construction entity ordering
- `--construction-value-order-key <FN_PATH>` - app-owned construction value ordering

Hook flags only write modeling metadata and keep `solverforge.app.toml`
synchronized. The referenced Rust functions are still application code.

`standard` is not a variable kind in the current CLI. It remains only as the
default demo data size label.

## List Variables

Create a list variable when each entity owns an ordered collection. This one
needs a `Visit` fact and a `Route` entity first:

```bash
solverforge generate fact visit
solverforge generate entity route
solverforge generate variable stops \
  --entity Route \
  --kind list \
  --elements visits
```

This generates a field like:

```rust
#[planning_list_variable(element_collection = "visits")]
pub stops: Vec<usize>,
```

Use list variables for route-style, sequence, or ordering problems where the
entity holds multiple selected elements in order.

Useful flags:

- `--entity <TYPE>` - target entity struct name
- `--kind list` - list variable
- `--elements <FACT_COLLECTION>` - element collection name
- `--domain <PROFILE>` - stock list domain profile, currently `cvrp`
- `--distance-meter` / `--intra-distance-meter` - cross-entity and within-entity distance meters
- `--route-hooks` / `--savings-hooks` / `--savings-metric-class-fn` - route-local and Clarke-Wright hook modules
- `--element-owner-fn` / `--construction-element-order-key` - fixed ownership and construction ordering
- `--precedence-duration-fn` / `--precedence-successors-fn` - precedence hooks
- `--solution-trait` - additional solution trait required by the list metadata

Precedence hooks name application-owned functions for element durations and
successors; the CLI writes metadata, not the scheduling rule implementation.
The runtime list-precedence constraint maintains route ordering incrementally
through trial moves and undo. Test complete scores as well as the generated
metadata when introducing these hooks.

## Models With Both Variable Families

There is no separate third variable kind. A mixed application is simply a
project whose `solverforge.app.toml` ends up with both scalar and list entries
under `[[variables]]`.

That is a core design decision of the CLI:

- scaffold once
- add scalar and list variables when the domain needs them
- keep the generated shell neutral

## Solution and Score

Fresh projects already include a `Plan` solution using `HardSoftScore`.
`solverforge generate solution <name>` renames that neutral solution once,
before the model grows; see
[Generator Commands](/docs/solverforge-cli/generator-commands/#generate-solution).

To change the score type of an existing solution:

```bash
solverforge generate score HardSoftDecimalScore
```

`generate score` accepts exactly these score types:

- `HardSoftScore`
- `HardSoftDecimalScore`
- `HardMediumSoftScore`
- `SoftScore`
- `BendableScore<H, S>`, with at least one hard and one soft level

It rewrites the solution, every constraint module, and the generated DTO and
service files together. A bendable score is written as `BendableScore<H, S>`
whatever spacing you type; quote it in the shell. `SimpleScore` is not a score
type.

## Constraints

Generate a constraint skeleton:

```bash
solverforge generate constraint no_overlap --pair --hard
```

Constraint templates are pattern-based. Pick the shape that matches the logic
you want to write:

| Flag | Pattern | Typical use |
| ---- | ------- | ----------- |
| `--unary` | `for_each + filter + penalize` | single-entity violations |
| `--pair` | self-join on the first planning variable, each unordered pair once | collisions and overlap checks |
| `--join` | entity-fact comparison | requirement matching |
| `--balance` | balance stream | distribution fairness |
| `--reward` | `for_each + filter + reward` | preferred states |
| `--runs` | grouped consecutive-runs collector | streaks and run lengths |
| `--presence` | grouped indexed-presence collector | ordinal presence checks |
| `--collect-vec` | grouped `collect_vec` collector | owned grouped payloads |
| `--group-complement` | grouped complement | missing-key rows |
| `--projected-group` | projected join plus grouped collector | joined grouped rules |
| `--hard` | hard score impact | must-hold rules |
| `--soft` | soft score impact | optimization preferences |

Useful flags:

- `--force` - overwrite an existing constraint
- `--pretend` - preview without writing changes

Generated constraint files are not finished logic. Each one compiles, but its
rule is a placeholder that panics: a solve fails with `lifecycleState`
`FAILED`, and the server log names the function and file to edit. Replace
every placeholder before you solve.

## Scalar Groups

Scalar groups describe coupled scalar construction and search resources that
the runtime can consume from `solver.toml`.

Assignment-backed group over the nullable `Task.resource_idx` variable:

```bash
solverforge generate scalar-group required_assignment \
  --assignment Task.resource_idx \
  --required-entity required_task \
  --capacity-key resource_capacity
```

A candidate-backed group instead takes `--candidates <FN_PATH>` and one
`--target <ENTITY.FIELD>` per scalar variable it moves together; a variable
belongs to at most one group.

Useful flags:

- `--assignment <ENTITY.FIELD>` - declare one nullable scalar assignment target
- `--candidates <FN_PATH>` - app-owned grouped candidate provider
- `--target <ENTITY.FIELD>` - candidate-backed scalar target; repeatable
- `--required-entity <FN_PATH>` - assignment hook for required nullable slots
- `--capacity-key <FN_PATH>` - assignment hook for capacity buckets
- `--assignment-rule <FN_PATH>` - assignment hook for legal pairwise assignments
- `--position-key <FN_PATH>` and `--sequence-key <FN_PATH>` - assignment sequence hooks
- `--entity-order <FN_PATH>` and `--value-order <FN_PATH>` - construction ordering hooks
- `--value-candidate-limit <N>`, `--group-candidate-limit <N>`, and
  `--max-moves-per-step <N>` - generated limit metadata
- `--skip-solver-config` - skip the generated `solver.toml` region

By default the command writes scalar-group metadata to `solverforge.app.toml`,
adds hook stubs and `ScalarGroup` declarations to the planning solution, and
synchronizes grouped construction and search refs in the CLI-managed
`# @solverforge:begin solver-config` region. Each hook stub is a `todo!()`
that panics until you write the function. Those managed phases replace the
runtime's default pipeline, as any declared `[[phases]]` do.

## Conflict Repairs

Conflict repairs connect a named constraint to an app-owned repair provider:

```bash
solverforge generate conflict-repair no_overlap \
  --provider repair_no_overlap
```

The named constraint must exist, and the generated `repair_no_overlap` stub
is a `todo!()` until you write it.

Useful flags:

- `--provider <FN_PATH>` - required app-owned repair provider
- `--selector compound|conflict` - generated selector kind; default `compound`
- `--max-matches-per-step <N>` - limit matched conflicts
- `--max-repairs-per-match <N>` - limit repair candidates per conflict
- `--max-moves-per-step <N>` - limit emitted repair moves
- `--include-soft-matches` - allow soft-constraint conflicts
- `--skip-solver-config` - skip the generated `solver.toml` phase

Constraint IDs are exact snake_case IDs. Destroy refuses to remove a conflict
repair while user-authored `solver.toml` still references it.

## Domain Semantics

When records have places or times, declare them in `solverforge.app.toml` so
tools that draw a plan can show it as routes or a timeline. The Rust domain is
not touched. Declare semantics after the facts, entities, variables, and
constraints they name exist, then run `solverforge check`:

```text
solverforge generate semantics locations --place lat,lon
solverforge generate semantics visits --place-via location_idx:locations \
  --arrival arrival --duration service_minutes --time-unit minutes --late late_visit
solverforge generate semantics vehicles --start-place-via depot_idx:locations \
  --end-place-via depot_idx:locations
```

Each write is validated against the parsed domain and refused when a field,
collection, or constraint is missing or has the wrong type. See
[`generate semantics`](/docs/solverforge-cli/generator-commands/#generate-semantics)
for every role and
[Configuration](/docs/solverforge-cli/configuration/#semantics-what-the-records-are)
for the TOML it writes.

## Demo Data

Generate or refresh compiler-owned demo data:

```bash
solverforge generate data
solverforge generate data --size large
solverforge generate data --mode stub
```

Supported sizes:

- `small`
- `standard`
- `large`

Supported modes:

- `sample` - generated generic deterministic sample values
- `stub` - minimum structural placeholder output

What happens on each run:

- `src/data/data_seed.rs` is rewritten
- `solverforge.app.toml` stores the selected default size
- `static/generated/ui-model.json` is refreshed from the app spec

The generated wrapper in `src/data/mod.rs` keeps the rest of the application
stable while the seed file is regenerated underneath it.

## Destroy Flows

Generators are not one-way only. Remove resources in the reverse order of
their dependencies: repairs and groups, then constraints, then semantics, then
variables and entities, then facts, and the solution last.

```bash
solverforge destroy --yes conflict-repair no_overlap
solverforge destroy --yes scalar-group required_assignment
solverforge destroy --yes constraint no_overlap
solverforge destroy --yes variable --entity Task resource_idx
solverforge destroy --yes entity task
solverforge destroy --yes fact resource
```

`--yes` (or `-y`) on the `destroy` command skips the confirmation prompt. A
destroy that would leave a dangling reference is refused before anything
changes: the error names the constraint files, variables, scalar groups, or
conflict repairs that still reference the resource, and a hint names the
command to run first.

Destroy operations update the same managed surfaces used by generation:

- domain exports
- planning solution collections
- constraint module declarations and the `create_constraints` call list
- synchronized app metadata
- CLI-managed solver config refs for scalar groups and conflict repairs

## Best Practices

- Treat `src/domain/` and `src/constraints/` as the real source of truth.
- Leave the `@solverforge:begin` and `@solverforge:end` markers intact.
- Use `solverforge check` after structural generation changes.
- Use `solverforge info` to verify the model summary after edits.
- Re-run `solverforge generate data` when the model shape changes enough that
  the current demo seed is no longer representative.
