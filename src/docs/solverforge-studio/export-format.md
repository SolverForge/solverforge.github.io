---
title: "Optimizer export format"
description: "Trace an exported optimizer back to its input and verify the handoff."
---

## Export a completed optimizer run

Choose **Export optimizer** on a saved run. Review the selected files for a registered model. By default the folder contains source, the locked build, `README.md`, model and license information, `mapping.json`, the v1 request and event schemas, scripts and `SHA256SUMS`. The mapping relates table paths and constraint levels to the engine description. For a registered project it also points to the planning variables in `model/solverforge.app.toml`.

Include run data only when the recipient may see the instance and solution. This adds effective settings and saved results in `model.json`, the original solve request, an evaluation request and a malformed regression case. Run `sh replay.sh` in the folder to verify the build and reproduce the saved evaluation. A matching score is not a feasibility check. Run `sh check-plan.sh evaluate.json` separately: exit 0 means feasible, 2 means infeasible, and other failures leave the verdict unknown. Neither command deploys anything.

For a new instance, copy `solve.json` to `new.json` and change the input
without changing the model identifier. Run `sh solve.sh new.json` from the
export directory. Supply one solve request, not an evaluation request or a
stream of events. A completed solve and a checked plan are separate results.

## Record how the model was generated

Run the exporter yourself in a project folder. For example, copy `load.lp` there and run `highs --write_model_file converted.mps load.lp`. Put `converted.mps.export.json` next to the result. Open the folder in Studio and select **Formulation → converted.mps → Provenance**.

This example records an actual Linux HiGHS export. Compute both hashes over the bytes you used (`sha256sum converted.mps load.lp`); output formatting and line endings can change the hashes.

```json
{
  "schema": "studio-export/1",
  "source_sha256": "a4329369b827fd23bb0583e64d54dbc568cfa9d7f5d54b2e79dc50c0bf07866b",
  "generator": "HiGHS 1.12.0",
  "working_directory": ".",
  "environment": "Linux x86_64",
  "arguments": ["--write_model_file", "converted.mps", "load.lp"],
  "units": "minutes",
  "inputs": [{"name": "load.lp", "sha256": "ebf794d680b41c84fd089e83a94b9b8c884e2b762a7232b02e7e9e98766146f5"}]
}
```

The declaration is a regular UTF-8 JSON file up to 1 MiB. `units` and `assumptions` (an array of strings) are optional. Use a short description of the runtime, never an environment dump. Exclude credentials and sensitive arguments: Studio retains the declaration in the revision. Arguments are separate strings and exclude the executable.

Studio checks the source digest before displaying the declaration. It compares each named input with the same name in the captured revision. A file outside the snapshot is marked **Not captured**, even if present on disk. A changed input is flagged separately from the result of replaying an assignment against the exported model. Studio never follows input paths or runs the declared command. Matching bytes do not establish that the declared command produced the model.

## Optimizer handoff checklist

An export contains:

- the selected source and lockfiles;
- the model card, assumptions and mapping;
- versioned input and output schemas;
- the chosen profile and termination;
- the checker and regression cases;
- build instructions, licenses and a manifest with a hash per file.

Targets are a native CLI, a library or a service. Credentials, private data and chat are left out by default. The export builds and runs from its own README, reproduces a known result, rejects invalid input and plans, and its results can be imported back into Studio and checked. Exported, built, checked and deployed are different states; deployment is a separate operation.
