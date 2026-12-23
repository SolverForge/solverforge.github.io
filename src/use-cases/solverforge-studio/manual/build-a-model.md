---
layout: studio_manual
title: "Build a model"
description: "Describe the problem, read the draft, see the first plan."
---

When none of the built-in models fits, make one. You describe the decisions and the rules, an
agent writes the SolverForge code, and Studio builds it and puts it beside the others.

You need a connected [agent](/use-cases/solverforge-studio/manual/agents/), and Rust 1.95 or newer
with Cargo. The first build downloads its dependencies. Studio brings the SolverForge tools itself.

## Describe it

Choose **Models**, then **New model…**. Give it a name and write the **Planning problem**. Say:

- what has to be decided;
- what must never happen;
- what you would like, and what matters more;
- how big a real case is.

> I have twelve stewards and ten gates. Give each gate one steward and keep two people free.
> Anna and Marco must not work next to each other. Prefer people who worked fewer gates last week.

Press **Create and review**. Studio checks your tools and opens the request as a draft in a new
chat. Read it, change it and send it when it says what you mean.

If Rust is missing, **Install Rust and Cargo…** takes you to the installer. Restart Studio afterwards.

## Test what you got

The agent registers the model and it appears under **Models**. Before you use it, open the list of
constraints and look for every rule you wrote. A forgotten rule gives no error.

Then make a small dataset with an answer you know. Break each rule on purpose and press **Evaluate**.
The rule should show up in the costs. If it doesn't, tell the agent which one failed and how.

If you have equations for the same problem, [check the plans against them](/use-cases/solverforge-studio/manual/check-and-repair/).

## Register a project you already have

If you or a colleague wrote a [solverforge-cli](/docs/solverforge-cli/) project, no agent is needed.

1. Choose **Models**, then **Register model from folder…**.
2. Pick the folder with `solverforge.app.toml` and `Cargo.toml`.
3. Press **Review project** and read the warnings.
4. Press **Build and register**.

Building runs the project's code on your computer. Only register projects you trust.

Studio runs SolverForge 0.32.2. If the project asks for another version, Studio tells you
before it builds.

## Draw it on a map or a timeline

A new model is shown as a list of assignments until it says where and when things happen.
Ask the agent to "show my deliveries on a map and mark the late stops", or run this in the
project yourself:

```sh
solverforge generate semantics visits --place lat,lon --late late_visit
solverforge generate semantics shifts --start start --end end --time-unit datetime
```

Coordinates are whole microdegrees: 45.4642 becomes `45464200`. Register the folder again and
runs you already have are redrawn too, with the same plan and score.
