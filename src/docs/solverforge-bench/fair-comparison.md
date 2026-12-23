---
title: "Compare solvers fairly"
description: "Read timing exclusions and check what a cost is compared against."
---

## Timing Contract

The solver receives the requested time limit. The parent measures elapsed time
from worker launch, including startup. A result returned after 110% of the
budget remains in the evidence but earns no competitive credit. The watchdog
stops a runaway worker at the greater of 125% of the budget or the budget plus
5 seconds.

The harness records these diagnostics at the default tolerance:

```text
overshoot_seconds = max(0, actual_time_seconds - time_limit_seconds)
overshoot_ratio = overshoot_seconds / time_limit_seconds
wall_time_over_limit = actual_time_seconds > time_limit_seconds * 1.1
```

Only watchdog-killed invocations lose the returned solution, because the child
process was forcibly terminated.

## Official References

CVRP, employee scheduling and job-shop scheduling each keep a versioned catalog
beside their instances. The two synthetic suites use validator scores instead.

The December 15, 2026 CVRPLIB Set X table lowered 13 best-known costs. All 100
inputs were unchanged. The 18 updated solution files serve only to validate
routes. Solvers start with empty routes.

Published gaps use the catalog included in the [download](/benchmarks/results.json).
When a bound changes, `recorded_reference_cost` and `recorded_quality_ratio`
retain the original values alongside the updated comparison. The measured
costs, run IDs and original warehouse catalog pins stay unchanged.

Each value carries the source that published it, that source's revision, and
whether the value is a proven optimum or a best known upper bound. Those are
different claims, so they are never mixed silently — a solver that matches a
proven optimum has no gap, while one that matches a best known bound may still
be above the true optimum.

| Problem | Instances with an official value | Source |
| ------- | -------------------------------- | ------ |
| CVRP | 100 of 100 | CVRPLIB Set X table; proven optima where the table marks the instance closed, best known bounds otherwise |
| Job-shop scheduling | 162 of 162 | ScheduleOpt best-known catalogue |
| Employee scheduling | 37 of 37 (9 bundled reference solutions plus 28 validated finalist scores) | INRC-II official test dataset and validated competition results; best known bounds, not optima |

The public ranking policy (`wall-110-v1`) credits a result only when the worker
finishes within 110% of the requested budget, including the boundary. This applies
to the recorded wall times of every solver. Slower returns remain in the evidence
and attempt counts. The separate watchdog stops workers after the budget plus
the greater of 25% of that budget or 5 seconds. Killed workers earn no credit.

At each gate, count hard-feasible results within tolerance. Break ties by the
same counts at earlier gates, shortest first, then by lower mean gap and lower
validated mean cost over qualifying solutions. Solver ID resolves exact ties.
First feasible gate counts each instance once at its earliest qualifying budget.
Budget tests are independent; we do not record first-incumbent timestamps.
Large-scale problems rank eligible scores by hard violations, then soft cost.
Elapsed time never breaks a tie.

Regenerate a catalog from its source, or check that a committed one still
matches the source it claims:

```bash
make verify-reference-catalogs   # every catalog reproduces from its source
make load-reference-catalogs     # carry the committed values into PostgreSQL
```

`verify-reference-catalogs` fails when a committed value no longer regenerates,
so a hand-edited reference cannot reach the warehouse. Loading is idempotent and
updates `benchmark_reference_catalog`; the `benchmark_reference_resolved` view
shows the current catalog cost alongside the recorded cost. It uses the current
cost when available and falls back to the recorded one. Each run keeps its
original catalog digest.

Where no official value exists, the run reports that absence rather than
substituting a bound of its own. The employee-scheduling canonical selection
grades the exact scenario, history, and ordered-week combinations covered
by those 37 official values. Its results report both feasibility and reference
gaps. On the published results page the coverage is stated per problem, next
to the numbers.

[Return to the guide](/docs/solverforge-bench/).
