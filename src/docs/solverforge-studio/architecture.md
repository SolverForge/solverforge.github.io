---
title: "Build and inspect Studio"
description: "Follow the project service, native checks and desktop from source."
---

## Build from source

On Linux, install a current stable Rust toolchain with rustfmt and Clippy,
Qt 6.9 with Qt Quick and its development tools, CMake, a C++ compiler,
libclang, pkg-config, Make, Git, Bash, curl, jq and SQLite. The
[distribution workflow](https://github.com/SolverForge/solverforge-studio/blob/8aadc0ca05795985fc59236aa2dcc860194fedfc/.github/workflows/distribution.yml) lists the system packages.
Use `QMAKE=/usr/bin/qmake6` if your default qmake points at another Qt installation.

On Arch Linux and Omarchy, `qt6-base` and `qt6-declarative` provide the Qt
libraries and QML tools. Make queries `qmake6` for the tools directory, so
you don't need to add `/usr/lib/qt6/bin` to `PATH`.

```bash
git clone https://github.com/SolverForge/solverforge-studio.git
cd solverforge-studio
bash ci/highs.sh      # builds HiGHS 1.12.0 into target/highs
make check            # formatting, lints and tests
make run              # builds and starts Studio
make install          # installs that build for you, with a menu entry
```

`make` alone lists every target. `make rollback` returns to the build you
had before the last `make install`. Keep a [backup of your data](/use-cases/solverforge-studio/manual/settings-and-backups/#back-up)
before upgrading. Rolling back the executable leaves the database unchanged.

Run `make acceptance` for the longer service, model and experiment tests.
`make acceptance-gateway` exercises the chat connection in an isolated profile.

To build and verify a Linux archive from the same checkout:

```bash
(
  set -euo pipefail
  make package
  version=$(cargo metadata --no-deps --format-version 1 | jq -er '.packages[] | select(.name=="studio") | .version')
  cd dist
  archive=solverforge-studio-$version-linux-$(uname -m).tar.gz
  sha256sum -c "$archive.sha256"
  tar -xzf "$archive"
  "${archive%.tar.gz}/install.sh"
)
```

The installer adds Studio to your applications menu for the current user.

`make msi WIN_STAGE=<dir>` builds the Windows installer from a deployed
Windows tree. The experimental macOS packaging script, `bash packaging/macos.sh`,
is for local builds only. Releases cover Linux and Windows.

## How it fits together

<p align="center">
  <img src="/images/use-cases/studio-manual/architecture.svg" alt="Studio architecture: the Qt Quick desktop and gateway client above the project service, which owns the SQLite history and artifact store and spawns the studio-check worker; the worker drives pinned HiGHS and the generated SolverForge model while the independent judge recounts the business rules from the assignments" width="800">
</p>

A small per-user service owns every project. It keeps an immutable history of
revisions over content-addressed files, and the desktop and the agent both go
through it. Checking runs in a separate worker process with a time limit: it
gets the exact stored formulation and answers with a report. The judge lives
next to the worker and checks the decisions without calling either solver's score function.

When a client repeats a write after losing the reply, the service uses a receipt
to return the recorded result. For a large formulation check, the receipt can
point to the verified report in the artifact store. Studio checks the stored
content before returning it. Opening an older database starts the conversion in
the background so you can work while it runs.

- `apps/studio`: the desktop app, Qt Quick over a CXX-Qt bridge.
- `crates/service`: the project service, with SQLite history, stored
  artifacts, replayable events and per-user IPC (a Unix socket, or a named pipe
  limited to the current user on Windows).
- `crates/validation`: the judge, the mapping from business IDs to LP
  variables and rows, and the `studio-check` worker.
- `workers/highs`: a safe Rust wrapper over HiGHS 1.12.0.
- `samples/van-loading/optimizer`: the dispatch model, generated with the
  SolverForge CLI. SolverForge does all construction and search.
- `engine/` builds the model engine shipped beside the service. `host/` runs
  the four stock models in `models/` and user models, reports search phases
  and move counts, and supplies road paths and gaps for the map. The source
  workspace under `share/solverforge-studio/workbench` supports local builds.
  Reinstall the bundle if its executable is missing.
- `crates/agent`: the Hermes gateway client and local Pi sessions, including recovery.

Contributors and coding agents start with [AGENTS.md](https://github.com/SolverForge/solverforge-studio/blob/8aadc0ca05795985fc59236aa2dcc860194fedfc/AGENTS.md) for the
engineering rules and [WIREFRAME.md](https://github.com/SolverForge/solverforge-studio/blob/8aadc0ca05795985fc59236aa2dcc860194fedfc/WIREFRAME.md) for the public API of each
crate. See [service contracts](https://github.com/SolverForge/solverforge-studio/blob/8aadc0ca05795985fc59236aa2dcc860194fedfc/WIREFRAME.md#service-contracts) for ownership,
write receipts and recovery.
