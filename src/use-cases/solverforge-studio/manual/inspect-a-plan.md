---
layout: studio_manual
title: "Inspect and compare plans"
description: "Replay a search, see what changed, put two runs side by side."
---

Press **Inspect plan** on a run, or on a dataset to see the plan it already holds.
Schedules open as a timeline and routes open on a map. A model that says nothing
about time or place opens as a list of assignments.

## Move around a schedule

Choose a **Day**. Type in the filter to keep only the rows you want. Above the roster,
each three-hour block counts the open shifts and the people whose shifts overlap.
Click a block to zoom into those hours and press Escape to return.

The keyboard works too. Press Tab until the schedule has focus. Up and Down change
rows, Left and Right step through the tasks. Enter on an open shift ranks the
people who could take it.

## Replay the search

The curve above the plan is its history. Click a saved point to see the plan as it
was at that moment. **Follow latest** returns to the end.

A run saves its score more often than its plan. Where only the score was saved,
Studio shows the last plan before it. **Reached by** tells you when the search first got
that score or better, which can be earlier than the plan on screen.

## Compare two moments of one run

1. Click a point on the curve and press **Pin snapshot**.
2. Click another point.
3. Press **Compare snapshots**.

You get the list of assignments that moved, were added or were left open. Filter it
by name or type of change, and click a line to find it on the schedule.

**Changes**, at the top of the plan, compares a finished run with the one before it:
the run it replans, or else the previous solve of the same dataset.

## Compare whole runs

On a dataset, tick two or more runs and press the compare button. The first run you
tick is the **Baseline**. Values that differ from it are marked.

All of them are scored with the baseline's weights, so a run can't win just because
its profile was more forgiving.

## Score a plan somebody made by hand

**Evaluate** scores a dataset exactly as it stands and moves nothing. Import last
month's real roster, press **Evaluate**, then press **Solve**. Comparing the two is the
most honest test of whether the optimizer helps you.

## Keep things findable

**Runs**, in the sidebar, lists every run of every model, including those an agent started. Give a run a name you will recognize and press **Rename**. **Export plan…** writes the
solved plan to a JSON file. **Trace** lists what the run was made from: its Problem,
dataset, model build and profile. Press T to jump there and Enter to open one.
