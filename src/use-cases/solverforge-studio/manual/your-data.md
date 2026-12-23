---
layout: studio_manual
title: "Use your own data"
description: "From a spreadsheet in your head to a dataset Studio accepts."
---

A dataset is one JSON file in the shape its model expects. The easiest way to learn
that shape is to change a dataset that already works.

## Start from the demo

1. Open the demo dataset of the model you need.
2. Under **Data**, open a table and change a few rows.
3. Give it a name and press **Save as a new dataset**.
4. Press **Solve**.

Once a run has used a dataset, Studio won't let you change it in place. That way the
run always matches its input.

To see the whole file, choose **Export…**. Each model has a data dictionary with every
table and field:
[employees and shifts](/docs/solverforge-studio/employee-scheduling/data/),
[tasks and machines](/docs/solverforge-studio/task-scheduling/data/),
[pick-ups and deliveries](/docs/solverforge-studio/pickup-delivery-routing/data/),
[technicians and visits](/docs/solverforge-studio/field-service-routing/data/).

## Import a file

1. Open the model and choose **New dataset…**.
2. Under **Source**, choose **JSON file**, or **Paste JSON**.
3. Press **Check file** or **Check JSON**. Nothing is saved yet.
4. Fix what Studio names and check again.
5. Press **Save dataset**.

The check tells you how many records Studio read. Compare that with what you expected.
Ten shifts missing from a file produce a lovely roster for the wrong month.

An error stops the import. A warning lets it through, so read the warnings. A new
dataset can also be marked infeasible. That is normal when nothing has been assigned.

Studio reads JSON, so a spreadsheet has to be converted first. An
[agent](/use-cases/solverforge-studio/manual/agents/) can do that from your file and the
exported demo.

## Start small

Import one week or one depot before the whole company. Solve it and look at the plan
with somebody who knows the work. They will find the missing rule in a minute.

## Keep datasets in order

Use **Rename** to change the name and add tags, then filter the list by tag. **Duplicate**
makes a copy. **Lineage** shows which dataset each one came from.

**Hold out for final runs** marks a dataset you want to save for the last test of an
[experiment](/use-cases/solverforge-studio/manual/experiments/). You can still open it.
The mark is a reminder and hides nothing.

**Delete…** removes the dataset and all its runs. Datasets made from it survive, but lose
the link to their parent.
