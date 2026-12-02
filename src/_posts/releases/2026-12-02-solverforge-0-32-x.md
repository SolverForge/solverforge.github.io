---
title: "solverforge 0.32.x: Smaller Join State and Faster Incremental Scoring"
date: 2026-12-02
draft: false
description: >
  SolverForge retains only accepted join rows, stores each retained key once,
  and exposes load-balance results without copying the load map.
---

**solverforge 0.32.x** follows `solverforge 0.31.5`. `cargo add solverforge`
installs 0.32.0; Rust `1.95` remains the minimum. The CLI scaffold, Python
binding, and worked use cases have separate release schedules and still target
core `0.31.2`.

## What Changed

Fluent join and self-join filters now run before the scoring engine retains
output rows. Rejected pairs never enter the retained result. Accepted pairs
are published once per change, including when both inputs change together.
Retained indexes store each key once and track rows by slot; grouped joins
use the group's existing key and check equality when hashes collide.

`load_balance` lends its live result to the scorer. Unfairness is available
through `unfairness()`, and per-item loads can be read without copying a map.

## Upgrade Checklist

- Move the Rust dependency to `0.32.0`.
- Replace `balance.loads().get(&key).copied()` with `balance.load(&key)`.
  `LoadBalance::loads()` now yields `(&K, i64)` entries. Iterate those entries
  directly, or explicitly collect them if your application needs an owned map.
- If you implement a low-level grouped join, use `GroupEqualPlan` with
  `GroupLeft` or `GroupRight` in place of `ViewEqualPlan` with `GroupKey`.
  Fluent group and complement builders select the plan themselves.
- If you use `LoadBalanceAccumulator` directly, pass the token returned by
  `accumulate` to `retract` rather than reconstructing it from the input.

## Release History

| Version | Published | Changes |
| --- | --- | --- |
| `0.32.0` | 2026-12-02 | Filter accepted rows before retention, store retained keys once, and lend load-balance results. |

`v0.32.0` points to `a610739fbda8e37925de137588c8c4c60a5bcaff`.
[CI](https://github.com/SolverForge/solverforge/actions/runs/46841363797) and the
[Release workflow](https://github.com/SolverForge/solverforge/actions/runs/46841390403)
passed, and all nine crates are on crates.io. The merged implementation passed
all 22 zero-regression cases against 0.31.5. Both nurse-rostering instances from
[#283](https://github.com/SolverForge/solverforge/issues/283) remained feasible
in all three runs at the 1-second solver budget.

[Release](https://github.com/SolverForge/solverforge/releases/tag/v0.32.0) ·
[Compare v0.31.5 to v0.32.0](https://github.com/SolverForge/solverforge/compare/v0.31.5...v0.32.0) ·
[API](https://docs.rs/solverforge/0.32.0/solverforge/) ·
[Collectors](/docs/solverforge/constraints/collectors/) ·
[0.31.x release note](/blog/releases/2026/11/17/solverforge-0-31-x/)
