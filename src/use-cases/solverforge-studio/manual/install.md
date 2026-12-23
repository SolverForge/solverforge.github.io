---
layout: studio_manual
title: "Install Studio"
description: "Linux and Windows, from a package or from source."
---

Download the package for your system from
[GitHub Releases](https://github.com/SolverForge/solverforge-studio/releases),
together with its `.sha256` file.

If you’re upgrading, [back up the entire data folder](/use-cases/solverforge-studio/manual/settings-and-backups/#back-up)
before starting the new build. To follow the manual with the same source, use
the [build instructions below](#from-source).

## Linux

You need Qt 6.9 or newer with Qt Quick. In the download folder, check the archive,
unpack it and run the installer:

```sh
sha256sum -c solverforge-studio-*-linux-x86_64.tar.gz.sha256
tar -xzf solverforge-studio-*-linux-x86_64.tar.gz
cd solverforge-studio-*-linux-x86_64
./install.sh
```

Open SolverForge Studio from your applications menu. To try it without
installing, run `bin/studio` from the unpacked folder. Keep `bin` and `share`
together, because Studio needs both.

## Windows

Open the MSI and start SolverForge Studio from the Start menu. The portable ZIP
needs no installation: extract it into an empty folder and run `studio.exe`.

To check the download first, run this in Git Bash from the folder that holds the
files. Each line must end in `OK`.

```sh
sha256sum --strict -c *.sha256
```

On a machine without a graphics card, Studio draws in software. Large 3D loads
are slower there.

## From source

This is how you get the version this manual describes. On Linux you need a
stable Rust toolchain, Qt 6.9 with its development tools, CMake, a C++ compiler,
libclang, pkg-config, Make, Git, curl, jq and SQLite.

```sh
git clone https://github.com/SolverForge/solverforge-studio.git
cd solverforge-studio
git switch --detach 8aadc0ca05795985fc59236aa2dcc860194fedfc
bash ci/highs.sh
make install
```

The second command from the end builds HiGHS, the solver Studio uses to check
equations. `make install` adds Studio to your applications menu, and
`make rollback` returns to the build you had before. macOS has an experimental
packaging script for local builds. There is no macOS release.

## Who made this file

A checksum tells you the download is intact. It doesn't tell you who built it.
For that, use the GitHub command line tool:

```sh
gh attestation verify FILE -R SolverForge/solverforge-studio \
  --signer-workflow SolverForge/solverforge-studio/.github/workflows/distribution.yml
```

The signed `SHA256SUMS` manifest lists the source commit and the build run.
Compare that commit with the release tag. The Windows installer has no
Authenticode signature, so Windows may warn you
before it runs.

Before you replace an existing version, read
[Update and go back](/use-cases/solverforge-studio/manual/settings-and-backups/#update-and-go-back).
