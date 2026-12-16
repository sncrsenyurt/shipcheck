import { describe, expect, it } from "vitest";
import { runCommand, usefulExcerpt } from "../src/exec.js";

describe("runCommand", () => {
  it("keeps a short excerpt from a passing command", async () => {
    const ran = await runCommand("node -e \"console.log('built ok')\"", process.cwd(), 8000);
    expect(ran.exitCode).toBe(0);
    expect(ran.timedOut).toBe(false);
    expect(ran.durationMs).toBeGreaterThan(0);
    expect(ran.excerpt).toContain("built ok");
  });

  it("records a non-zero exit", async () => {
    const ran = await runCommand("node -e \"console.error('expected 1 got 0'); process.exit(3)\"", process.cwd(), 8000);
    expect(ran.exitCode).toBe(3);
    expect(ran.excerpt).toContain("expected 1 got 0");
  });

  it("keeps the assertion and the file, and drops the runner dump", () => {
    const raw = `
> broken-example@0.0.0 test
> node --test test/fail.test.js

TAP version 13
# Subtest: adds
not ok 1 - adds
  ---
  duration_ms: 1.2
  type: 'test'
  location: '/work/examples/broken/test/fail.test.js:4:1'
  failureType: 'testCodeFailure'
  error: '2 == 3'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 3
  actual: 2
  operator: '=='
  stack: |-
    TestContext.<anonymous> (/work/examples/broken/test/fail.test.js:5:10)
    at Test.run (node:internal/test_runner/test:1047:25)
  ...
1..1
# tests 1
# fail 1
Node.js v22.24.0
`;
    const excerpt = usefulExcerpt(raw);
    expect(excerpt).toContain("not ok 1 - adds");
    expect(excerpt).toContain("error: '2 == 3'");
    expect(excerpt).toContain("fail.test.js:4:1");
    expect(excerpt).not.toContain("TAP version");
    expect(excerpt).not.toContain("# tests");
    expect(excerpt).not.toContain("Node.js v");
    expect(excerpt).not.toContain("at Test.run");
  });

  it("keeps the tsc diagnostic", () => {
    const raw = `
> broken-example@0.0.0 typecheck
> tsc --noEmit

src/app.ts(1,7): error TS2322: Type 'number' is not assignable to type 'string'.

1 const label: string = 3;
        ~~~~~
`;
    const excerpt = usefulExcerpt(raw);
    expect(excerpt).toBe("src/app.ts(1,7): error TS2322: Type 'number' is not assignable to type 'string'.");
  });

  it("kills a command that overruns the timeout", async () => {
    const ran = await runCommand("node -e \"setTimeout(() => {}, 20000)\"", process.cwd(), 300);
    expect(ran.timedOut).toBe(true);
    expect(ran.durationMs).toBeLessThan(5000);
  });
});
