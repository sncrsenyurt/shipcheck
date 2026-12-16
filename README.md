# shipcheck

I run this before a release. It runs the build, tests, typecheck, and lint, then a dependency audit, a secret scan, and a check for a readme and a license. It ends with ready, ready with warnings, or not ready.

Exit 0 is ready, and ready with warnings stays on exit 0. Exit 2 is not ready. Exit 1 means the command itself was wrong.

```
shipcheck [path] [--json] [--html file] [--only a,b] [--skip a,b] [--since ref] [--config file]
```

Node, Python, and Go come from the project files. The lockfile picks npm, pnpm, or yarn. A `packageManager` field wins. No lockfile means I assume npm. Python audit uses `pip-audit` and Go uses `govulncheck`. If that tool is not installed, the audit is skipped. The secret scan reads tracked files and uncommitted changes, prints the file and line, and masks the value. `--since <ref>` limits that scan to changes since the ref.

`shipcheck.config.json` in the project, or `--config`, chooses checks, marks some as warnings, and sets timeouts and the audit threshold.

```json
{
  "only": ["build", "test", "audit"],
  "warn": ["lint"],
  "timeoutSec": 120,
  "audit": { "failOn": "high" }
}
```

From this checkout I install, test, build, and point the command at a folder. The npm package name is `ship-check`. The command is `shipcheck`. I have not published it.

```
npm install
npm test
npm run build
node dist/cli.js examples/ready
```

There is a skill at `skills/shipcheck/SKILL.md` and a composite action in `action.yml`.

## a project that passes

`examples/ready` has a passing test, `tsc --noEmit` on a small TypeScript file, a clean audit, and a readme and license. I ran `node dist/cli.js examples/ready` and got exit 0.

```
path: /workspace/examples/ready
project: node
package manager: npm

check       status  time     detail
build       pass    118ms
test        pass    170ms
lint        pass    113ms
typecheck   pass    166ms
audit       pass    353ms
secrets     pass    8ms
repo        pass    0ms

ready
```

## a project that is not ready

`examples/broken` has a failing test, a TypeScript error (`const label: string = 3`), minimist 0.0.8, and a placeholder token in `config.js`. Typecheck is `tsc --noEmit`. I ran `node dist/cli.js examples/broken` and got exit 2.

```
path: /workspace/examples/broken
project: node
package manager: npm

check       status  time     detail
build       pass    132ms
test        fail    181ms    exit 1
lint        pass    134ms
typecheck   fail    187ms    exit 1
audit       fail    472ms    1 critical
secrets     fail    8ms      1 finding
repo        pass    0ms

not ready

test
  command: npm test
  hint: a test failed. run the test command and fix the failing case.
  not ok 1 - adds
  location: '/workspace/examples/broken/test/fail.test.js:4:1'
  error: '2 == 3'
  expected: 3
  actual: 2

typecheck
  command: npm run typecheck
  hint: the typecheck failed. run the command and fix the reported errors.
  src/app.ts(1,7): error TS2322: Type 'number' is not assignable to type 'string'.

audit
  command: npm audit --json
  hint: dependencies have advisories at or above the threshold. upgrade the packages named above.
  minimist  critical

secrets
  command: shipcheck --only secrets
  hint: a credential-like string is in the tree. remove it or load it from the environment.
  config.js:2  github token  ghp_...aa
```

The html report from that run:

![html report for the broken example](docs/report.png)
