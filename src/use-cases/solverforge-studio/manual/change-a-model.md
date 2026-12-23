---
layout: studio_manual
title: "Change a model safely"
description: "Edit a copy, check it against the original, then compare."
---

Don't edit a model that works. Make a variant, so the original is still there to compare with.

## Make a variant

1. Open your model and choose **Edit variant…**. This works for models you registered, because
   Studio needs their source.
2. Pick a Rust file or `solver.toml` and make the change. Studio saves it as a draft.
3. Press **Review** to see what was added and removed. **Revise** takes you back to editing.
4. Choose a new folder and an id, then press **Accept**.

Studio copies the project, builds the copy and lists it as a new model. The original folder isn't
touched. If your agent proposes a change, it appears in the same **Draft** menu for you to review.

## Check it before you time it

A faster optimizer with a broken rule is just wrong sooner. Open the variant in **Edit variant…**,
choose a dataset and use the button that checks it against its parent.

- **Fixed plan** gives both models the same plan and compares every rule.
- **Search** runs the variant for up to 2,000 steps and recalculates the whole score after each one,
  to catch a score that drifts.

**Pass** means they agreed on this dataset. **Mismatch** means they didn't, and Studio saves the case.
**Unknown** means the check couldn't finish.

A mismatch isn't always a mistake. If you changed a rule on purpose, the scores should differ.
Make sure they differ only there.

## Know which build you are looking at

Two runs with the same model name can come from different code. **Trace** on a run shows the build it
used. If you edited the project on disk, the model page says **The project changed since its engine was built.**
Press **Build again**. Runs already in the queue finish with the build they started with.

**Remove…** takes a model out of Studio with its datasets, runs and profiles. Your project folder stays.
