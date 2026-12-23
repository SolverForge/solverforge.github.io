---
title: "What a check proves"
description: "A matching objective can hide an overloaded van. Check the assignment as well as the number."
---

## What a check establishes

### Keep and inspect the original

Studio starts from a folder, a formulation, a known solution, a hand-written heuristic, a paper or a Studio dataset. It keeps original bytes and records where they came from. It shows the formulation, variable domains, coefficient ranges, bounds, objective and assumptions, and separates equations read from a file from equations an agent inferred.

The mapping links each business ID to source variables, the optimizer's decision and the judge's rule, with source locations. Unmapped decisions, auxiliary variables, rounding and missing units are shown. A name match is not a mapping. A project without a mapping can still be inspected and solved; Studio shows exactly what cannot be checked.

### HiGHS checks, bounds and repairs

One pinned native library with matching Rust bindings, behind a small owned module: one handle per job, destroyed exactly once, return codes checked separately from model status. LP and MIP first; convex QP only with a known analytic case. Integers are never relaxed silently.

| Operation | Procedure | What it may conclude |
|---|---|---|
| Target | Solve the original with recorded settings and limits; check the result | Optimal within stated tolerances when status and proof support it; otherwise best plan and bound separately |
| Check a plan | Rebuild the original variables, check domains and rows, pin decisions on a fresh copy | Whether a completion exists for these pins |
| Diagnose | Residuals, scale, conflicting pins; IIS only when supported | A demonstrated conflict, not a single blamed row |
| Relax | Clone, relax integrality explicitly, compare | A bound, never a feasible integer plan |
| Repair | Lock committed decisions, restrict the free part, solve within the remaining budget, re-check the whole plan | Optimal within the restriction at most; never a global bound |

Statuses stay distinct: optimal, infeasible, unbounded, infeasible or unbounded, time, node or iteration limit, interrupted, numeric failure, bad input, unknown. Bounds and gaps are shown in original units, and no percentage is shown when its denominator is near zero.

### The judge

The judge never calls an optimizer's score function. It prefers the practitioner's own checker or original model. A checker the agent wrote is labelled provisional until reviewed against examples. Studio keeps apart: agreement with the implementation, feasibility in the original mathematics, feasibility in the business rules, and quality. A judge error means **unknown**, never pass.

- **Arithmetic:** exact integers for counts and money; continuous residuals with absolute, relative and integrality tolerances.
- **Rejected input:** NaN, infinity, duplicates, unknown IDs and missing decisions.
- **Edge tests:** each side of every threshold, forbidden pairs, zero capacity, ties, objective sign, time zones and rounding.

For a mismatch, Studio saves the input, assignment, mapping, versions and the first differing term. It shrinks the case while the same disagreement holds, labels it "reduced", and saves it as a regression with one action.

### The extra crate

Studio ships one sample project, opened through the same screens as any user project. It shows the whole loop in a minute. It is data, not code.

![Check: conversation and live analysis](https://raw.githubusercontent.com/SolverForge/solverforge-studio/8aadc0ca05795985fc59236aa2dcc860194fedfc/docs/studio/visuals/studio-load.webp)

Van 2 starts with 98 crates and Van 3 with 99. Each holds 100. Two more crates must be assigned: C-100 (`a`) and C-101 (`b`). Sending them with Van 2 costs 9 and 6 extra minutes respectively.

- Binary decisions `a2 + a3 = 1`, `b2 + b3 = 1`. Minimize `9 a2 + 6 b2` minutes.
- Remaining capacity: `a2 + b2 ≤ 2`, `a3 + b3 ≤ 1`. The faulty optimizer in the sample allows two more on Van 3.
- **The trap:** with C-101 fixed to Van 2, both return the same optimum, so a benchmark-only check passes. Releasing the pin and checking every assignment exposes the fault.

| C-100 | C-101 | Loads V2 / V3 | Trusted model | Faulty optimizer |
|---|---|---|---|---|
| 2 | 2 | 100 / 99 | 15 min | 15 min |
| 2 | 3 | 99 / 100 | 9 min | 9 min |
| 3 | 2 | 99 / 100 | 6 min | 6 min |
| 3 | 3 | 98 / 101 | Infeasible | 0 min |

![Selection follows the row into formulation and code](https://raw.githubusercontent.com/SolverForge/solverforge-studio/8aadc0ca05795985fc59236aa2dcc860194fedfc/docs/studio/visuals/studio-model.webp)

Clicking `101 > 100` shows `99 + 1 + 1`, highlights both contributors and jumps to the mapped row. Studio never invents a single guilty crate. With C-100 locked, C-101 is the only movable one; without the lock, both repairs show with their costs.

**Repairing a plan and correcting a model are different actions.** A repair creates a child plan. A correction produces a reviewed source change and reruns the affected cases.

![Preview the move before applying](https://raw.githubusercontent.com/SolverForge/solverforge-studio/8aadc0ca05795985fc59236aa2dcc860194fedfc/docs/studio/visuals/transfer-preview.webp)

The move preview shows an outline at the destination with the original still visible: "Van 3: 101 → 100 · Van 2: 98 → 99 · 6 additional minutes." Discard leaves the original digest unchanged. Apply creates a child with the pin, cause and check report.

The native HiGHS probe for the sample runs with `make case` and must match `observed.txt` exactly.

## When the cheapest assignment uses unqualified people

GLPK’s `assign.mod` minimizes assignment cost and assumes any agent can do any task. For this exercise, add a separate qualification requirement in SolverForge. Register the [crew-tasks model](https://github.com/SolverForge/solverforge-studio/tree/8aadc0ca05795985fc59236aa2dcc860194fedfc/crates/service/tests/fixtures/custom/crew-tasks) and use **Import…** to load [qualifications.json](https://github.com/SolverForge/solverforge-studio/blob/8aadc0ca05795985fc59236aa2dcc860194fedfc/docs/studio/case/qualifications.json) for that model.

1. Copy [assign.mps.mapping.json](https://github.com/SolverForge/solverforge-studio/blob/8aadc0ca05795985fc59236aa2dcc860194fedfc/docs/studio/case/assign.mps.mapping.json) beside the GLPK export and reopen the folder. The mapping is tied to the exact GLPK 5.0 output above. If the digest differs, inspect the export and verify each row and column before updating the mapping.
2. Check the `.sol` file. In **SolverForge**, select the qualifications dataset, choose **Evaluate displayed assignment**, then **Save discrepancy**. The assignment costs 76 and satisfies the source equations. Tasks 1 and 2 require skills their assigned agents lack.
3. Choose **Edit decisions**. The link `assign.mps:18` opens the equation for task 1. Assign `agent5` to `task1` and `agent1` to `task2`. **Check edits** reports a cost of 99 and a score of `0hard/0soft`. Save the corrected dataset. **Regressions → Replay with SolverForge** still shows the original failure.
4. To see incomplete coverage, copy `assign.mps` to `partial.mps` and the mapping to `partial.mps.mapping.json`. Remove the `task8` decision from the copy. Reopen the folder and choose **Solve original** on `partial.mps`. The mathematical optimum is still 76. Studio lists the eight unmapped columns and disables the SolverForge assignment check.

The mapping sets `"continuous": true` on each decision because GLPK declares nonnegative continuous variables. Their sum must equal one. Studio only translates a row with exactly one 1 and all other entries 0. Try fixing `x[1,1]` to `0.5` and choosing **Complete with 1 fixed** on the full model. The resulting split is mathematically feasible, but Studio won’t round it into a staff assignment.

[Check and repair a plan](/use-cases/solverforge-studio/manual/check-and-repair/).
