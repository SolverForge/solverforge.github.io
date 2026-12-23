---
layout: studio_manual
title: "Hand it over"
description: "Send the plan, or send the optimizer."
---

Most people need the plan. A few need the thing that makes plans.

## Send a plan

Open the run and press **Export plan…**. You get a JSON file.

## Send the optimizer

1. Open a completed run and press **Export optimizer…**.
2. For a model you registered, read the list of files, then tick **Include the listed project files**.
3. Leave the private data out unless the other person may see it.
4. Choose a new folder and press **Export source only**.

The folder holds the source, the locked versions of its dependencies, licenses, scripts and
instructions in `README.md` and `MODEL.md`. The other person needs Rust. They don't need
Studio, an agent or an account.

Read the source before you send it. A name or a price typed into the code goes with it.

Studio exports the four built-in models, and registered projects that stand on their own. It
refuses a project with symbolic links, build scripts or dependencies on local folders. If you
have changed the code since the run, register it again and make a new run first.

## Prove it works there

Tick **Include private dataset, saved plan and effective settings** and the folder can repeat your
result. On Linux:

```sh
sh replay.sh
sh check-plan.sh evaluate.json
```

The first builds the optimizer and reproduces the saved score. The second says whether the
plan is feasible: exit code 0 is yes, 2 is no, and anything else means it couldn't tell. Run
both. A score that matches can still belong to an infeasible plan.

To solve a new case, copy `solve.json`, change the input and run:

```sh
sh solve.sh new.json
```

## Practice with the sample

In **Check**, **Export sample optimizer…** writes the van loading example as a small project. Follow its
`MODEL.md` to build it outside Studio, get the six-minute plan and watch the checker refuse
101 crates. Then bring the result back with **Import plan…**.

Exporting doesn't deploy anything. Putting the optimizer into your own system is your next step,
and the [SolverForge docs](/docs/solverforge/) take over from here.
