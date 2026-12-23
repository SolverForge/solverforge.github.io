---
title: "Add SolverForge to an existing app"
description: "Keep your storage and user interface. Start with one decision you can check."
---

For a roster, read one day of shifts and employees. Keep database IDs next to the model’s collection indexes. Give the optimizer the decision it may change, such as which employee covers a shift. Leave payroll, authentication and persistence in the existing application.

## Pick the boundary

| Existing code | Start with | What crosses the boundary |
|---|---|---|
| Rust process | [Minimal example](/docs/solverforge/#minimal-example) | A typed solution and its events |
| Python process | [Python model](/docs/solverforge-python/getting-started/) | Decorated objects and Python callbacks |
| Another service or browser | [CLI shell](/docs/solverforge-cli/scaffold-commands/) | [Job IDs, snapshots and status](/docs/jobs-over-http/) |

## Make the first write safe

Save the input revision and run on a copy. Check one known good assignment and one deliberately invalid assignment. Compare the output IDs with the input before showing a diff. Discard a response for an older revision. A cancelled job can still have a best plan; a failed job may retain a snapshot. Neither authorizes a database write. Require an explicit acceptance step and recheck the revision before saving.
