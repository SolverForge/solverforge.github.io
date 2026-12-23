---
title: "Assign a flight crew"
description: "Build the flightcrew application from source and test a change to the plan."
---

Replace a pilot with someone qualified but arriving at another airport. Check connection continuity even when the duties do not overlap. Then try a connected duty and inspect rest.

## Build and launch

Use the [application source](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-flightcrew) at this revision. Start in an empty directory with Git, Make and Rust 1.95 or newer. For the browser checks, install Node.js and npm. `make install-e2e` installs Playwright in the app directory and downloads Chromium if it cannot find a system copy.

```bash
git clone https://github.com/SolverForge/solverforge-usecases.git
cd solverforge-usecases
git switch --detach c14691b0786640247c8a4906de0559193503db3e
cd uc-flightcrew
make run-release
```

Open `http://localhost:7860`. Wait for the flight and crew totals to appear. Use the same flights in both runs. Choose **Solve**. When the job finishes, [save the plan and score breakdown](/docs/jobs-over-http/#save-a-result) before stopping the server with Ctrl+C.

## Identify the decisions

- Facts: airports, employees, and flight legs.
- Entity: one `CrewAssignment` for every required seat on every flight.
- Variable: `employee_idx`, an optional index into `Plan.employees` while the
  solver constructs the schedule.
- Score: `HardSoftScore`; hard feasibility dominates home-base quality.
- Candidate range: pilot seats consider qualified pilots and cabin seats
  consider qualified flight attendants. Constraints still state and analyze
  the qualification rule independently.

The deterministic `STANDARD` demo contains 6 airports, 24 employees, 10 flight
legs, and 42 required crew seats. Airport and flight times are synthetic and
must not be used for operational dispatch or regulatory compliance.

## Check the score

Hard rules require every seat to be assigned, exact skill qualification, no
overlapping duties, connected consecutive flights, employee availability,
home-base and away-base minimum rest, 36-hour extended recovery, and 48-hour
recovery after standalone or connected long-haul operations.

Soft rules prefer each employee's first flight to depart from their home base
and their last flight to return there. The long-haul threshold follows the
source application's executable rule: at least 10 hours.

## Read the search policy

`solver.toml` runs first-fit construction, then late-acceptance local search
with an accepted-count forager. Search terminates after 30 seconds. Qualified
candidate hooks reduce impossible skill choices without encoding score values
or repairing the returned solution.

## Verify the change

Group `solution.crew_assignments` by `employee_idx`, then sort by `departure_minute`. Compare one arrival airport with the next departure airport. Read `transfer_continuity` separately from `minimum_rest_home` and `minimum_rest_away`.

Use a copy of the plan for the opening exercise. Keep the original as a baseline. To check the application itself, run these commands from `uc-flightcrew`:

```bash
make install-e2e
make test
```

[Other checks and prerequisites](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-flightcrew#validation) · [Inspect the finished plan](/use-cases/flightcrew/#guide) · [Follow the job](/docs/jobs-over-http/).
