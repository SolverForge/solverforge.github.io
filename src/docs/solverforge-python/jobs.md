---
title: "Retained Python jobs"
description: "Keep a job available for progress, cancellation and inspection."
---

## Retained Jobs

Use `SolverManager` when the application needs lifecycle state, progress,
snapshots, or cancellation.

```python
from solverforge import SolverManager

manager = SolverManager(config={"termination": {"seconds_spent_limit": 10}})
handle = manager.solve(schedule)

status = manager.wait(handle.job_id, timeout_seconds=15)
snapshot = manager.snapshot(handle.job_id)

print(status["lifecycle_state"])
print(snapshot.score)
```

The manager exposes:

| Method | Purpose |
| ------ | ------- |
| `solve(solution)` | start a retained job and return a `JobHandle` |
| `get_status(job_id)` | read lifecycle state and current job metadata |
| `telemetry_detail(job_id)` | atomically read detailed telemetry and an optional candidate trace |
| `events(job_id)` | drain retained lifecycle events |
| `wait(job_id, timeout_seconds=...)` | block until completed, cancelled, or failed |
| `snapshot(job_id, snapshot_revision=None)` | export a deep-copied Python solution snapshot |
| `pause(job_id)` | request pause |
| `resume(job_id)` | resume a paused job |
| `cancel(job_id)` | request cancellation |
| `delete(job_id)` | remove retained job state |

Treat snapshots as point-in-time Python objects. Status and event telemetry
contain run totals and a `phases` list, with one record per phase started so
far in execution order. Before a phase starts the list can be empty. Each entry
includes `phase_index`, `phase_type`, `elapsed_ms`, step/move/score counters,
`moves_speculative`, `generation_ms`, and `evaluation_ms`. In a progress event,
the last entry is the running phase; after termination it is the last phase
that started, not an assertion that the job is still running.

Read per-phase state from `phases`, not a singular `phase` dictionary:

```python
telemetry = status["telemetry"]
phases = telemetry["phases"]
last_phase = phases[-1] if phases else None
for phase in phases:
    print(phase["phase_index"], phase["phase_type"], phase["moves_speculative"])
print("discarded look-ahead trials:", telemetry["moves_speculative"])
```

`moves_evaluated` counts trials consumed by the decision loop.
`moves_speculative` separately counts evaluated look-ahead trials discarded
after an early decision or interruption; it is not accepted or applied work.
Both run totals and phase records expose it. Sequential phases report zero.
Run totals also carry `problem_changes_applied`, which stays `0` because the
Python manager queues no problem changes.

`telemetry_detail(job_id)` adds `selector_telemetry`, `move_telemetry`, and
`applied_move_trace` records to the same totals, plus `resolved_phase_plan`:
the tree of phases, construction stages, and default local-search selectors the
core actually ran, with each node's `kind`, `attributes`, and `children`. It is
`None` until the solve ends. Ordinary `get_status(...)` and `events(...)`
payloads leave it out.

```python
detail = manager.telemetry_detail(handle.job_id)
plan = detail["status"]["telemetry"]["resolved_phase_plan"]
if plan is not None:
    print(plan["kind"])
    for phase in plan["children"]:
        print(" ", phase["kind"], phase["attributes"])
```

Construction and local search publish the same engine-owned phase lifecycle and
progress telemetry. The first observed construction work is reported promptly,
and long-running phases continue at roughly one-second intervals when verbose
logging is enabled. The Python layer does not synthesize construction counters.

## Candidate Tracing

Candidate tracing is opt-in, bounded, and available only for retained manager
jobs:

```python
manager = SolverManager(
    {
        "termination": {"seconds_spent_limit": 10},
        "candidate_trace": {"max_entries": 256},
    }
)
handle = manager.solve(schedule)
manager.wait(handle.job_id, timeout_seconds=15)

detail = manager.telemetry_detail(handle.job_id)
trace = detail["candidate_trace"]
```

`max_entries` must be greater than zero. The format-3 trace reports canonical
configured input, execution policy, resolved phase-plan provenance, candidate
identities and dispositions, prefix digests, explicit completeness state, and
truncation. The total pull count continues after the bounded identity prefix is
full.

Discarded look-ahead window suffixes carry the `discarded_speculative`
disposition. An interrupted decision-point candidate can instead carry
`interrupted_before_evaluation` even if its speculative trial already ran.
Do not classify this work as acceptor rejections or applied moves.
Pull counts and trace prefixes can differ across evaluator
counts even when the final plan agrees. Compare global `ordinal` plus
`identity`; `candidate_index_scope` is `source_local_only`, so a leaf-local
`candidate_index` is not a cross-runtime identity.

Ordinary `get_status(...)`, `events(...)`, and `snapshot(...)` payloads do not
clone the trace. `Solver.solve(...)` rejects `candidate_trace` because the
synchronous API has no retained detail channel.

Use `QualifiedCandidateTraceProvenance` when an external harness has already
attested the schema, instance, initial state, core tree, and loaded build:

```python
from solverforge import QualifiedCandidateTraceProvenance

provenance = QualifiedCandidateTraceProvenance(
    schema_sha256="01" * 32,
    instance_sha256="02" * 32,
    initial_state_sha256="03" * 32,
    core_tree_sha256="04" * 32,
    build_sha256="05" * 32,
    producer="solverforge-bench",
)

handle = manager.solve(
    schedule,
    qualified_candidate_trace_provenance=provenance,
)
```

The digests are keyword-only lowercase SHA-256 strings and `producer` must be
non-blank. Qualified provenance is accepted per job only when the manager has
candidate tracing enabled. It is never inferred from a solution or accepted as
ordinary serializable solver config.

[Return to the guide](/docs/solverforge-python/solving-and-runtime/).

## Runtime details

- **Retained diagnostics**: ordered `phases` telemetry, run/per-phase
  `moves_speculative`, `discarded_speculative` trace outcomes, bounded format-3 candidate traces,
  atomic `telemetry_detail(...)`, and optional immutable
  `QualifiedCandidateTraceProvenance` supplied per managed job.
