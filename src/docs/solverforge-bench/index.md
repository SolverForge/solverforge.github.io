---
title: "solverforge-bench"
linkTitle: "solverforge-bench"
icon: fa-solid fa-chart-line
weight: 22
description: >
  Reproducible benchmark framework for SolverForge evidence across
  routing and scalar-assignment problems.
---

<h1>solverforge-bench</h1>

<%= render Ui::Callout.new do %>
`solverforge-bench` is a benchmark repository, not a runtime dependency. Use it
when you need reproducible evidence for SolverForge releases, candidate
changes, or runtime tuning.
<% end %>

[solverforge-bench 0.1.9](https://github.com/SolverForge/solverforge-bench/releases/tag/v0.1.9) groups
benchmarks by SolverForge solve shape and runs them through one shared Python
harness so timing, watchdog handling, result rows, logging, CSV output, and
optional PostgreSQL persistence stay comparable across problem families.

Problem packages are adapters. They load cases, build solver callables,
validate returned solutions, compute benchmark-specific fields, and hand the
result back to the shared framework.

## What It Provides

- **List-variable CVRP benchmarks** under `list-variable/cvrp/`, exercising
  SolverForge route-list solving on vehicle-routing instances
- **Scalar-variable employee scheduling benchmarks** under
  `scalar-variable/employee-scheduling/`, using the bundled INRC-II nurse
  rostering corpus
- **Scalar-variable job-shop scheduling benchmarks** under
  `scalar-variable/job-shop-scheduling/`, using the bundled JSPLIB instances
- **Large-scale benchmarks** for synthetic hospital rosters and delivery routes
  with time windows, each with a 300-second budget
- **One shared harness** for solver registration, run matrices, wall-clock
  timing, overshoot calculation, watchdog containment, result rows, CSV files,
  run logs, and solver stdout/stderr capture
- **TOML configuration** for benchmark selection, solvers, time limits, run
  kind, logging, watchdog settings, and PostgreSQL persistence
- **PostgreSQL warehouse output** for cron-driven and release-tagged runs,
  backed by checked-in SQL migrations and latest-run views

## Prerequisites

The validation targets need only Python. The benchmark targets also build the
native SolverForge adapters and every comparison adapter in the default solver
set, so a full run needs:

- `python3.14` (the Makefile's `HOST_PYTHON`) for the repository `.venv`
- a Rust toolchain with `cargo`, and `maturin` on `PATH`, for the native
  SolverForge adapters
- a JDK with `mvn` for the JVM-based comparison adapters
- `cmake` and a C++ compiler for the native comparison adapters; `curl` and
  `git` download their sources and release archives
- `taskset` (util-linux): benchmark runs pin each suite to its own CPU core
- for the `-db` targets, a PostgreSQL server, `psql`, and `sqlx`
  (`cargo install sqlx-cli --no-default-features --features postgres`)

The `*-solverforge-*` targets build only the native SolverForge adapter, so
they need Python, Rust with `maturin`, and `taskset`.

## Setup

Create the repository virtualenv with Python 3.14:

```bash
python3.14 -m venv .venv
. .venv/bin/activate
pip install -e .
```

The root Makefile uses the same `.venv` for all five suites, normalization,
and nightly runs. `make install-python-deps` creates
or refreshes it and installs the pinned published `solverforge` Python package
into it.

## Benchmark Families

| Family | Path | Scope |
| ------ | ---- | ----- |
| CVRP | `list-variable/cvrp/` | List-variable route planning |
| Employee scheduling | `scalar-variable/employee-scheduling/` | Scalar-variable shift assignment |
| Job-shop scheduling | `scalar-variable/job-shop-scheduling/` | Scalar-variable sequencing and machine allocation |
| Hospital rostering | `huge-scale/hospital-scale/` | Up to 100,000 shifts and 10,000 employees |
| Delivery routing | `huge-scale/delivery-scale/` | Up to 10,000 stops with time windows |

CVRP is the canonical list-variable benchmark. Employee scheduling and job-shop
scheduling are the canonical scalar-variable benchmarks: the first covers
nurse-to-shift assignment on INRC-II instances, the second covers operation
sequencing on JSPLIB instances.

## Common Commands

Validate adapters and reference data before treating a benchmark run as
evidence:

```bash
make validate-cvrp
make validate-employee-scheduling
make validate-employee-model-parity
make validate-job-shop-scheduling
make validate-hospital-scale
make validate-hospital-scale-model-parity
make validate-delivery-scale
make validate-delivery-scale-model-parity
```

Run quick smoke benchmarks:

```bash
make bench-cvrp-quick
make bench-cvrp-solverforge-quick
make bench-employee-scheduling-quick
make bench-employee-scheduling-solverforge-quick
make bench-job-shop-scheduling-quick
make bench-job-shop-scheduling-solverforge-quick
make bench-hospital-scale-quick
make bench-delivery-scale-quick
```

Run canonical benchmark sets:

```bash
make bench-cvrp
make bench-employee-scheduling
make bench-job-shop-scheduling
make bench-hospital-scale
make bench-delivery-scale
```

The quick CVRP target runs three instances at `1` and `10` seconds. The quick
employee-scheduling target runs `n005w4` at `1` and `10` seconds. The quick
job-shop target runs the JSPLIB `quick` group (`ft06` and `la01`) at `1` and
`10` seconds. The canonical employee-scheduling and job-shop targets use the
`canonical` group from their bundled manifests (INRC-II and all 162 JSPLIB
instances) and the `1`, `10`, and `60` second budgets. The
`*-solverforge-*` targets run the same slices with only native SolverForge.

## Unified Harness

The Make targets call the same root benchmark entrypoint:

```bash
PYTHONPATH=src:list-variable/cvrp/src:scalar-variable/employee-scheduling/src:scalar-variable/job-shop-scheduling/src \
  .venv/bin/python3 scripts/run_benchmark.py cvrp \
  --run-kind quick \
  --num-instances 3 \
  --time-limits 1 10

PYTHONPATH=src:list-variable/cvrp/src:scalar-variable/employee-scheduling/src:scalar-variable/job-shop-scheduling/src \
  .venv/bin/python3 scripts/run_benchmark.py employee-scheduling \
  --run-kind quick \
  --datasets n005w4 \
  --time-limits 1 10

PYTHONPATH=src:list-variable/cvrp/src:scalar-variable/employee-scheduling/src:scalar-variable/job-shop-scheduling/src \
  .venv/bin/python3 scripts/run_benchmark.py job-shop-scheduling \
  --run-kind quick \
  --dataset-set quick \
  --time-limits 1 10

PYTHONPATH=src:huge-scale/hospital-scale/src:huge-scale/delivery-scale/src \
  .venv/bin/python3 scripts/run_benchmark.py hospital-scale \
  --run-kind quick --dataset-set quick --time-limits 300

PYTHONPATH=src:huge-scale/hospital-scale/src:huge-scale/delivery-scale/src \
  .venv/bin/python3 scripts/run_benchmark.py delivery-scale \
  --run-kind quick --dataset-set quick --time-limits 300
```

Shared options include:

```text
--config CONFIG
--solver SOLVER
--time-limits SECONDS...
--run-kind quick|candidate|tag
--nightly | --no-nightly
--release-tag TAG
--save-postgres | --no-save-postgres
--postgres-url URL
--log-level LEVEL
--show-solver-output | --no-show-solver-output
--capture-solver-output | --no-capture-solver-output
```

`cvrp` adds `--num-instances`. `employee-scheduling` and `job-shop-scheduling`
add `--dataset-set` and `--datasets`.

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

## TOML Configuration

Use a TOML file when a run needs to be repeatable outside a Make target:

```toml
benchmark = "cvrp"
solver = ["solverforge"]
time_limits = [1]
run_kind = "quick"
nightly = false

[postgres]
save = false
url = "postgresql://postgres@localhost/solverforge_bench"

[logging]
level = "INFO"
show_solver_output = true
capture_solver_output = true

[benchmarks.cvrp]
num_instances = 3

[benchmarks.employee-scheduling]
dataset_set = "quick"
datasets = ["n005w4"]
```

Command-line options override TOML values. Make targets accept the same file
through `BENCH_CONFIG`:

```bash
make bench-cvrp-quick BENCH_CONFIG=benchmark.example.toml
```

Use `benchmark.nightly.example.toml` as the cron-oriented template for the
combined nightly job.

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

## Published Results

The [December 18 comparison](/benchmarks/) includes 5,691 attempts. One solver’s
899 attempts come from the December 13–14 runs at `2642ff486339f1d523219b1568110b9a23325264`.
The input hashes and budgets match across both sets. The [download](/benchmarks/results.json)
keeps each attempt’s original `run_id`. The tables below cover the 4,792 attempts from
[solverforge-bench 0.1.11](https://github.com/SolverForge/solverforge-bench/releases/tag/v0.1.11),
commit `a49a60a442180fb7e482dc8d69b917aad008cf91`.
The three catalog runs completed on December 18, 2026 (UTC):

| Problem | Instances | Published results | Run |
| --- | --- | --- | --- |
| CVRP | 100 | 1,800 | `3a09ef4f-9ffe-41df-a5d5-ea6e214276a3` |
| Employee scheduling | 37 | 555 | `61367e93-3983-457a-8da4-8578819927b5` |
| Job-shop scheduling | 162 | 2,430 | `d339fc3e-6453-41e3-9714-1f304f555d5e` |

These runs tested native SolverForge **0.32.2** and Python **0.8.2**; the
[results page](/benchmarks/) lists every solver and version in each matrix.
Each matrix covers the 1, 10, and 60 second budgets.
Official references cover every selected instance in all three problems.

The two synthetic runs completed on December 17, 2026 (UTC). Both tested
native SolverForge **0.32.2** with a 300-second budget. Three solvers ran
on hospital rostering and four on delivery routing:

| Problem | Instances | Published results | Run |
| --- | --- | --- | --- |
| Hospital rostering at scale | 1 | 3 | `c4b6eac8-05d2-41fa-994e-933f848a6fc0` |
| Delivery routing at scale | 1 | 4 | `5f71aa9f-febe-47ce-a78e-088f79ac5486` |

Their instances are synthetic and carry no reference value, so the results page
ranks their solvers by score: fewer hard-constraint violations first, then lower
soft cost. A feasible plan's score is its validator cost.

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

## External References

- [GitHub repository](https://github.com/SolverForge/solverforge-bench)
- [Benchmark methodology](/blog/technical/2026/05/14/how-we-benchmark-solverforge/)