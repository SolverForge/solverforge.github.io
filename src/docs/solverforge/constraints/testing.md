---
title: "Test a constraint"
description: "Isolate a single violation before asking the solver to improve a plan."
---

Take a shift requiring an electrician and two available employees. Only one has that skill. Give the shift to each in turn and score the two assignments with the same model. Keep the date, demand and hours fixed.

| Assignment | Required skill matches | Expected hard impact of a unit penalty |
|---|---|---|
| Electrician | Yes | 0 |
| Other employee | No | −1 |
| No employee | No joined employee | 0 from this join; test coverage separately |

## Check the explanation

Inspect [the matching rows](/docs/solverforge/constraints/score-analysis/). Check the rule name, shift ID, employee ID, match count and score level. A correct total can hide a missing penalty cancelled by a duplicated one. For a pair rule test reversed order, self-pairs and a tie at the boundary.

## Change one fact

Remove the qualification, evaluate again, then restore it. Compare each incremental result with a fresh evaluation of the same assignment. Repeat with weight zero and with a non-unit multiplier. For a grouped rule include the first insertion and the last removal from a bucket.

[Work through a complete maintenance schedule](/docs/getting-started/maintenance-planning-with-the-agent-skill/).
