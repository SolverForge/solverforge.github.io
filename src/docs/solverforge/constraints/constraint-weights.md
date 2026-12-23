---
title: "Change constraint weights"
description: "Change the cost of a violation without recompiling. A zero multiplier disables the rule."
---

Suppose five minutes of travel cost five soft points. A multiplier of ten makes that fifty. It does not change the travel time itself. Check the `weight_multiplier` in [score analysis](/docs/solverforge/constraints/score-analysis/) before comparing plans.

## Set the weights

Declare one solution field `#[constraint_weights] pub weights: ConstraintWeights`. Start with `ConstraintWeights::new()`. Set `weights.set("Travel time", 10).set("Overtime", 0)` only if those names match your constraints exactly. Call `Schedule::validate_constraint_weights(&weights)` before submitting the job.

- Use non-negative integers up to `MAX_CONSTRAINT_WEIGHT_MULTIPLIER`. Unknown names and excessive multipliers fail the job at startup.
- Omitted names keep multiplier one. Zero disables a rule, even at a hard level. Never expose a mandatory safety rule as a preference slider.
- A baseline of ten on a 0–20 slider allows finer changes than a baseline of one. Use the smallest useful base unit in the rule itself.

## During a solve

Submit a [problem change](/docs/solverforge/solver/solver-manager/#problem-changes) replacing the weights. The solver validates them, rescores and restarts the phase sequence. All ones use the unweighted director. Crossing that boundary switches directors without resetting the job's limits, statistics or event stream. A bad update fails the job.

[Check the rule on a tiny plan](/docs/solverforge/constraints/testing/).

## Runtime details

- **Constraint weights and problem changes**: a `#[constraint_weights]`
  solution field scales each named constraint, and analysis reports its
  `weight_multiplier`. `ProblemChange` values submitted to a running job are
  applied at runtime safe points in submission order.
