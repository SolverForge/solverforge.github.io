---
title: "Follow a job over HTTP"
description: "Keep a job ID separate from the plan it produces."
---

Start with the [API shell walkthrough](/docs/getting-started/maintenance-planning-with-the-agent-skill/). Use its request body for that model. A roster and a route do not have interchangeable inputs.

| Question | Request | Check |
|---|---|---|
| Which job did I start? | `POST /jobs` | Retain the returned ID. Do not retry a create blindly. |
| Is it still running? | `GET /jobs/{id}` | Read lifecycle and best score. A terminal failure is not completion. |
| Which decisions changed? | `GET /jobs/{id}/snapshot` | Wait for a complete snapshot before reading the solution. |

## Save a result

In the browser’s Network panel, open the response to `POST /jobs` and copy its `id`. A job ID of `0` is valid. Keep the server running. In a second terminal, set `job` to that ID and use curl to check the state:

```bash
job=0
url="http://localhost:7860/jobs/$job"
curl -fsS "$url"
```

Once `lifecycleState` is `COMPLETED`, save both responses in a fresh directory:

```bash
curl -fsS "$url/snapshot" -o plan.json
curl -fsS "$url/analysis" -o analysis.json
```

Match `jobId` and `snapshotRevision` across both files. `solution` contains the assignments. `analysis.constraints` shows each rule’s contribution. Compare `bestScore` with `analysis.score`. **Completed** means the search stopped; check the hard score before using the plan. Save a second run in a different directory so it cannot overwrite the first.

## Control a retained job

In the nine Rust apps, use `GET /jobs/{id}/status` for progress, `GET /jobs/{id}/events` for the event stream and `GET /jobs/{id}/analysis` for the score breakdown. The control endpoints under `/jobs/{id}` accept `POST` to `/pause`, `/resume` and `/cancel`. Wait for `Paused` before resuming. After cancellation, check the terminal state and read the last snapshot you need before `DELETE /jobs/{id}`.

## Which endpoints exist?

Each app name opens the route definitions for the revision used by these lessons. The columns refer to `POST /jobs/qualified` and `GET` requests under `/jobs/{id}`. **No** means the app has no separate route for that request. It can still report counters or scores on the ordinary job.

| Rust app | Qualified job | `/telemetry` | `/routes` | `/analysis/{constraint_name}` |
| --- | --- | --- | --- | --- |
| [uc-hospital](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-hospital/src/api/routes.rs) | No | No | No | No |
| [uc-lessons](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-lessons/src/api/routes.rs) | No | No | No | No |
| [uc-deliveries](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-deliveries/src/api/routes.rs) | No | No | Yes | No |
| [uc-fsr](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-fsr/src/api/routes.rs) | No | No | Yes | No |
| [uc-furnace](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-furnace/src/api/routes.rs) | No | No | No | Yes |
| [uc-orders](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-orders/src/api/routes.rs) | Yes | Yes | No | No |
| [uc-fleet](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-fleet/src/api/routes.rs) | No | No | No | No |
| [uc-flightcrew](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-flightcrew/src/api/routes.rs) | Yes | Yes | No | No |
| [uc-ev](https://github.com/SolverForge/solverforge-usecases/tree/c14691b0786640247c8a4906de0559193503db3e/uc-ev/src/api/routes.rs) | Yes | Yes | Yes | No |

## Read the right fields

Orders, Flight Crew and EV expose `movesSpeculative`. The six other Rust apps expose narrower telemetry. Python uses `moves_speculative`. Missing counters are unknown, not zero. See [integration boundaries](/reference/integration-surfaces/) and [Python jobs](/docs/solverforge-python/jobs/).

Keep the ID when applying a live change. The maintenance tutorial adds `POST /jobs/{id}/breakdowns` to its own server. None of the nine apps registers that endpoint. [Connect a browser](/docs/solverforge-ui/integration-assets/).
