---
layout: studio_manual
title: "Read a score"
description: "Three numbers, read from left to right."
---

A score looks like this: `0 / 0 / -366345`. The parts are called hard, medium and
soft, and Studio marks them H, M and S. Costs are negative, so higher is better, and that
usually means closer to zero.

**Hard** counts broken rules that make a plan unusable, such as one person on two
shifts at once. Anything below zero means the plan is infeasible. Don't publish it.

**Medium** counts required work left undone, such as a mandatory shift nobody covers. An
optional shift left open costs soft points instead. That is why a roster can show open
shifts and still have a medium of zero.

**Soft** adds up everything you would rather avoid: overtime, long drives, a day
off somebody asked for and didn't get.

## Left beats right

Studio compares hard first. Only when two plans tie on hard does it look at
medium, and only then at soft. A plan at `0 / 0 / -900000` beats one at
`0 / -1 / -5`, because the second leaves something undone. No amount of comfort
makes up for a mandatory shift without a person.

The soft number has no unit of its own. It mixes minutes, kilometers and
preferences, each multiplied by its weight. Use it to compare plans for the same
dataset under the same profile. Across different datasets it tells you nothing.

## Where the number comes from

Open a run and look at **Plan costs**. Each line is a rule, its level and its total.
Click one to see the matches: the exact shifts, visits or tasks that caused it.
The box above the list works the other way round. Give it a name and it finds
every rule that name appears in.

If Studio says **Some rules saved only a sample. Other matches may exist.**, the rule
total is still right. Only the list of examples is shortened.

Every rule of the built-in models is explained with an example in the
[model reference](/docs/solverforge-studio/#find-a-constraint).

## Feasible, good and best

*Feasible* means no hard rule is broken. It doesn't mean all the work is covered,
so look at medium and at the open items too.

A better score means a better plan by the rules you gave. If the plan looks wrong
to you and the score looks fine, a rule is missing or weighs too little. Trust
your eye and fix the [profile](/use-cases/solverforge-studio/manual/profiles/).

*Best possible* is a claim a search can't make. If you need to know how far you are
from it, you need [a formulation and a bound](/use-cases/solverforge-studio/manual/formulations/).

## Did the search have enough time

Open a run and read the score history. If the line was still climbing when the
time ran out, give it longer. If it went flat early, more time will change little.

**Search** shows which kinds of move were tried and how many were accepted.
**Search phases** separates building the first plan from improving it. These are for
people who tune optimizers. **Not measured** means the run didn't record that figure.
