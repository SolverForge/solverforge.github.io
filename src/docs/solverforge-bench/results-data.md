---
title: "Read benchmark data"
description: "Trace a result from a row to the stored run."
---

## PostgreSQL Results

Normal benchmark targets write CSV evidence artifacts. The `-db` targets apply
migrations and save the same run to PostgreSQL:

```bash
make db-check
make db-create
make db-migrate

make bench-cvrp-quick-db
make bench-employee-scheduling-quick-db
make bench-job-shop-scheduling-quick-db
make bench-nightly-db
```

`make bench-nightly-db` is the cron entrypoint. It builds all five benchmark
stacks, applies migrations once, then runs full CVRP, canonical employee
scheduling, canonical job-shop scheduling, hospital-scale, and delivery-scale,
each pinned to its own core, as one PostgreSQL-saving nightly job.

PostgreSQL stores run catalog data, solver versions, and per-result rows.
Warehouse diagnostics read `benchmark_result_facts`, `latest_benchmark_runs`,
or `latest_benchmark_result_facts` instead of reconstructing the run/result
join. Published results read only `publishable_benchmark_runs`,
`publishable_benchmark_result_facts`, or their `latest_publishable_benchmark_runs`
and `latest_publishable_benchmark_result_facts` counterparts: those views admit
only completed runs from a clean, identified commit with a complete
expected/observed matrix, valid fair-start witnesses, and complete runtime
provenance. `benchmark_run_publication_audit` names the criterion that withheld
a run.

## Result Columns

Generated CSV rows use one global snake_case schema. Core columns include:

```text
run_id, benchmark_name, benchmark_category, dataset, dataset_set, instance,
instance_size, solver, solver_version, time_limit_seconds,
actual_time_seconds, overshoot_seconds, overshoot_ratio,
wall_time_over_limit, watchdog_limit_seconds, watchdog_killed, run_error,
solver_stdout_path, solver_stderr_path, hard_feasible, cost, reported_cost,
fresh_cost, reference_cost, quality_ratio, validation_error,
solution_artifact
```

Benchmark-specific fields such as `nurses`, `weeks`,
`validator_model_delta`, and `score_drift` are preserved as optional native
columns.

[Return to the guide](/docs/solverforge-bench/).

## Read a first-feasible result

In the [December 18, 2026 comparison](/benchmarks/), select capacitated vehicle routing. Of 100 instances, SolverForge first earned feasibility credit on 99 at the one-second budget and on one at ten seconds. None first qualified at sixty seconds and none remained unsolved. The ten-second column counts **one new instance**, not one feasible result overall.

These are disjoint groups by the first qualifying budget, not exact times to the first solution. In the [published data](/benchmarks/results.json), filter `results` by `benchmark_name = cvrp` and `solver = solverforge`. For each `instance`, take the smallest `time_limit_seconds` with `hard_feasible`, no error, no watchdog kill and no `wall_time_over_limit`. Count each instance once. A returned plan can appear in the raw evidence without earning credit: [check its elapsed time](/docs/solverforge-bench/fair-comparison/#timing-contract).
