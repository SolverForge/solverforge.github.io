---
title: "solverforge 0.32.x: Smaller Join State and Faster List Search"
date: 2026-12-02
draft: false
description: >
  SolverForge retains only accepted join rows, stores each retained key once,
  lends load-balance results to the scorer, and makes list and route moves
  cheaper to try.
---

**solverforge 0.32.x** follows `solverforge 0.31.5`. `cargo add solverforge`
installs 0.32.2; Rust `1.95` remains the minimum. `solverforge-cli 4.3.0`
scaffolds core `0.32.1`. The Python binding and worked use cases have separate
release schedules and still target core `0.31.2`.

## What Changed

Fluent join and self-join filters now run before the scoring engine retains
output rows. Rejected pairs never enter the retained result. Accepted pairs
are published once per change, including when both inputs change together.
Retained indexes store each key once and track rows by slot; grouped joins
use the group's existing key and check equality when hashes collide.

`load_balance` lends its live result to the scorer. Unfairness is available
through `unfairness()`, and per-item loads can be read without copying a map.

### Required construction finishes again (0.32.2)

From 0.31.5 through 0.32.1, construction could run forever on a scalar
assignment group whose required-entity predicate reads the row's own value,
such as "required while unassigned". Placing a row made it read as optional,
so the next required placement displaced it instead of taking a free value;
the displaced row read as required again, and two rows traded one value
without end. Construction now keeps a row required once it has read as
required, so every required placement assigns a row without unassigning
another, and construction ends. When required rows outnumber their values,
construction stops with the extra rows unassigned for the completion check
to report. Every other search path is unchanged.

### Cheaper list and route moves (0.32.1)

List ruin-and-recreate puts removed elements back on the lists near where they
came from. On a list variable with a cross-position distance meter and no
owner hook, precedence or element groups, recreate tries the lists the ruin
removed from and the non-empty lists nearest each removed position, at most
eight, plus the first empty list. Recreate also reads from the constraints how
edits to different lists interact: when every constraint scores single
entities or counts which values the lists hold, it re-tries only the list its
last placement changed and places exactly what full rounds place.

List moves run on the elements directly, without undo journals, and an
existence join settles its membership once per variable change. Local search
skips trials that only reverse whole lists without changing the score, and
ruin trials that rebuild the ruined lists exactly as they were.
`k_opt_move_selector` no longer emits reconnections that reverse a
one-element segment; every route it reached before is still reachable.

On the selector-cursor benchmark against 0.32.0 (i5-12400), list
ruin-and-recreate went from 409.0 ms to 41.0 ms median wall time for the same
16 moves, and route shadow updates went from 27,405 to 2,137 heap allocations
for the same 2,048 moves. These figures measure the cost of trying a move, not
plan quality.

`savings_feasible_shared_by_metric_class = true` on
`#[planning_list_variable]` declares that a custom savings `feasible` hook
answers alike for every owner of one metric class, as the `domain = "cvrp"`
profile already does. Clarke-Wright then asks one owner per class. Entity pins
are read through `PlanningSolution::is_entity_pinned`, which
`#[planning_solution]` generates.

## Upgrade Checklist

- Move the Rust dependency to `0.32.2`. Apps with required assignment groups
  on 0.31.5 through 0.32.1 should upgrade.
- Replace `balance.loads().get(&key).copied()` with `balance.load(&key)`.
  `LoadBalance::loads()` now yields `(&K, i64)` entries. Iterate those entries
  directly, or explicitly collect them if your application needs an owned map.
- If you implement a low-level grouped join, use `GroupEqualPlan` with
  `GroupLeft` or `GroupRight` in place of `ViewEqualPlan` with `GroupKey`.
  Fluent group and complement builders select the plan themselves.
- If you use `LoadBalanceAccumulator` directly, pass the token returned by
  `accumulate` to `retract` rather than reconstructing it from the input.
- If you assemble an `EntityDescriptor` by hand, drop `with_pin_predicate`;
  the descriptor no longer has `is_pinned` or `has_pin_predicate`. A
  hand-written `PlanningSolution` implements `is_entity_pinned` and sets
  `HAS_PINNED_ENTITIES = true` instead.
- If you implement `Move` yourself, drop any `do_move_with_scratch` and
  `undo_move_with_scratch` overrides; `do_move` and `undo_move` are the whole
  contract.

## Release History

| Version | Published | Changes |
| --- | --- | --- |
| `0.32.2` | 2026-12-10 | Keep a required row required for the rest of construction, so required assignment construction ends. |
| `0.32.1` | 2026-12-08 | Recreate list ruins on nearby lists, run list moves without undo journals, skip reversal-only and unchanged-ruin trials, and let custom savings hooks share feasibility by metric class. |
| `0.32.0` | 2026-12-02 | Filter accepted rows before retention, store retained keys once, and lend load-balance results. |

`v0.32.2` points to `e34828933d40a913afe2949fb914de24bab78e79`.
[CI](https://github.com/SolverForge/solverforge/actions/runs/48472946324) and the
[Release workflow](https://github.com/SolverForge/solverforge/actions/runs/48472949373)
passed, and all nine crates are on crates.io. The release passed all 20
zero-regression cases against 0.32.1.

`v0.32.1` points to `ad67d2e007b1823c3bb53cd6a526f5623720f8da`.
[CI](https://github.com/SolverForge/solverforge/actions/runs/48186107836) and the
[Release workflow](https://github.com/SolverForge/solverforge/actions/runs/48186111842)
passed, and all nine crates are on crates.io. The release passed all 20
zero-regression cases against 0.32.0. Its two k-opt cases list 3,830 and 4,892
candidates where 0.32.0 listed 4,760 and 6,844: the difference is the
one-element reversals the selector no longer emits.

`v0.32.0` points to `a610739fbda8e37925de137588c8c4c60a5bcaff`.
[CI](https://github.com/SolverForge/solverforge/actions/runs/46841363797) and the
[Release workflow](https://github.com/SolverForge/solverforge/actions/runs/46841390403)
passed, and all nine crates are on crates.io. The merged implementation passed
all 22 zero-regression cases against 0.31.5. Both nurse-rostering instances from
[#283](https://github.com/SolverForge/solverforge/issues/283) remained feasible
in all three runs at the 1-second solver budget.

[0.32.2 release](https://github.com/SolverForge/solverforge/releases/tag/v0.32.2) ·
[0.32.1 release](https://github.com/SolverForge/solverforge/releases/tag/v0.32.1) ·
[0.32.0 release](https://github.com/SolverForge/solverforge/releases/tag/v0.32.0) ·
[Compare v0.32.1 to v0.32.2](https://github.com/SolverForge/solverforge/compare/v0.32.1...v0.32.2) ·
[Compare v0.32.0 to v0.32.1](https://github.com/SolverForge/solverforge/compare/v0.32.0...v0.32.1) ·
[Compare v0.31.5 to v0.32.0](https://github.com/SolverForge/solverforge/compare/v0.31.5...v0.32.0) ·
[API](https://docs.rs/solverforge/0.32.2/solverforge/) ·
[Collectors](/docs/solverforge/constraints/collectors/) ·
[List move selectors](/docs/solverforge/solver/list-move-selectors/) ·
[0.31.x release note](/blog/releases/2026/11/17/solverforge-0-31-x/)
