---
title: Operations Commands
description: >
  Inspect, validate, test, configure, and integrate generated SolverForge apps.
weight: 8
---

# Operations Commands

Operations commands do not change the domain model structure. They inspect the
generated app, validate the working tree, run tests, show web/API routes, print
MCP client connection configs, edit runtime configuration, or emit shell
integration files.

## `solverforge info`

```text
solverforge info [OPTIONS]
```

Prints the project name, shell, planning solution type, score type, entities,
facts, scalar and list solvable fields, constraints, model resources, and
whether `solver.toml` exists. The constraint list is the set of modules in the
`constraint-modules` block of `src/constraints/mod.rs`, so helper modules
declared outside that block are not listed. It requires a generated-style `src/domain/`
directory.

## `solverforge check`

```text
solverforge check [OPTIONS]
```

Validates the project's structure. It does not compile the project and ends by
saying so; run `cargo build` to compile.

| Check                                                | Result |
| ---------------------------------------------------- | ------ |
| `src/domain/` exists                                 | Errors if missing |
| planning solution parses                             | Errors if no solution is found |
| entity modules in `src/domain/mod.rs` exist          | Errors for missing files |
| constraint modules in `src/constraints/mod.rs` exist | Errors for missing files |
| each declared constraint module has a call in `src/constraints/assemble.rs`, and each call a module | Errors for unwired or unknown modules |
| every `mod.rs` and `lib.rs` under `src/` holds only declarations | Errors for functions, types, impls, constants, macro definitions, inline module bodies, or non-doc inner attributes |
| `solver.toml` exists                                 | Warns if missing |
| `solver.toml` loads in the runtime                    | Errors for unknown keys, invalid values, and malformed TOML, with the runtime's message |
| entities have solvable fields                        | Warns for entities with no scalar or list variable |
| scalar-group and conflict-repair references          | Errors when generated model-resource refs are stale |
| `[semantics]` in `solverforge.app.toml`              | Errors for a field, collection, or constraint that is missing or has the wrong type |

`check` parses `solver.toml` with the runtime's own configuration type, so a
file it accepts is a file the runtime loads; a solve started with a file it
rejects would end `FAILED` at once.

## `solverforge routes`

```text
solverforge routes [OPTIONS]
```

Searches for `src/api/routes.rs`, `src/api/mod.rs`, or `src/api.rs`, then
parses Axum `.route("...", method(handler))` calls, including chained methods
such as `get(a).delete(b)` and calls split across lines, and prints a
`METHOD / PATH / HANDLER` table. This applies to web and API shells; routers
defined in other files are not listed.

## `solverforge connect` and `PORT` {#solverforge-connect}

```text
solverforge connect [OPTIONS]
```

Prints ready-to-paste MCP client configuration for an MCP-shell project: the
stdio command plus the Streamable HTTP URL for opencode, Claude Code,
Claude Desktop, Cursor, VS Code, and other clients. In a web, API, or CLI
project it exits with an error.

Options:

| Option             | Meaning |
| ------------------ | ------- |
| `--write <TARGET>` | Write the in-project client config for the target: `vscode`, `cursor`, `claude`, or `opencode` |
| `-p, --port <PORT>` | Port used in the printed Streamable HTTP URL; when omitted, use `PORT`, then `.solverforgerc`, then `7860` |

Write targets and their in-project files:

| Target | Written file |
| ------ | ------------ |
| `vscode` | `.vscode/mcp.json` |
| `cursor` | `.cursor/mcp.json` |
| `claude` | `.mcp.json` |
| `opencode` | `opencode.json` |

`--write` updates only the project's MCP server entry and replaces the config
atomically; JSONC comments in an existing file are preserved. Global client
files (Claude Desktop) are printed with their path instead of being modified.
See the [MCP Shell](/docs/solverforge-cli/mcp-shell/) page.

```bash
solverforge connect
solverforge connect --write opencode
solverforge connect --write claude
solverforge connect --write cursor
solverforge connect --write vscode
solverforge connect --port 8080
```

## `solverforge test`

```text
solverforge test [OPTIONS] [CARGO_ARGS]... [-- <HARNESS_ARGS>...]
```

Arguments:

| Argument            | Meaning |
| ------------------- | ------- |
| `[CARGO_ARGS]...`   | Arguments passed to `cargo test`, such as a test-name filter or Cargo flags |
| `[HARNESS_ARGS]...` | Arguments after `--`, passed to the test binaries, such as `--nocapture` |

Examples:

```bash
solverforge test
solverforge test -- --nocapture
solverforge test integration
```

## `solverforge config`

```text
solverforge config [OPTIONS] <COMMAND>
```

Subcommands:

| Subcommand | Usage                                  | Purpose                             |
| ---------- | -------------------------------------- | ----------------------------------- |
| `show`     | `solverforge config show`              | Print the contents of `solver.toml` |
| `set`      | `solverforge config set <KEY> <VALUE>` | Set a dotted TOML key path in `solver.toml` |

`config set` parses values as integer, float, boolean (`true` or `false`), then
string. Intermediate TOML tables are created when needed. `config set` loads
the edited file with the runtime's configuration parser before writing it, so
an unknown key or an invalid value (a bare integer for `move_thread_count`,
which takes `"auto"`, `"none"`, or a table with one positive integer `count`)
leaves `solver.toml` unchanged, and the error names the key. See
[parallel evaluation](/docs/solverforge-cli/configuration/#parallel-local-search-evaluation)
for the default, pool caps, and rebuild requirement.

Examples:

```bash
solverforge config show
solverforge config set termination.seconds_spent_limit 60
solverforge config set environment_mode reproducible
solverforge config set move_thread_count.count 4
```

### `config show`

```text
solverforge config show [OPTIONS]
```

Prints the current `solver.toml` contents. The command has no local arguments
or local options beyond the global flags.

### `config set`

```text
solverforge config set [OPTIONS] <KEY> <VALUE>
```

Arguments:

| Argument  | Meaning                          |
| --------- | -------------------------------- |
| `<KEY>`   | Dotted key path in `solver.toml` |
| `<VALUE>` | New value                        |

For example, `termination.seconds_spent_limit` addresses the solver termination
limit. Values are parsed as integer, float, boolean, then string. Intermediate
TOML tables are created when needed. `config set` writes non-phase settings;
ordered `phases` edits are manual, and generated model-resource references in
`solver.toml` are exact-ID graph references that `destroy` re-renders rather
than aliases.

## `solverforge completions`

```text
solverforge completions [OPTIONS] <SHELL>
```

Arguments:

| Argument  | Meaning |
| --------- | ------- |
| `<SHELL>` | One of `bash`, `elvish`, `fish`, `powershell`, or `zsh` |

Examples:

```bash
solverforge completions bash >> ~/.bashrc
solverforge completions zsh >> ~/.zshrc
mkdir -p ~/.config/fish/completions
solverforge completions fish > ~/.config/fish/completions/solverforge.fish
```

Run the line for your shell, then open a new shell.

## `solverforge help`

```text
solverforge help [COMMAND]...
```

Prints the same help text exposed by `--help`. With no argument, it prints
top-level help. With one or more command names, it prints help for that nested
command:

```bash
solverforge help
solverforge help generate
solverforge help generate variable
solverforge help config set
```

## See Also

- [Configuration](/docs/solverforge-cli/configuration/) - what the CLI writes into `solver.toml` and `solverforge.app.toml`
- [Solver Configuration](/docs/solverforge/solver/configuration/) - runtime phase, selector, acceptor, and termination options
