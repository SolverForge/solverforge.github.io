---
title: "Design a planning screen"
description: "Start with the choice the reader must make, then choose a view."
---

A dispatcher asking “who can take this visit?” needs the selected visit, the eligible routes and the cost of changing one. A map alone cannot explain a missing skill.

| Decision | Primary view | Evidence beside it |
|---|---|---|
| Move an appointment | Timeline by technician | Windows, skills and travel gaps |
| Swap a shift | Roster | Coverage, availability and changed workload |
| Reorder stops | Map linked to an ordered list | Arrival, load, waiting and lateness |
| Resolve a conflict | Rule matches | Affected IDs, penalty and source rows |

## Keep the selection stable

Key rows by identity, not display position. Retain the selected job across updates. Show the difference between the current candidate and the saved best. Disable edits against a superseded revision. Use labels as well as color for feasibility.

## Check the difficult states

Open an empty plan, a long label, an unassigned task and a failed job with an older snapshot. Navigate without a mouse. Resize to a phone, turn motion off, and confirm the same selected decision is still readable. Use [scheduling views](/docs/solverforge-ui/scheduling-views/) and the [UI skill](/docs/solverforge-ui/agent-skill/) for implementation.
