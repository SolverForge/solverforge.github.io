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

Check the toolchain and data each adapter needs. [Run a benchmark](/docs/solverforge-bench/run/#prerequisites).

## Setup

Prepare the environment for a first run. [Run a benchmark](/docs/solverforge-bench/run/#setup).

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

Select cases and launch a run. [Run a benchmark](/docs/solverforge-bench/run/#common-commands).

## Unified Harness

See which steps the harness shares across adapters. [Run a benchmark](/docs/solverforge-bench/run/#unified-harness).

## Timing Contract

Check which work counts against the time budget. [Compare solvers fairly](/docs/solverforge-bench/fair-comparison/#timing-contract).

## TOML Configuration

Choose a profile and override its settings. [Run a benchmark](/docs/solverforge-bench/run/#toml-configuration).

## PostgreSQL Results

Trace a stored row to its run. [Read benchmark data](/docs/solverforge-bench/results-data/#postgresql-results).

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

Check whether a gap uses a proven optimum or a best-known cost. [Compare solvers fairly](/docs/solverforge-bench/fair-comparison/#official-references).

## Result Columns

Read the score, validation outcome and timing fields. [Read benchmark data](/docs/solverforge-bench/results-data/#result-columns).

## External References

- [GitHub repository](https://github.com/SolverForge/solverforge-bench)
- [Benchmark methodology](/blog/technical/2026/05/14/how-we-benchmark-solverforge/)