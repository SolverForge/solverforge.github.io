---
layout: studio_manual
title: "Make your first plan"
description: "Fifty people, a month of shifts, one button."
---

Studio comes with a month of shifts for fifty people. You will solve it, look at
the roster and find out what one person's month costs.

## Solve the roster

1. Choose **Datasets** in the sidebar.
2. Open *A month of shifts*.
3. Press **Solve**.

![The dataset page for A month of shifts, with the profile, limits and Solve button](/images/use-cases/studio-manual/dataset.webp)

You didn't have to set anything. The *Standard* profile searches for up to sixty
seconds and stops sooner if nothing has improved for twenty.

The run opens while it works. The line at the top is its score, and it climbs as
the search finds better rosters. **Cancel** stops the search and keeps the best
roster so far.

## Look at the roster

Press **Inspect plan**. Each row is a person and each block is a shift. Pick a day
from the menu, or click a block to see its details on the right.

![The roster for one day, one row per person](/images/use-cases/studio-manual/roster.webp)

Shifts nobody covers sit in the top row, *Open shifts*. If a shift breaks a
rule, **Find a flagged shift** lists it and takes you there.

You can do this before the search ends. The roster keeps changing as better ones
arrive. **Hold view** freezes it so you can read, and **Follow latest** catches up.

## Ask why

Go back to the run. Next to **Feasible** it says yes if the roster breaks no hard
rule. Under **Plan costs** is every rule that costs this plan something.

Type `Ada North` in the box marked **Explain a shift, person, visit…**. Studio
shows the rules that touch her month and what each one adds. Click any rule to
see the shifts behind it.

![A finished run, with its score and the cost of each rule](/images/use-cases/studio-manual/run.webp)

## Try again

Click **Datasets** again. The first click on a sidebar item takes you back to where you were,
and a second one opens the list. Open the month, type `120` in **Time limit (s)** and press **Solve**. You
now have two runs of the same month. Tick both and press **Compare 2** to see where
the longer search did better. It may not have. Some rosters are found early, and
more time can't improve them much.

You have now used most of what Studio does every day. Next, learn to
[read the score](/use-cases/solverforge-studio/manual/read-a-score/).
