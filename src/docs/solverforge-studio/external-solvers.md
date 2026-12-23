---
title: "Connect an external solver"
description: "Exchange a formulation and its results with a separate solver process."
---

Run the example from the [case directory](https://github.com/SolverForge/solverforge-studio/tree/8aadc0ca05795985fc59236aa2dcc860194fedfc/docs/studio/case) of the Studio checkout.

## Run a solver you already use

`studio-check` exchanges files or pipes with a separate solver process. This example needs Bash, GNU date, jq and GLPK 5.0 on PATH. From this directory, with Studio's `bin` on PATH:

```bash
set -eo pipefail
work=$(mktemp -d)
jq -n '{seconds:1}' > "$work/settings.json"
studio-check ../../../samples/van-loading/load.lp solver-request "$work/settings.json" |
  bash glpk-solver.sh | tee "$work/events.jsonl" |
  studio-check ../../../samples/van-loading/load.lp solver-check "$work/settings.json" > "$work/report.json"
jq -e 'select(.outcome.status == "completed") | .candidates[.outcome.selected]' "$work/report.json"
```

The example returns six minutes. To replay, feed the saved events to `solver-check` on stdin with the same model and settings. The checker validates the mathematics. A business verdict still requires a separate judge.

For a different solver, replace the middle command. Read one JSON request with `source` (UTF-8 LP or MPS), `format`, `digest` (SHA-256), ordered `columns`, `sense` and `settings`. Return one newline-terminated JSON object per event. Echo `version` (`studio-solver/1`) and `request` (identity of those inputs), add nondecreasing integer `elapsed_ms` and a `data` object:

| `data.event` | Other fields in `data` |
|---|---|
| `progress` | `message` |
| `candidate` | `values` in request order including auxiliaries, `objective` |
| `complete` | `selected`: zero-based candidate number, null only without an incumbent |
| `failure` | `code`, `message` |

End with exactly one completion or failure. Keep diagnostics on stderr. A successful check means the stream was valid: inspect `outcome.status` for `completed`, `no_incumbent` or `failed`. A bad intermediate assignment rejects the entire stream. Limits: 16 MiB each for source and output, 4,096 events and 256 candidates. Solver-reported times are not independent budget measurements.

## Check an assignment from GLPK

Run the MathProg model in its usual environment. For example, with GLPK 5.0’s `examples/assign.mod`, run:

```sh
glpsol -m assign.mod --wfreemps assign.mps --wglp assign.mps.glp --write assign.mps.sol
```

Open the folder containing all three outputs. In **Formulation**, select `assign.mps` and choose **Assignment → Check .sol file**. The eight assignments cost 76 in total. **Solve original** separately computes the optimum for the exported MPS.

GLPK numbers the columns in its plain solution file. Studio reads the `.glp` file to match those numbers to names. Keep the two files from the same run together. Studio accepts basic LP and integer solutions, with each sidecar limited to 1 MiB. **Provenance** shows both hashes.

To inspect the MathProg source beside the matrix, list `assign.mod` and its SHA-256 in `assign.mps.export.json` under `inputs`. Studio captures declared `.mod` and `.dat` files with the same base name as the LP or MPS in that folder. Each must be a regular UTF-8 file up to 1 MiB. In **Provenance**, select the file and choose **Inspect input**. The Inspector shows the captured copy, even if the file on disk has since changed. Reopen the folder to capture changes and compare them with the declared hashes.

Check the objective direction before comparing results. GLPK can write a maximization problem to free MPS without `OBJSENSE`, which readers may interpret as minimization. If the directions disagree, Studio keeps the model open for inspection and blocks the solve. Correct the export in a copy and reopen the folder.
