---
title: "Run a benchmark"
description: "Prepare the adapters, select the input and run the harness."
---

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

[Return to the guide](/docs/solverforge-bench/).
