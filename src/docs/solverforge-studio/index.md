---
title: "SolverForge Studio"
linkTitle: "SolverForge Studio"
icon: fa-solid fa-desktop
weight: 25
description: >
  Build a local optimizer for Linux or Windows. Check a proposed plan against
  your equations, compare search strategies and export a solver your team can run.
---

If you have a model you trust but need an answer sooner, keep the model.
Use SolverForge to search for a plan and the bundled HiGHS worker to check
its decisions against your formulation. If you have a roster or a set of stops instead, start with
[one of the four built-in models](#the-four-stock-models).

[Read the manual](/use-cases/solverforge-studio/manual/) ·
[Watch the Studio film](/use-cases/solverforge-studio/) ·
[Why we’re building Studio](/blog/technical/2026/12/17/the-101st-crate/) ·
[Install Studio](#install)

## Check a plan against a formulation

A dispatcher has two crates left to load. Van 3 has one space. The proposed
plan sends both crates on Van 3 and reports zero delay.

The controls below replay the [four checked assignments](https://github.com/SolverForge/solverforge-studio/blob/8aadc0ca05795985fc59236aa2dcc860194fedfc/samples/van-loading/observed.txt).
A costs nine minutes on Van 2, B costs six. The faulty model allows one extra crate.
Try sending B to Van 2 while A stays on Van 3.

<div class="crate-case" data-crate-case hidden>
  <fieldset><legend>Which van takes each crate?</legend>
    <label>A · C-100 <select aria-label="Van for C-100"><option value="2">Van 2</option><option value="3" selected>Van 3</option></select></label>
    <label>B · C-101 <select aria-label="Van for C-101"><option value="2">Van 2</option><option value="3" selected>Van 3</option></select></label>
  </fieldset>
  <output aria-live="polite"></output>
</div>

| A | B | Van 2 | Van 3 | Original | Faulty |
|:--|:--|--:|--:|:--|:--|
| 2 | 2 | 100 | 99 | 15 min | 15 min |
| 2 | 3 | 99 | 100 | 9 min | 9 min |
| 3 | 2 | 99 | 100 | 6 min | 6 min |
| 3 | 3 | 98 | 101 | Infeasible | 0 min |

![Van 3’s extra crate and the capacity check in Studio](/images/use-cases/studio-manual/check.webp)

1. Open the [example LP](https://github.com/SolverForge/solverforge-studio/blob/8aadc0ca05795985fc59236aa2dcc860194fedfc/samples/van-loading/load.lp)
   and its [decision mapping](https://github.com/SolverForge/solverforge-studio/blob/8aadc0ca05795985fc59236aa2dcc860194fedfc/samples/van-loading/load.lp.mapping.json).
   The mapping tells Studio which columns represent the two assignments.
2. Check those assignments. Studio fixes the mapped decisions and leaves auxiliary
   variables free. Here `a3 + b3` is 2 and the row allows 1. The independent
   manifest check counts 101 crates. If the mapping is incomplete, finish it
   before drawing a conclusion about the plan.
3. Keep C-100 on Van 3. Preview moving C-101 to Van 2. The delay rises to
   six minutes. **Apply as child** keeps the original plan for comparison.
   Save the failing case as a regression before changing the search model.

[Bring an LP, MPS or an external solver](/use-cases/solverforge-studio/manual/formulations/)

## Install

Download the installer or archive from
[GitHub Releases](https://github.com/SolverForge/solverforge-studio/releases). Windows gets an
MSI and a portable ZIP. On Linux, unpack the archive and run `./install.sh`, or launch
`bin/studio` directly. Linux uses your system’s Qt 6.9 or newer.

[Install, step by step](/use-cases/solverforge-studio/manual/install/) ·
[Update and back up](/use-cases/solverforge-studio/manual/settings-and-backups/)

## The four stock models

Open **Models**, choose a model and load its demo dataset. Run it once before
changing the weights. That gives you a baseline for the next run.

<%= render Studio::Models.new(site: site) %>

Each model has a guide, a constraint reference with worked examples and a data dictionary.

## Find a constraint

Try `rst btwn` to find *Rest between shifts*. Select a result to see the fields
it reads and how a violation contributes to the score.

<%= render Studio::Search.new(site: site) %>

## How a plan is scored

A score has three levels, written `hard/medium/soft`; closer to zero is better.

- **Hard** rules must hold. A plan that breaks any is infeasible.
- **Medium** counts work left undone, such as a mandatory visit nobody serves.
  It decides between plans only after every hard rule holds.
- **Soft** rules weigh preferences and costs: travel, overtime, preferred
  employees, fairness.

Each constraint states its level and what one violation costs, in the unit
the description names (seconds, minutes, one hour per unit, the task's
priority). A **weight** multiplies that cost: 1 is as designed, 0 switches the
constraint off, 10 makes it ten times as important. A few constraints are off
unless a profile or dataset weighs them; the constraints pages mark them.

## The workflow

- **Datasets.** A dataset is one JSON document in the model's format. Every
  model's demo is ready as a dataset; add yours from a file or paste JSON. A change makes a new dataset that remembers its parent. Studio opens each table in a grid with a typed editor for every field the model
  reads.
- **Profiles.** Constraint weights, model parameters and solve settings (time
  limit, stop after no improvement, step limits, target score) saved under a
  name. Every model has a read-only Standard profile. Settings apply in a fixed
  order, later winning: model defaults, parent dataset, profile, one-off
  overrides, the dataset's own settings.
- **Solving.** Solves run in a background worker and queue by priority. Stopping a solve keeps the best plan found.
  A dataset with errors is refused with each error named.
- **Explaining.** Per constraint, its score and the matches that caused it;
  per record, every match involving an employee, a shift, a task or a visit.
- **Filling.** For an item left unplanned, the best places it could still go,
  each with what it changes per level, applied as a new dataset.
- **Replanning.** Start from a solved plan, apply a change (an employee off,
  a new visit, a moved window), pin what must stay and keep everything that has
  already started.
- **Comparing.** Runs side by side: score, every constraint, the measures,
  profile and solve time. Experiments solve every dataset under every profile
  and rank the profiles; trends chart a model's solves over time.

## Routing on real roads

Pick-up and delivery routing and field service routing measure travel along
the OpenStreetMap road network with
[solverforge-maps](/docs/solverforge-maps/), at each road's own speed. Studio
downloads prepared roads for the demos and reuses local networks across datasets.
A dataset may bring its own travel matrix instead.

Open a finished run with **Inspect plan**. Each stop matches its vehicle’s color.
Before disconnecting, open **Maps** and choose **Check offline**. A saved plan can
have travel times without the roads needed to draw it.
[Keep an area offline or free space](/use-cases/solverforge-studio/manual/routes-and-maps/#working-offline).

- **Busy periods** make travel depend on the hour: a period names its hours,
  its days and the roads it slows by a factor (chosen road classes, anywhere or
  inside an area). A leg that runs into a busy period slows from that moment,
  so leaving later never arrives earlier.
- **Travel modes**: a technician or driver can go by bicycle or on foot, on
  that mode's own paths and speed.
- **Driving rests**: after so long at the wheel, a driver rests for a set time
  before going on; a break or a wait at least as long counts as the rest.

## Your own models

Register a [SolverForge CLI](/docs/solverforge-cli/) project from **Models**.
Keep the original version as your baseline. If the new version changes the
score weights, compare both plans under the same rules before calling one better.

For a dispatch project, **Export optimizer** gives the next engineer the source,
inputs and checker. Have them rebuild it, check the saved plan and solve a fresh
instance outside Studio.

[Build a model](/use-cases/solverforge-studio/manual/build-a-model/) ·
[Inspect and compare plans](/use-cases/solverforge-studio/manual/inspect-a-plan/) ·
[Standalone optimizer walkthrough](/use-cases/solverforge-studio/manual/export/)

## Technical guides

- [What a check proves](/docs/solverforge-studio/what-a-check-proves/) explains why an optimum can still hide a broken rule.
- [Map fixed placements](/docs/solverforge-studio/mapping-format/) before [checking an external solver](/docs/solverforge-studio/external-solvers/).
- [Inspect an optimizer export](/docs/solverforge-studio/export-format/) before handing it to a colleague.
- [Build Studio and trace a check](/docs/solverforge-studio/architecture/) through the service, worker and judge.
