# shipcheck

I am writing a command that checks whether a project is ready to release: build, tests, type check, lint, dependency audit, secret scan, and a few repo checks. It should end with ready, ready with warnings, or not ready.

So far it only looks at a directory and lists the checks it would run. It does not run them.

Point it at a folder, or leave the path off to use the current directory.

Node starts at `package.json`. The lockfile picks npm, pnpm, or yarn. More than one lockfile means pnpm, then yarn, then npm, unless `packageManager` is set. No lockfile means I assume npm and say so. I look for scripts named build, test, lint, and typecheck (`type-check` and `type:check` count).

Python starts at `pyproject.toml` or `requirements.txt`. uv, then poetry, then pip. Build comes from a build backend, test from pytest, lint from ruff or flake8, typecheck from mypy or pyright.

Go starts at `go.mod`. I list `go build` and `go test`. Lint only if a golangci config is in the folder.

If none of those files are there, the project is unknown. If several match, I keep Node, then Python, then Go, and I name the other files.

Checks are build, test, lint, typecheck, audit, secrets, and repo. The first four show up only with a command. Audit needs a package manager. Secrets and repo always show up. `--only` and `--skip` take a comma-separated list.

`--json` prints the same listing as json. `--html`, `--since`, and `--config` are printed back. I do not write a report, walk the git history, or load the config. A missing config path exits 1, and so does an unknown flag or an unknown check name. A listing exits 0. Exit 2, for not ready, comes later.

```
shipcheck [path] [--json] [--html file] [--only a,b] [--skip a,b] [--since ref] [--config file]
```

`npm test` runs the tests. `npm run build` writes `dist/cli.js`.
