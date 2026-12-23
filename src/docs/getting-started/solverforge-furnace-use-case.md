---
title: "Schedule a furnace batch"
description: "Build the furnace application from source and test a change to the plan."
---

Move one order to an otherwise idle furnace. Check process, temperature and load first. Then inspect setup time, shift coverage and the end of the seven-day horizon.

## Build and launch

Use the [application source](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-furnace) at this revision. Start in an empty directory with Git, Make and Rust 1.95 or newer. For the browser checks, install Node.js and npm. `make install-e2e` installs Playwright in the app directory and downloads Chromium if it cannot find a system copy.

```bash
git clone https://github.com/SolverForge/solverforge-usecases.git
cd solverforge-usecases
git switch --detach c14691b0786640247c8a4906de0559193503db3e
cd uc-furnace
make run-release
```

Open `http://localhost:7860`. Wait for **11 furnace lanes** and **155 unassigned orders** before pressing Solve. Starting before the plan loads can send a null input. Choose **Solve**. When the job finishes, [save the plan and score breakdown](/docs/jobs-over-http/#save-a-result) before stopping the server with Ctrl+C.

## Identify the decisions

- `Furnace`, `WorkOrder`, `Operator`, `Shift`, and `ShiftCoverageDemand` are
  problem facts: input data the solver reads but does not move.
- `FurnaceAssignment` is a planning entity: one batch decision per work order.
  Its `assignment` variable combines the target furnace and 15-minute start slot
  into a single scalar value, and its four task variables pick the operator for
  load/build, program, quench, and unload.
- `OperatorShiftAssignment` is a planning entity: one row per operator and
  roster day. Its `shift_type` variable chooses Morning, Afternoon, Night, or
  Off.
- `Plan` is the planning solution with the current `HardSoftScore`.

Time is measured in minutes since Monday 00:00 over a seven-day horizon with a
15-minute time step. A batch always moves through a heating ramp followed by a
soak. Around each batch the app books four manual tasks relative to the batch
start and end: load/build, program, quench when the process requires it, and
unload.

The app ships one deterministic `STANDARD` dataset with 11 furnaces, 155 work
orders, 39 operators, 22 shifts, and 44 coverage demands. It starts with every
order and operator unassigned, so the timeline is empty until the solver runs.

## Check the score

Hard constraints:

- Every work order must be scheduled.
- A furnace must support the order process, temperature, and load.
- A batch must finish inside the seven-day horizon.
- Batches on the same furnace cannot overlap and must respect the thermal
  changeover gap.
- Each manual task window must be owned by a single shift.
- Assigned tasks require a scheduled batch.
- Every required manual task must receive an operator.
- The operator must have the task's skill and be rostered on the owning shift.
- An operator cannot be double-booked across overlapping task windows.
- Each `(shift, role)` coverage demand must be staffed.
- Monitoring capacity must cover ramp, soak, and task load in every 15-minute
  bucket.
- Day-only operators cannot work nights.
- Consecutive days must respect minimum rest.
- Operators cannot exceed the weekly visible-shift and consecutive-night limits.

Soft constraints:

- Express, Urgent, and Standard orders are penalized by lateness with
  priority-weighted cost.
- Thermal changeover cost is minimized.
- Early finishing above the due time is mildly penalized.
- Night starts for non-carburizing/non-nitriding work are discouraged.
- Overtime above the target weekly shift count is penalized.
- Working shifts are balanced across operators.

## Read the search policy

`solver.toml` is embedded by `Plan` and is the runtime source of truth.

- `random_seed = 42` fixes the starting seed. The time limit can still cut off search at different steps, so check the hard score on every run.
- Three grouped construction phases assign furnace slots
  (`weakest_fit_decreasing`), the operator roster (`cheapest_insertion`), and
  task operators (`weakest_fit`), each with
  `construction_obligation = "assign_when_candidate_exists"`.
- A variable-neighborhood-descent local search performs hard repair with
  compound conflict-repair and grouped-scalar selectors.
- A simulated-annealing polish phase uses `decay_rate = 0.999985`,
  `hard_regression_policy = "never_accept_hard_regression"`, and an
  `accepted_count` forager with `limit = 256`.
- Solving stops after 45 seconds, or after 12 seconds without improvement.

The slow acceptance test expects solving to reach hard feasibility from the
fully unassigned public instance while soft penalties continue to represent
schedule quality.

## Verify the change

Read `solution.furnaceAssignments` alongside `solution.operatorShiftAssignments`. A scheduled batch can still lack a qualified operator on the owning shift. Check `task_operator_on_owning_shift`, `shift_role_coverage` and `monitoring_capacity` before comparing lateness. A negative hard score means the schedule still breaks a rule, even if every order has a start time.

Use a copy of the plan for the opening exercise. Keep the original as a baseline. To check the application itself, run these commands from `uc-furnace`:

```bash
make install-e2e
make test
```

[Other checks and prerequisites](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-furnace#validation) · [Inspect the finished plan](/use-cases/furnace/#guide) · [Follow the job](/docs/jobs-over-http/).
