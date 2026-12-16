# shipcheck

I run this before a release. It runs the build, tests, typecheck, and lint, then a dependency audit, a secret scan, and a check for a readme and a license. It ends with ready, ready with warnings, or not ready.

Exit 0 is ready, and ready with warnings stays on exit 0. Exit 2 is not ready. Exit 1 means the command itself was wrong.

```
shipcheck [path] [--json] [--html file] [--only a,b] [--skip a,b] [--since ref] [--config file]
```

shipcheck tells Node, Python, and Go projects apart by their project files. For Node, the lockfile picks npm, pnpm, or yarn. A `packageManager` field in `package.json` wins over the lockfile. If there is no lockfile and no `packageManager` field, shipcheck uses npm. Python audit uses `pip-audit` and Go uses `govulncheck`. If that tool is not installed, the audit is skipped. The secret scan reads tracked files and uncommitted changes, prints the file and line, and masks the value. `--since <ref>` limits that scan to changes since the ref.

`shipcheck.config.json` in the project, or `--config`, chooses checks, marks some as warnings, and sets timeouts and the audit threshold.

```json
{
  "only": ["build", "test", "audit"],
  "warn": ["lint"],
  "timeoutSec": 120,
  "audit": { "failOn": "high" }
}
```

To try it from this checkout, install the dependencies, run the tests, build, and point the command at one of the examples. The npm package name is `ship-check`, and the command it installs is `shipcheck`. I have not published the package.

```
npm install
npm test
npm run build
node dist/cli.js examples/ready
```

An agent can use the skill at `skills/shipcheck/SKILL.md`, and GitHub workflows can use the composite action in `action.yml`.

## a project that passes

`examples/ready` has a passing test, `tsc --noEmit` on a small TypeScript file, a clean audit, and a readme and license. I ran `node dist/cli.js examples/ready` and got exit 0.

```
path: examples/ready
project: node
package manager: npm

check       status  time     detail
build       pass    135ms
test        pass    178ms
lint        pass    129ms
typecheck   pass    186ms
audit       pass    386ms
secrets     pass    9ms
repo        pass    0ms

ready
```

## a project that is not ready

`examples/broken` has a failing test, a TypeScript error (`const label: string = 3`), minimist 0.0.8, and a placeholder token in `config.js`. Typecheck is `tsc --noEmit`. I ran `node dist/cli.js examples/broken --html broken-report.html` and got exit 2.

```
path: examples/broken
project: node
package manager: npm

check       status  time     detail
build       pass    127ms
test        fail    186ms    exit 1
lint        pass    123ms
typecheck   fail    185ms    exit 1
audit       fail    427ms    1 critical
secrets     fail    10ms     1 finding
repo        pass    0ms

not ready

test
  command: npm test
  hint: a test failed. fix the failing case in the output below, then run the tests again.
  not ok 1 - adds
  location: 'examples/broken/test/fail.test.js:4:1'
  error: '2 == 3'
  expected: 3
  actual: 2

typecheck
  command: npm run typecheck
  hint: the typecheck failed. fix the errors in the output below, then run it again.
  src/app.ts(1,7): error TS2322: Type 'number' is not assignable to type 'string'.

audit
  command: npm audit --json
  hint: a dependency has an advisory at or above the threshold. upgrade or replace the packages listed below.
  minimist  critical

secrets
  command: shipcheck --only secrets
  hint: a token or key was found in the files. remove it from the file and load it from the environment instead.
  config.js:2  github token  ghp_...aa
```

The html report from that run:

![html report for the broken example](docs/report.png)
