---
title: "Telemetry and traces"
description: "Distinguish exact counters from a bounded sample of candidate moves."
---

## Candidate Trace Diagnostics

Set `[candidate_trace].max_entries` in `solver.toml` to retain a bounded ordered
prefix of candidates pulled by the engine. A trace records the canonical config,
resolved phase plan and execution policy, source/phase/step coordinates, logical
operation identity, and ordered disposition changes such as interruption,
evaluation, rejection, selection, and application. Truncation, incomplete
identity, and provenance status are explicit; a digest alone is not proof of a
complete or qualified run.

Routine `SolverEvent` metadata, `get_status(...)`, and snapshots intentionally
leave `telemetry.candidate_trace` empty. Candidate traces can be much larger than
aggregate counters, so request one atomically with
`get_telemetry_detail(job_id)`. The returned `SolverTelemetryDetail` pairs its
optional trace with a `SolverStatus` from the same publication instant,
including the exact score and latest snapshot revision. This prevents a caller
from combining a trace from one progress publication with counters from another.

Advanced benchmark or bridge callers can submit externally validated trace
provenance through `solve_with_qualified_candidate_trace_provenance(...)`.
Qualification changes only the diagnostic header; it does not select a
different runner or lifecycle.

[Return to the guide](/docs/solverforge/solver/solver-manager/).

## Runtime details

- **Per-phase telemetry**: `SolverTelemetry.phases` retains every started phase
  in execution order. Run totals sum phase records plus between-phase work.
  `moves_speculative` and `DiscardedSpeculative` distinguish discarded trials
  from consumed candidates. `SolverStats` counters are accessor methods.
- **Qualified candidate traces**: `[candidate_trace]` retains a bounded ordered
  prefix with canonical config, resolved plan, execution policy, input,
  operation identity, and disposition provenance. Detailed traces are fetched
  atomically through `SolverManager::get_telemetry_detail(...)`; routine events
  and snapshots keep only compact telemetry.
- **Resolved phase plan**: final telemetry reports the policy a solve ran,
  with the reason for each default construction choice, in
  `resolved_phase_plan`. The optional assignment pass of a time-limited solve
  stops at a fifth of the time limit, and inside a partition at a fifth of
  the time its inherited deadline leaves it.
- **Exact retained telemetry**: generated, evaluated, accepted, not-doable,
  acceptor-rejected, forager-ignored, hard-delta, conflict-repair,
  construction-slot, per-phase, speculative-work, move-label, and bounded applied-move counters
  are retained as authoritative counters; bounded candidate-pull detail is
  retained separately on explicit request.
