---
layout: studio_manual
title: "Settings, updates and backups"
description: "What you can change, and what to copy before you do."
---

Open **Settings** with `Ctrl+,`. Changes apply at once, except **Interface size**, which needs a
restart. Anything you changed can be reset by itself, and **Reset all…** resets everything.

- **Appearance**: font, **Density**, **Interface size**, **Text size** and **Reduce motion**.
- **Keyboard**: every shortcut. Studio refuses one that is already in use.
- **Network**: **Offline** stops all road downloads. **OpenStreetMap roads** allows them.
- **Data**: open your data folder, see how much space maps use and
  [keep selected roads offline or clear street tiles](/use-cases/solverforge-studio/manual/routes-and-maps/#working-offline).
- **Connections**: [Pi and Hermes](/use-cases/solverforge-studio/manual/agents/).
- **About**: version and licenses.

## Back up

Copy the whole data folder. **Show folder** under **Data** opens it. By default it is:

- Linux: `~/.local/share/solverforge-studio`, or `solverforge-studio` under `$XDG_DATA_HOME`;
- Windows: `%LOCALAPPDATA%\SolverForge\Studio`.

Wait for solves to finish, close Studio and stop its background service, `studio-service`,
before you copy. Copying only `service.db` isn't enough, because the plans are in files beside it.
Folders of your own that you opened in Studio are somewhere else. Back those up too.

## Update and go back

Back up before opening your data in a newer version. Studio upgrades the database
when it opens it. An older version may need the copy you made before the upgrade.
Keep that copy separate from the folder you use every day.

On Linux, close Studio and run `./install.sh` from the new package. To go back:

```sh
~/.local/opt/solverforge-studio/current/install.sh rollback
```

This returns the program and leaves your data as it is. If the older program refuses the
newer data, use the newer one, or open a copy of your backup with it:

```sh
bin/studio --data-dir /path/to/copy
```

On Windows, close Studio, stop its service and run the newer MSI. To go back, uninstall the
newer version, install the older one and restore your backup.

## Try something without risk

`--data-dir` with a new, empty folder gives you a clean Studio beside your real one. The
portable Windows build shares your normal data unless you use it.
