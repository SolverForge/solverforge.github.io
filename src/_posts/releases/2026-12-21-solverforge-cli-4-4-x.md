---
title: "solverforge-cli 4.4.x: Declaring Domain Semantics"
date: 2026-12-21
draft: false
description: >
  solverforge-cli 4.4.0 adds generate semantics, which records where a
  collection's records are, when they happen, and which constraint makes one
  late in solverforge.app.toml, and refuses float fields on facts and entities.
---

**solverforge-cli 4.4.0 was published on December 21, 2026.**
`solverforge-cli 4.4.0` targets `solverforge 0.32.2`, keeps
`solverforge-ui 0.9.1` and `solverforge-maps 2.3.3` in the web shell and
`rmcp 3.9.0` in the MCP shell, and keeps the 4.0 project layout: constraint
modules declared in `src/constraints/mod.rs` and assembled in
`src/constraints/assemble.rs`. Fresh scaffolds are the 4.3.1 scaffolds with
`cli_version = "4.4.0"`.

## What Changed

### Domain semantics in `solverforge.app.toml`

`solverforge generate semantics <collection>` records what a collection's
records are in the world, under `[semantics.<collection>]`:

- `place`: coordinate fields on the record (`--place lat,lon`, integer
  microdegrees), or the place of the record a field points at
  (`--place-via location_idx:locations`);
- `start_place` and `end_place`: where a list owner's sequence starts and
  ends, such as a vehicle's depot;
- `time`: arrival, start, end, or duration fields, counted in `seconds`,
  `minutes`, or as `datetime`;
- `late`: the constraint whose matches on a record mean it is late.

```bash
solverforge generate semantics locations --place lat,lon
solverforge generate semantics visits --place-via location_idx:locations \
  --arrival arrival --duration service_minutes --time-unit minutes --late late_visit
solverforge generate semantics vehicles --start-place-via depot_idx:locations \
  --end-place-via depot_idx:locations
```

The Rust domain is not touched. Each write is validated against the parsed
domain and refused, leaving the file unchanged, when a field, collection, or
constraint is missing or has the wrong type. `solverforge check` validates the
whole section again, every sync keeps it, `destroy semantics <collection>`
removes it (`--role <role>` removes one role), and `destroy fact` and
`destroy entity` refuse while semantics still declare or reference the
collection. See [Generator Commands](/docs/solverforge-cli/generator-commands/#generate-semantics).

### Float fields are refused

`generate fact` and `generate entity` refuse an `f32` or `f64` `--field`,
alone or inside a type such as `Option<f64>`. A problem fact derives `Eq` and
a planning entity derives `Eq` and `Hash`, which floats do not implement, so
the generated struct could not compile. The error's hint names the fix: store
the value as an integer in a fixed unit, such as coordinates in microdegrees
(`--field lat:i64`, degrees × 1,000,000).

## Published Version Boundaries

| Surface | Version | Role |
| ------- | ------- | ---- |
| CLI | `solverforge-cli 4.4.0` | Fresh scaffolds target `solverforge 0.32.2` |
| Runtime | `solverforge 0.32.2` | Current core release. See the [0.32.x release note](/blog/releases/2026/12/02/solverforge-0-32-x/) |
| Previous CLI line | `solverforge-cli 4.3.1` | Scaffolds `solverforge 0.32.2` with the same project layout; see the [4.3.x release note](/blog/releases/2026/12/09/solverforge-cli-4-3-x/) |
| Web UI | `solverforge-ui 0.9.1` | Web shell only |
| Maps | `solverforge-maps 2.3.3` | Web shell only |
| MCP SDK | `rmcp 3.9.0` | MCP shell only |

The `4.4.0` [GitHub Release](https://github.com/SolverForge/solverforge-cli/releases/tag/v4.4.0)
was published at `2026-12-21T21:40:06Z`, and crates.io records the package at
`2026-12-21T21:31:39Z`. Its artifact (SHA-256
`bd0a12c9f033624f7f5a838f908334316bd74baa14e59001c36aa17d44a53f0f`) was built
from the tag commit `8f0542d0b4c875a2dbb013d8d3baec7734f1ea25`, where the
[CI run](https://github.com/SolverForge/solverforge-cli/actions/runs/50897069693)
passed on Linux, macOS, Windows, and integration tests, and the
[Publish](https://github.com/SolverForge/solverforge-cli/actions/runs/50897074751)
and [Release](https://github.com/SolverForge/solverforge-cli/actions/runs/50897074782)
workflows succeeded.

## Patch History

| Version | Date | Notes |
| ------- | ---- | ----- |
| `4.4.0` | 2026-12-21 | `generate semantics` and `destroy semantics` declare places, times, and lateness in `solverforge.app.toml`, validated by `check`; `generate fact` and `generate entity` refuse float fields. |

## Upgrade Checklist

- Install with `cargo install solverforge-cli --version 4.4.0 --locked --force`
  and inspect `solverforge --version`.
- Replace an installed `solverforge-modeling` skill by running
  `./scripts/install-skill` again, with the same `--agent`, `--project`, or
  `--dir` options, from a `solverforge-cli` checkout at `v4.4.0`. Its new
  `references/semantics.md` covers the roles, field types, and refusals.
- Upgrading the CLI does not change existing apps, and an app without a
  `[semantics]` section passes `check` as before.

## Where to read next

- [Generator Commands](/docs/solverforge-cli/generator-commands/#generate-semantics)
- [Configuration](/docs/solverforge-cli/configuration/)
- [4.3.1 to 4.4.0 comparison](https://github.com/SolverForge/solverforge-cli/compare/v4.3.1...v4.4.0)
- [4.4.0 GitHub Release](https://github.com/SolverForge/solverforge-cli/releases/tag/v4.4.0)
