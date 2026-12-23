---
layout: studio_manual
title: "Change a plan"
description: "Move one shift, fill a gap, or replan after bad news."
---

A solved plan is rarely the last word. Somebody calls in sick, or you know a thing
the model doesn't. Studio never edits the plan you started from. Every change makes
a new dataset that remembers its parent, so you can always go back.

## Move one shift

This works in employee scheduling.

1. Press **Inspect plan** and find the shift.
2. Drag it to another person.
3. Read the preview: the old score, the new score and whether the plan is still feasible.
4. Press **Apply as child** to keep it, or **Discard**.

From the keyboard, select the shift, press Tab to choose the **Destination employee** and
press **Preview move**.

## Fill a gap

Open **Fill** to see every item without a place. For each one Studio ranks the best
places it could go, with the score each would reach and the rules it would affect.
Press **Apply to copy** on the one you want.

The first suggestion has the best score. It may still break a rule, so read the
rules listed beside it. Fill places one item at a time and leaves everything else
where it is. If no place is good enough, solve again instead.

## Replan after a change

1. Open the solved run and choose **Replan**.
2. Pick what happened. The list depends on the model: an employee off for a day, a
   new visit, a machine down.
3. Fill in the details.
4. If Studio offers to freeze the assignments before that day, tick it. The past
   can't be replanned.
5. Press **Create replan**, then **Solve**.

The search starts from the plan you had, so people keep most of what they were told.
Afterwards, open **Changes** on the new run to see exactly who needs a phone call.

## Freeze part of the plan

Beside **Solve**, type a date and time in **Freeze before · YYYY-MM-DDTHH:MM**, for example
`2027-03-03T06:00`. Everything that starts before then stays put for the next solve.
The field appears for models that have a sense of time.

## If the plan has moved on

When something changed under you, Studio refuses to apply an old preview and offers
**Reload choices**. Look again, then apply.
