---
title: "Build a picking route"
description: "Build the orders application from source and test a change to the plan."
---

Split a 48,000 cm³ order across two trolleys. Each trolley now needs a bucket for that order. Compare that with carrying the entire order in one bucket. Check the incidence penalty before comparing walking distance.

## Build and launch

Use the [application source](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-orders) at this revision. Start in an empty directory with Git, Make and Rust 1.95 or newer. For the browser checks, install Node.js and npm. `make install-e2e` installs Playwright in the app directory and downloads Chromium if it cannot find a system copy.

```bash
git clone https://github.com/SolverForge/solverforge-usecases.git
cd solverforge-usecases
git switch --detach c14691b0786640247c8a4906de0559193503db3e
cd uc-orders
make run-release
```

Open `http://localhost:7860`. Wait for **8 orders** and **145 items** to appear. Keep STANDARD selected. Choose **Solve**. When the job finishes, [save the plan and score breakdown](/docs/jobs-over-http/#save-a-result) before stopping the server with Ctrl+C.

## Identify the decisions

- Fact: `PickStep`, one immutable flattened order item with globally stable step
  and order-item IDs, product ID/name/volume, order ID, and warehouse location.
- Entity: `Trolley`, with four buckets, 48,000 cm³ per bucket, depot `(A,1)`
  `LEFT` row 0, and one ordered `step_order` list variable.
- Assignment invariant: SolverForge list-variable semantics place every
  `pick_steps` index in exactly one trolley list. No duplicate scalar assignment
  model or post-solve repair exists.
- Score: integral `HardSoftScore`.

The authoritative Python source uses `HardSoftDecimalScore`, but every weight
and match value in this model is integral. `HardSoftScore` is therefore exactly
equivalent for these constraints and data, without decimal rounding behavior.

`STANDARD` reproduces source seed 37: 5 trolleys, 8 orders, 37 catalog products,
and the exact 145-product order sequences and product locations. The source
starts with round-robin routes only for visualization. This app starts lists
empty so SolverForge's construction phase owns the initial exact assignment;
all facts and optimization semantics remain unchanged.

`POST /demo-data/generate` backs the source's Generate New control. It draws
1..=36 products per order with replacement and keeps at most one item per
product, matching the source generator's shape. It uses a small deterministic
sequence rather than the source's Python Mersenne Twister, so only `STANDARD`
reproduces the source dataset exactly; other sizes match its semantics, not its
bytes.

## Check the score

- Hard `required_buckets`: for each trolley, sum
  `ceil(order volume on trolley / 48,000)` independently per order, then penalize
  one hard point per bucket beyond four.
- Soft `order_incidence`: penalize 1,000 per distinct trolley/order incidence.
  This intentionally preserves the source's unavoidable 8,000-point baseline
  when each order uses exactly one trolley.
- Soft `route_distance`: penalize one point per meter over depot-to-first,
  inter-step, and last-to-depot legs.

Warehouse distance reproduces every piecewise branch in `warehouse.py`: same
shelf/side, opposite shelf sides, contiguous aisle faces, other shelves on one
warehouse row, and shelves on different rows. Distances are displayed as meters;
the source UI's historical 100x display error is not reproduced.

## Read the search policy

`solver.toml` runs deterministic cheapest-insertion list construction followed by a
late-acceptance union of list change, swap, sublist, and reversal moves. Search
terminates after 30 seconds or 10 unimproved seconds. Route shadows recompute
bucket demand, incidences, and closed distance after each list-owner update.

## Verify the change

Each number in a trolley’s `stepOrder` is a zero-based index into `solution.pickSteps`. Read the `orderId` at each index to see which trolleys carry the order. Splitting one order between two trolleys adds one incidence, costing 1,000 soft points before distance changes. Check `required_buckets` separately.

Use a copy of the plan for the opening exercise. Keep the original as a baseline. To check the application itself, run these commands from `uc-orders`:

```bash
make install-e2e
make test
```

[Other checks and prerequisites](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-orders#validation) · [Inspect the finished plan](/use-cases/orders/#guide) · [Follow the job](/docs/jobs-over-http/).
