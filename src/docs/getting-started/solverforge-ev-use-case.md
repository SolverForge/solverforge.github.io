---
title: "Route an electric van"
description: "Build the ev application from source and test a change to the plan."
---

Swap two pharmacies. Compare reserve shortfall and the best charging stops for each visit order. Check that unloading finishes by the deadline, rather than checking arrival alone.

## Build and launch

Use the [application source](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-ev) at this revision. Start in an empty directory with Git, Make and Rust 1.95 or newer. For the browser checks, install Node.js and npm. `make install-e2e` installs Playwright in the app directory and downloads Chromium if it cannot find a system copy.

The first solve downloads the road network around Bergamo from OpenStreetMap via Overpass. Allow about a minute for the download. Keep `.osm_cache/` for subsequent runs. If Overpass returns 429, 502 or 503, retry later.

```bash
git clone https://github.com/SolverForge/solverforge-usecases.git
cd solverforge-usecases
git switch --detach c14691b0786640247c8a4906de0559193503db3e
cd uc-ev
make run-release
```

Open `http://localhost:7860`. Wait for **0/48 pharmacies routed** and the six vans to appear. Choose **Solve**. When the job finishes, [save the plan and score breakdown](/docs/jobs-over-http/#save-a-result) before stopping the server with Ctrl+C.

## Identify the decisions

- Fact `Customer`: a pharmacy with crates to deliver, a delivery window
  (latest *finish* time), and an unloading time.
- Fact `Charger`: a public charging station any van may use.
- Entity `Vehicle`: an electric van with capacity, depot, departure time,
  battery range, charge at departure, a safety reserve it never dips below,
  and the time one full recharge takes. Its single planning variable is the
  list `visit_order` of customer indexes.
- Score: `HardSoftScore`.

Charging is modelled the way vans actually charge on a delivery day:

- charge is measured in metres of range; one metre driven uses one metre;
- a charging stop is a detour `stop -> charger -> next stop` and always refills
  the battery completely in the van's fixed `rechargeSeconds`;
- only charge above the reserve is usable.

Charging stops are derived, not searched. After every change to a route, the
route walk (`src/domain/route_walk.rs`) runs a dynamic program over the route's
legs (`src/domain/charging.rs`) that finds the stops minimising first the range
shortfall, then the added time. Each leg offers three candidate chargers: the
quickest detour, the one nearest the leg start, and the one nearest the leg
end. Over those candidates the result is exact; a unit test checks it against
exhaustive search on 400 generated routes.

Road data is prepared once per solve. `prepare_plan` loads the OpenStreetMap
network with `solverforge-maps`, computes one travel-time and distance matrix
over every pharmacy, depot, and charger, and attaches it to the plan. Scoring
only ever reads that frozen matrix.

## Check the score

- Hard `battery_shortfall`: metres a route would run below the reserve, after
  the best charging plan for its visit order.
- Hard `vehicle_capacity`: crates loaded beyond the van's capacity.
- Hard `customer_time_windows`: seconds a delivery finishes after its window
  closes, including delays caused by charging.
- Hard `unreachable_legs`: route legs the road network cannot connect.
- Soft `total_travel_time`: driving seconds (charger detours included) plus
  charging seconds, so shorter routes and fewer charges score better.

## Read the search policy

`solver.toml` builds routes with SolverForge's Clarke-Wright construction and a
2-opt pass, then runs late acceptance over nearby list change and swap, reverse,
3-opt, ruin-and-recreate, and sublist moves. Construction uses this app's own
hooks: routes merge only when the battery-aware check passes, and vans sharing a
depot share one savings computation, so the first plan is already feasible.
Search stops after 30 seconds.

## Verify the change

Inspect `visitOrder` and `schedule` on each row of `solution.vehicles`. Count all 48 pharmacy visits across the six routes. Check `routeShortfallM` and `routeLateSeconds` before comparing driving and charging time.

Use a copy of the plan for the opening exercise. Keep the original as a baseline. To check the application itself, run these commands from `uc-ev`:

```bash
make install-e2e
make test
```

[Other checks and prerequisites](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-ev#validation) · [Inspect the finished plan](/use-cases/ev/#guide) · [Follow the job](/docs/jobs-over-http/).
