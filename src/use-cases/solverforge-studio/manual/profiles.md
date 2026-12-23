---
layout: studio_manual
title: "Say what matters"
description: "Weights, parameters and time limits, saved under a name."
---

The model decides which rules exist. A profile decides how much each one counts.

Every model has a *Standard* profile that you can't edit. Change a value and save it
as a new profile.

## Change a weight

1. Open **Profiles** and choose a profile of your model.
2. Find the rule under **Weights** and type a whole number.
3. Type a name and press **Save as new**.
4. On the dataset, choose your profile and press **Solve**.

An empty box means the weight the model was designed with. `0` switches the rule off,
and `10` makes it ten times as expensive. The largest weight is 1,000,000.

Hold the pointer over a rule to read what it does. A few rules are off until you weigh
them. The [model reference](/docs/solverforge-studio/#the-four-stock-models) marks them.

## Change one thing at a time

If you change five weights and the roster improves, you won't know why. Change one,
solve, and compare with the run before.

Weights work inside a level. A soft rule at a million still loses to one uncovered
mandatory shift. If people get more overtime than you like, raise overtime. Don't lower the
things it competes with.

Switching off a hard rule makes Studio call a plan feasible when it isn't. Do it to
learn which rule blocks you, then switch it back on.

## Parameters and limits

**Parameters** are settings of the model itself, such as the default priority of a visit.
Not every model has them.

Under **Solve**, **Stop after (seconds)** is the most time a run may take. **Stop when not improving for (seconds)**
ends it sooner when the search has gone quiet.

## Which setting wins

You can also set limits beside **Solve**, for the next solve only. When the same setting
appears in several places, the later one in this list wins:

1. the model's defaults;
2. the parent dataset;
3. the profile;
4. what you typed beside **Solve**;
5. the dataset's own settings.

If a run ignores a limit you set, look at the last one. **Run settings**, in the plan
inspector, shows what a run really used, even if the profile has changed since.

## Share a profile

**Make default** uses the profile for every new solve of that model. **Export…** and **Import…**
move a profile between computers as a JSON file.
