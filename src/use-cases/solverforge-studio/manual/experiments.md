---
layout: studio_manual
title: "Run a fair comparison"
description: "Several versions, several datasets, one budget."
---

One run against one run proves little. The search involves chance, and a change that helps in
March can hurt in April. An experiment runs every version on every dataset, several times,
and gives each the same budget.

## Set one up

Before you begin, open one or two datasets and choose **Hold out for final runs**. You will use
them once, at the end.

1. Choose **Experiments**, then **New experiment**, and pick a model.
2. Under **Optimizer versions**, put what you use today first. Everything is compared with it.
   A version is a build with a profile. To test a code change, keep the profile the same. To test
   a profile, keep the build the same.
3. Choose the **Datasets**.
4. Choose the **Scoring profile**. All plans are judged with it.
5. Set **Repeats** and **Seconds per solve**. Use the time you will have in real life.
6. Read the **Cost** and press the queue button.

An experiment can hold 200 solves. The **Budget** also limits total time, processor time, memory and
disk. When it runs out, Studio stops and keeps what it has. If the system can't enforce a
limit, Studio refuses to start.

## Read the result

![An experiment with its budget, runs and score history](/images/use-cases/studio-manual/experiment.webp)

Each square is one run. Select a cell for the best, median and worst, then **Next repeat** to look at
runs one by one and **Open run** to see the plan.

Look at feasibility first and score second. A version that fails one run in five isn't better
because the other four look good. Failures count.

Compare within one dataset. Adding up scores from different datasets means nothing.

**Observed frontier only** keeps the runs that no other run beat on both time and score. That
describes what you tried, and says nothing about what is possible.

Your own computer also matters. If you were compiling something during half the runs, run it again.

## Finish it

When you have chosen, press the button that runs the held-out datasets. Do this once. If you go
back and adjust after seeing them, they are no longer a fair test.

Open **Report** to read what happened, including the failures. You can save a **Finding** with the
conditions it holds under, or use **Export Markdown** to send it to somebody.

**Trends**, on a model, shows its finished solves over time. Use it to notice that something got
worse.
