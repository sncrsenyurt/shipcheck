---
name: shipcheck
description: Check whether a project is ready to release or deploy. Use when the user asks if a project is ready to ship, release, or deploy, or before cutting a release.
---

# shipcheck

Use this when the user asks if a project is ready to release or deploy, or when you are about to cut a release.

Run `shipcheck` in the project directory. From this repo, build first and run `node dist/cli.js` (the npm package name is `ship-check`; the command is still `shipcheck`).

Read the last line.

- `ready` and exit 0: the checks passed. It is fine to ship.
- `ready with warnings` and exit 0: nothing failed hard. Say what the warnings are. They do not block the release unless the user says they do.
- `not ready` and exit 2: do not ship. Each failed check lists the command to reproduce it and a short hint. Fix those, then run shipcheck again.
- exit 1: the invocation was wrong (bad flag, missing path, bad config). Fix the command, not the project.

`--json` prints the same record for a script. `--html <file>` writes a report. `--only` and `--skip` take a comma-separated list of checks: build, test, lint, typecheck, audit, secrets, repo. `--since <ref>` limits the secret scan to changes since that git ref. A `shipcheck.config.json` in the project can mark checks as warnings and set the audit threshold.
