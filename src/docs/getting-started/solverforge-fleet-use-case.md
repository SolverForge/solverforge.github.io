---
title: "Reschedule dock work"
description: "Build the fleet application from source and test a change to the plan."
---

Put an outage on the planned day. Compare delaying the work with changing docks. Check the dock class, parts delivery date and available technicians on the new day.

## Build and launch

Use the [application source](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-fleet) at this revision. Start in an empty directory with Git, Make and Rust 1.95 or newer. For the browser checks, install Node.js and npm. `make install-e2e` installs Playwright in the app directory and downloads Chromium if it cannot find a system copy.

```bash
git clone https://github.com/SolverForge/solverforge-usecases.git
cd solverforge-usecases
git switch --detach c14691b0786640247c8a4906de0559193503db3e
cd uc-fleet
make run-release
```

Open `http://localhost:7860`. Wait for the scenario and work packages to load. Keep the same scenario for both runs. Choose **Solve**. When the job finishes, [save the plan and score breakdown](/docs/jobs-over-http/#save-a-result) before stopping the server with Ctrl+C.

## Identify the decisions

Problem facts include vessels, docks, 56 days, technician pools and dated
capacity overrides, parts and deliveries, dock outages, readiness policy, and
inspection/training requirements.

Planning entities and scalar variables:

- Each `WorkPackage` chooses `dock_idx` and `start_day_idx`.
- Each `InspectionAssignment` chooses `day_idx`.
- Each `TrainingAssignment` chooses `day_idx`.
- `Plan` holds all facts and entities plus the current `HardSoftScore`.

All variables allow unassigned values. Candidate lists limit each decision to
domain-valid docks and days, while nearby-value distance meters keep local
search centered around the current or baseline assignment. There are no list
planning variables or route-sequencing decisions.

The deterministic public dataset has 24 synthetic vessels in three classes,
24 work packages, 5 docks, 5 technician pools, 12 parts, 8 deliveries, and 56
days grouped into eight display weeks. The default `BASELINE_FULL` demo starts
all planning variables unassigned. `BASELINE` is an alias of the same baseline
problem, while `TECHNICIAN_SHORTAGE` applies an electrical-capacity reduction.

## Check the score

Hard constraints:

- All non-deferrable work and all inspection/training decisions are assigned.
- Work, inspection, and training stay inside their allowed windows.
- Dock class compatibility and per-dock capacity are respected.
- Persisted dock outages cannot overlap scheduled maintenance.
- Inspections follow maintenance and training follows inspections.
- Daily technician demand stays within regular plus overtime capacity and any
  dated capacity override.
- Parts consumption cannot exceed opening stock plus arrived deliveries.
- Overall, patrol-cutter, and frigate-like readiness floors hold every day.

Soft constraints:

- Maximize ready vessel-days.
- Minimize readiness shortfall, inspection lateness, overtime, changes from
  baseline assignments, and allowed low-priority deferrals.

The identifier `weekly_readiness_floor` is historical. Its hard score does not
sample once per week: `count_weekly_readiness_floor` iterates every modeled day
and enforces all three readiness thresholds daily. The workspace renders all 56
days; the separate weekly result summary samples the first day of each display
week and does not weaken that enforcement.

## Read the search policy

`solver.toml` is embedded by `Plan` and is the runtime source of truth.

- `environment_mode = "reproducible"` and `random_seed = 23` fix the search mode and seed. The number of steps completed in 60 seconds can vary.
- Cheapest-insertion construction assigns scalar decisions when candidates exist.
- Late-acceptance local search uses a 400-step history.
- The accepted-count forager considers up to four accepted moves per step.
- Solving stops after 60 seconds.

## Verify the change

Find the affected `solution.work_packages` row by `id`. Compare `dock_idx` and `start_day_idx` with the outage. Inspect `dock_outage`, `parts_availability` and `technician_capacity` before comparing `minimize_churn`.

Use a copy of the plan for the opening exercise. Keep the original as a baseline. To check the application itself, run these commands from `uc-fleet`:

```bash
make install-e2e
make test
```

[Other checks and prerequisites](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-fleet#validation) · [Inspect the finished plan](/use-cases/fleet/#guide) · [Follow the job](/docs/jobs-over-http/).
