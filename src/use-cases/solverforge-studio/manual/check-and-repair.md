---
layout: studio_manual
title: "Check a plan and repair it"
description: "The crate that didn't fit, and how to catch the next one."
---

An optimizer with a mistake in its rules gives you a confident wrong answer. Scoring the
plan again won't help, because the score repeats the mistake. You need a second opinion
that doesn't use the same code.

Studio has a sample that shows this. Choose **Search** in the sidebar, then **Van loading sample**.
Studio makes a copy for you and **Check** appears in the sidebar.

## The plan that looked perfect

Two crates are left to load. Van 2 holds 98 and Van 3 holds 99, and each has room for 100.
Sending a crate with Van 2 costs extra time: nine minutes for C-100, six for C-101.

The optimizer put both on Van 3 and reported zero minutes. That makes 101 crates.

![Check showing Van 3 with one crate too many](/images/use-cases/studio-manual/check.webp)

**Check** gives two verdicts. **Formulation** says whether the plan satisfies the equations in
`load.lp`. **Business rules** counts the crates directly and uses neither the equations nor the
optimizer's score. Each can be **Pass**, **Fail** or **Unknown**. Unknown is not a pass. It means
nobody has shown the plan is right.

## Find the cause

Select the overload. Studio marks both crates, because neither is at fault alone, and
**Formulation and source** shows the line that limits Van 3.

## Repair it

1. Select C-101 and choose Van 2 as its destination.
2. Press **Preview move**. Van 3 goes from 101 to 100, Van 2 from 98 to 99, and the plan
   costs six minutes.
3. Press **Apply**. The original stays available under **Show original**.

Pin a crate first if it must not move. Studio then finds the cheapest repair for the rest.
A bound shown there holds only for the crates you kept in place.

## Repair the optimizer too

You have fixed one plan. The optimizer still believes 101 crates fit, and tomorrow it will
do it again.

Press **Show original** to bring the bad plan back, then **Save regression** to keep it. Now press **Correct model and replay**. Studio
fixes the rule in your copy of the sample, builds it and offers it the same overload. This
time it is rejected.

Trying a handful of good plans would never have shown the fault. Here is every possibility:

| C-100 | C-101 | Your equations | Faulty optimizer |
|:--|:--|--:|--:|
| Van 2 | Van 2 | 15 min | 15 min |
| Van 2 | Van 3 | 9 min | 9 min |
| Van 3 | Van 2 | 6 min | 6 min |
| Van 3 | Van 3 | Infeasible | 0 min |

They agree three times out of four. Save the case where they don't.

## Check your own model

Studio has to know which variable means "C-101 rides on Van 3". That is written in a
mapping, a file named after the model: `load.lp.mapping.json` beside `load.lp`. Start from the
[sample's mapping](https://github.com/SolverForge/solverforge-studio/blob/master/samples/van-loading/load.lp.mapping.json).

- `source_sha256` ties it to one exact file. Change the model and the mapping stops working
  until you have looked at it again.
- `decisions` lists each choice, its possible values and the column for each value.
- `auxiliaries` names columns that aren't decisions, such as an arrival time.
- `capacity` gives the starting loads and limits, for the independent count.

If any column is missing, Studio names it and won't pretend the check is complete.

A mapping can also describe the size and position of boxes, or pairs that must stay apart.
See [Packing](https://github.com/SolverForge/solverforge-studio/blob/master/docs/studio/case/packing.md).

## Check a SolverForge run

Open the formulation, choose the **SolverForge** tab, then the dataset and its finished run.
Studio fixes the decisions from the run and lets HiGHS work out the auxiliary values.

If the two models disagree, press **Save discrepancy** before you touch anything. One of them is
missing a rule, and it may be your equations. You can then correct the decisions, press
**Check edits** and **Save checked edits as new dataset**.

To check a plan from another program, open **Check** and use **Import plan…**. The active plan stays
as it is.
