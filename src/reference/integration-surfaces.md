---
title: "Integration Boundaries"
description: "A compact map of where runtime, scaffolding, UI, and map-backed planning responsibilities belong."
---

# Integration Boundaries

SolverForge works best when each responsibility is owned by the right crate,
tool, or application module. This keeps solver truth in the runtime, product
behavior in your app, and optional helpers limited to the problems they solve.

## Boundary map

| Component | Owns | Should not own |
|---|---|---|
| `solverforge` runtime | domain modeling, constraints, compiled search policy, solving, retained lifecycle | project scaffolding, web components, routing datasets |
| `solverforge-bridge` | dynamic binding contracts, logical model IDs, explicit scalar/list capabilities, dynamic score and slot surfaces | Python UX, scaffold templates, a second solver path |
| `solverforge-cli` | app bootstrap and code generation | runtime truth, UI state, solver lifecycle semantics |
| `solverforge-py` | Python decorators, explicit model metadata, callback binding, compiled-runtime adapters, retained diagnostics, Python package distribution, embedded UI asset access | a second selector/move engine, Rust crate docs, scaffold generation, generic web UI design, route data ownership |
| `solverforge-ui` | retained-job UI controls, frontend components, and the optional Leaflet map module that draws OpenStreetMap tiles | solver search logic, scoring rules, route-cost computation |
| `solverforge-maps` | Overpass road-network fetching and caching, routing, travel-time matrices, and encoded route geometry | map rendering, generic solver lifecycle, scaffold generation |
| your app | business rules, imports, APIs, persistence, product behavior | generic runtime internals that belong upstream |

## Good integration patterns

### CLI first

Use `solverforge-cli` to bootstrap the project, then move quickly into ordinary
application modules and `solverforge` runtime code. `solverforge --version`
prints the runtime crate version the installed CLI scaffolds; the
[solverforge docs](/docs/solverforge/) state the release they track.

### Runtime truth

Treat retained lifecycle state as runtime-owned. UI and HTTP layers should read
it, not infer it.

Native and dynamic models both enter the same validated runtime compiler. A
binding declares slot access, list metadata, assignment metadata, providers,
and optional candidate metrics; the core freezes those capabilities into one
search graph before candidate work starts. Binding layers should surface a
declaration, compilation, preparation, or execution error rather than install a
parallel phase builder or fallback runner.

The configured native entry point takes a constraint-set constructor
`fn(&S) -> C`, called for the working solution and every evaluator replica.
`try_run_dynamic_solver_with_config_parts` takes a slice of
`DynamicConstraintProvider { name, constraints, analyze }` values instead:
`score_director.constraint_provider` selects one by `name` (the first when it
is omitted), its `constraints` constructor builds each evaluator's constraint
state, and its `analyze` function backs `SolverManager::analyze_snapshot` for
the job. A name no provider carries fails the solve with
`RuntimeBuildError::UnknownConstraintProvider`.
Parallel candidate scoring uses independent constraint state while preserving
coordinator acceptance order. A binding with a host global lock must release
it on the calling thread for the duration of the solve, or worker callbacks
cannot acquire it.

Bridge `DynamicScore` stores only `hard`, `medium`, and `soft`; family belongs
to presentation/parsing scope, not value equality, hashing, zero, or arithmetic.
Decimal hard/soft values are scaled by 100,000. Enter
`scoped_dynamic_score_family` for display and configured score-limit parsing;
parallel score workers need no scope. Native score types keep their existing
contracts.

### Python as a binding

Use `solverforge-py` when the product needs Python model authoring. Python
classes, decorators, explicit scalar/list metadata, and callbacks describe the
problem; Rust still owns the indexed working state, compiled search graph,
cursor execution, safe native score specializations, snapshots, retained jobs,
candidate traces, and embedded shared UI asset bytes. The
[Python docs](/docs/solverforge-python/) state the core release the published
package pins, and the binding follows that core's `move_thread_count`
semantics: on the pinned core, `auto` chooses sequential or parallel
acceptor-forager evaluation per step from measured costs, an explicit count
requests evaluator replicas, and `none` stays sequential.
`Solver.solve` releases the GIL while workers attach to execute callbacks.
Optional attribute probes preserve non-`AttributeError` failures, including
`KeyboardInterrupt`. Callback errors use the binding's Python exception or
retained-job failure path without a redundant Rust panic preamble; unrelated
Rust panics still reach the previously installed hook.
Retained payloads expose an ordered `phases` list and `moves_speculative`, not a
single `phase` dictionary; the detail read adds the core's resolved phase plan. In the Rust use-case apps, Orders, EV and Flight Crew
project telemetry through
app-owned camelCase fields such as `movesSpeculative`; Python exposes
snake_case payloads. The other six Rust apps keep narrower, app-owned
telemetry summaries rather than exposing every runtime field.

### UI as presentation and orchestration

`solverforge-ui` is best when the product needs a browser-facing retained-job
experience. It should consume authoritative lifecycle state and snapshots rather
than rebuilding solver semantics locally.

### Maps as a supporting subsystem

`solverforge-maps` belongs in projects where route cost, geometry, or road
network structure are real business inputs, not as a default dependency. It
fetches OpenStreetMap road data from an Overpass API server, so plan for that
network dependency or a pre-filled cache. Drawing the map in a browser is the
job of `solverforge-ui`'s map module.

## Common architecture shapes

| Product shape | Typical composition |
|---|---|
| backend planner service | `solverforge-cli` scaffold + `solverforge` |
| Python planner service or notebook-backed prototype | PyPI `solverforge` package or its tagged `solverforge-py` source |
| browser-based planning app | `solverforge-cli` + `solverforge` + `solverforge-ui` |
| fleet or dispatch optimizer | `solverforge-cli` + `solverforge` + `solverforge-maps` |
| custom research harness | direct `solverforge` plus selected lower-level crates |

## Decision checklist

- Does this change affect solver truth or only product presentation?
- Does it belong in app code, or is it generic enough for SolverForge itself?
- Are you reaching for a companion repo because you need it, or because it
  happens to exist?
- Would a tutorial or reference note help future users avoid the same mistake?

## See also

- [Crate & Runtime Map](/reference/crate-map/)
- [Extend the Solver](/reference/extend-solver/)
- [Docs: SolverForge Python](/docs/solverforge-python/)
- [Docs: solverforge-ui](/docs/solverforge-ui/)
- [Docs: solverforge-maps](/docs/solverforge-maps/)
