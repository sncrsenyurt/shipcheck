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

`examples/ready` has a passing test, a clean audit, and a readme and license. I ran `node dist/cli.js examples/ready` and got exit 0.

```
path: /workspace/examples/ready
project: node
package manager: npm

check       status  time     detail
build       pass    120ms
test        pass    170ms
lint        pass    117ms
typecheck   pass    113ms
audit       pass    253ms
secrets     pass    8ms
repo        pass    0ms

ready
```

## a project that is not ready

`examples/broken` has a failing test, a syntax error, minimist 0.0.8, and a placeholder token in `config.js`. I ran `node dist/cli.js examples/broken` and got exit 2.

```
path: /workspace/examples/broken
project: node
package manager: npm

check       status  time     detail
build       pass    120ms
test        fail    177ms    exit 1
lint        pass    116ms
typecheck   fail    115ms    exit 1
audit       fail    385ms    1 critical
secrets     fail    9ms      1 finding
repo        pass    0ms

not ready

test
  command: npm test
  hint: a test failed. run the test command and fix the failing case.
    location: '/workspace/examples/broken/test/fail.test.js:4:1'
    failureType: 'testCodeFailure'
    error: '2 == 3'
    code: 'ERR_ASSERTION'
    name: 'AssertionError'
    expected: 3
    actual: 2
    operator: '=='
    stack: |-
      TestContext.<anonymous> (/workspace/examples/broken/test/fail.test.js:5:10)
      Test.runInAsyncScope (node:async_hooks:214:14)
      Test.run (node:internal/test_runner/test:1047:25)
      Test.start (node:internal/test_runner/test:944:17)
      startSubtestAfterBootstrap (node:internal/test_runner/harness:296:17)
    ...
  1..1
  # tests 1
  # suites 0
  # pass 0
  # fail 1
  # cancelled 0
  # skipped 0
  # todo 0
  # duration_ms 51.591601

typecheck
  command: npm run typecheck
  hint: the typecheck failed. run the command and fix the reported errors.
  > broken-example@0.0.0 typecheck
  > node --check src/app.js

  /workspace/examples/broken/src/app.js:2



  SyntaxError: Unexpected end of input
      at wrapSafe (node:internal/modules/cjs/loader:1713:18)
      at checkSyntax (node:internal/main/check_syntax:78:3)

  Node.js v22.24.0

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
