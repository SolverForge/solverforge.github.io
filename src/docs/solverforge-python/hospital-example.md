---
title: "Python Hospital Example"
description: >
  FastAPI hospital scheduling example, retained job lifecycle, public dataset
  shape, and UI/API surface.
---

# Python Hospital Example

The Python repository includes a FastAPI hospital scheduling demo at
`examples/solverforge_hospital`. It uses Python model classes, callback
constraints, retained jobs, API routes, and static UI assets.

Clone the repository when you want to run the full demo app.

## What It Demonstrates

- Python domain modules for employees, shifts, availability, and skills
- `HardSoftDecimalScore` constraints
- Unary, joined, and balance constraints
- 688 initially unassigned shifts in the canonical `LARGE` fixture
- A row candidate callback that removes employees without the required skill or
  with overlapping unavailability before construction
- Row-backed employee/shift candidate and distance metadata for bounded nearby
  change and swap search
- Seed-1 search in reproducible environment mode with 30-second and
  5-second-unimproved limits,
  `assign_when_candidate_exists` cheapest insertion, and a
  `first_best_score_improving` forager
- A `SolverManager` backed retained lifecycle
- Snapshot, analysis, and phase-telemetry payloads
- Pause, resume, cancel, and delete controls
- Schedule views by location and by employee
- Shared `/sf/*` frontend assets served from the native `solverforge-ui` bridge

## Dataset Shape

The canonical `LARGE` dataset has:

- 50 employees
- 688 initially unassigned shifts
- public demo-data endpoints
- a terminal solve configured with a 30-second limit; feasibility depends on
  the input and search result

## API Surface

The FastAPI app exposes:

| Endpoint | Purpose |
| -------- | ------- |
| `GET /health` | process health |
| `GET /info` | app metadata |
| `GET /demo-data` | available demo datasets |
| `GET /demo-data/LARGE` | canonical large dataset |
| `GET /solve-summary` | terminal solve summary |
| `POST /jobs` | start a retained solve |
| `GET /jobs/{id}` | job summary |
| `GET /jobs/{id}/status` | lifecycle state |
| `GET /jobs/{id}/snapshot` | latest retained snapshot |
| `GET /jobs/{id}/analysis` | score analysis for a snapshot |
| `GET /jobs/{id}/events` | retained job event stream |
| `POST /jobs/{id}/pause` | request pause |
| `POST /jobs/{id}/resume` | resume a paused job |
| `POST /jobs/{id}/cancel` | request cancellation |
| `DELETE /jobs/{id}` | delete retained job state |

The browser reads retained lifecycle state from the backend for status,
snapshots, analysis, and job controls.

### Telemetry DTOs

The native manager exposes snake-case run totals and an ordered `phases` list.
The example's API/SSE DTO maps these to camel case: `moves_speculative` becomes
`movesSpeculative` at both run and phase level, and `phase_index`/`phase_type`
become `phaseIndex`/`phaseType`. `phases` is an empty list before any phase
starts; it is not a nullable singular `phase` object. During progress the last
entry describes the running phase. Check lifecycle state before treating the
last entry as active after completion.

For example, in code run from the source checkout:

```python
from examples.solverforge_hospital.src.api.dto import telemetry

payload = telemetry({
    "moves_speculative": 4,
    "phases": [{
        "phase_index": 1,
        "phase_type": "Local Search",
        "moves_speculative": 4,
    }],
})
assert payload["movesSpeculative"] == 4
assert payload["phases"][-1]["phaseType"] == "Local Search"
assert payload["phases"][-1]["movesSpeculative"] == 4
assert telemetry(None)["phases"] == []
```

## Solver Policy

The checked-in `solver.toml` uses `environment_mode = "reproducible"` and seed
`1`. Construction assigns only when the filtered row callback exposes an
eligible employee. Local search then uses max-10 nearby change and swap
selectors, late acceptance, and `first_best_score_improving`. The solve stops
after 30 seconds or 5 seconds without improvement.

The config leaves `move_thread_count` at its default `"auto"`, which decides
per local-search step whether parallel trials on up to four evaluators pay off.
Set `move_thread_count = "none"` at the top level to keep every step sequential,
or `move_thread_count = { count = 4 }` to request an explicit count;
construction remains sequential. Wall-clock limits do not guarantee identical results across runs or
evaluator counts. See
[Parallel Move Evaluation](/docs/solverforge-python/solving-and-runtime/#parallel-move-evaluation).

## Run The Demo

The app lives in the tagged source checkout:

```bash
git clone https://github.com/SolverForge/solverforge-py.git
cd solverforge-py
git checkout v0.8.2
```

### With The Published Package

Install the published binding with the examples extra (FastAPI and Uvicorn)
into a separate venv and start the app:

```bash
python3.14 -m venv .venv-examples
. .venv-examples/bin/activate
python -m pip install "solverforge[examples]==0.8.2"
python -m examples.solverforge_hospital --port 7860
```

Open `http://127.0.0.1:7860/`. `GET /demo-data/LARGE` serves the canonical
dataset, and a `POST /jobs` with it starts a retained job that reaches
`COMPLETED` after the 30-second limit or 5 seconds without improvement. `--host` changes the bind address. For a terminal solve
that prints the score and every assignment, run
`python -m examples.solverforge_hospital --solve`.

The wheel includes the binding and shared UI assets, not the repository's
`examples` package, so run these commands from the checkout.

### From Source

`make develop` compiles the binding with Rust 1.95.0 into `.venv`; the run
targets serve on `http://127.0.0.1:7860/` unless `PORT` is set:

```bash
make develop
make hospital-run
make hospital-solve
```

The Rust reference application is documented separately in the
[SolverForge Hospital Use Case](/docs/getting-started/solverforge-hospital-use-case/).

## Runtime details

- **Examples**: hospital scheduling with row-filtered scalar candidates and
  nearby metadata, plus deliveries routing with unassigned seed routes and
  explicit route/savings bundles; both expose retained jobs, exact snapshots,
  phase telemetry, analysis, and shared `solverforge-ui` assets from the native
  bridge.
