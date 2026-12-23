---
layout: studio_manual
title: "Bring your equations"
description: "Open an LP or MPS file and find out what it can prove."
---

Skip this chapter and the next if you don't have a mathematical model. The built-in
models don't need one.

If you do, keep it. SolverForge searches quickly but can't prove how good its plan is.
HiGHS, the solver inside Studio, works on your equations as you wrote them. It may be too
slow to find the best plan, and still tell you how far away the best plan could be.

## Open a file

Choose **Formulations**, then **Open file…**, and pick an `.lp` or `.mps` file. Studio keeps its
own copy with the companion files in that folder. If you change the file on disk,
press **Refresh**. Open **Versions** to inspect an earlier copy, even after the
original file has moved. Studio stores the full report separately from the database.
Include the [whole data folder in your backup](/use-cases/solverforge-studio/manual/settings-and-backups/#back-up).

The matrix shows variables across and constraints down. Select a cell to find the same
variable in the inspector, and **Source** to see the line it came from.

## Solve it

Press **Solve original**. The limit is one second unless you change it: open **Limits** and
set **Seconds**, up to 3600.

![An LP file solved in Studio, with its assignment and matrix](/images/use-cases/studio-manual/formulation.webp)

Read the result in this order.

- **Optimal assignment** means HiGHS proved that nothing is better, within its tolerance.
- If time ran out you may get a plan and a **bound**. The best plan can't beat the bound.
  With a plan at nine minutes and a bound of six, you could save three minutes at most.
  Nobody has shown that six is possible.
- **No feasible solution** means the equations contradict each other or your fixed values.

**Relax integers** drops the whole-number requirement. It gives a quick bound. The result
isn't a plan, because half a crate can't ride on a van.

## Find a contradiction

When fixed values make the model infeasible, select a constraint or a fixed variable and
use the test button. Studio removes it from a copy and solves again. If the copy becomes
feasible, that item is part of the conflict. It is rarely the only one.

## Check a solution you already have

Put the solution beside the model, with `.sol` added to the full name: `load.lp` and
`load.lp.sol`. Open the model, choose **Assignment** and press **Check .sol file**.

Studio reads HiGHS and GLPK solution files, or a plain list with one name and value per
line. GLPK numbers its columns, so keep the `.glp` file from the same run beside it. Every
variable must appear once. Files can be up to 1 MiB.

Studio recalculates each constraint and the objective without solving. It tells you the
values satisfy the equations. It doesn't tell you they are the best, or that the equations
describe your business.

## Try values by hand

**Use result values** copies a result into the inspector. Change what you like, then:

- **Check assignment** tests exactly those values;
- **Solve from values** uses them as a starting point and may change all of them;
- the **Complete with %1 fixed** button, which shows how many you fixed, keeps those and
  solves the rest.

**Save regression** keeps a failing case, so you can replay it after you fix the model.

## The other tabs

**Numerics** shows the range of coefficients and the largest violations. **Provenance** shows
the hashes of everything Studio read, and how the file was generated if you supply an
[export declaration](https://github.com/SolverForge/solverforge-studio/blob/master/docs/studio/case/export.md#record-how-the-model-was-generated).
**SolverForge** connects the equations to a SolverForge model, which is the next chapter.
