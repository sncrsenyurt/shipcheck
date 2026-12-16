import { describe, expect, it } from "vitest";
import { formatHtml, formatJson, formatText } from "../src/format.js";
import type { CheckResult } from "../src/result.js";
import type { ShipReport } from "../src/run-all.js";

function report(results: CheckResult[], verdict: ShipReport["verdict"], code: 0 | 2): ShipReport {
  return {
    project: {
      kind: "node",
      root: "/work/app",
      packageManager: "npm",
      commands: [],
      detail: null,
    },
    configFile: null,
    results,
    verdict,
    code,
  };
}

function check(partial: Partial<CheckResult> & Pick<CheckResult, "check" | "status">): CheckResult {
  return {
    durationMs: 400,
    exitCode: partial.status === "pass" ? 0 : 1,
    command: "npm test",
    excerpt: "",
    hint: null,
    detail: "",
    ...partial,
  };
}

describe("formatText", () => {
  it("prints a table with status, time, and the verdict", () => {
    const text = formatText(
      report(
        [
          check({ check: "build", status: "pass", durationMs: 120, command: "npm run build", detail: "" }),
          check({
            check: "test",
            status: "fail",
            durationMs: 1400,
            detail: "exit 1",
            excerpt: "expected 1 got 0",
            hint: "a test failed. run the test command and fix the failing case.",
          }),
        ],
        "not ready",
        2,
      ),
    );
    expect(text).toContain("check       status  time     detail");
    expect(text).toContain("build       pass    120ms");
    expect(text).toContain("test        fail    1.4s     exit 1");
    expect(text).toContain("not ready");
    expect(text).toContain("command: npm test");
    expect(text).toContain("hint: a test failed");
    expect(text).toContain("expected 1 got 0");
  });
});

describe("formatJson", () => {
  it("records the verdict and the command to reproduce", () => {
    const body = JSON.parse(
      formatJson(
        report(
          [check({ check: "test", status: "fail", detail: "exit 1", hint: "fix the test", excerpt: "nope" })],
          "not ready",
          2,
        ),
      ),
    );
    expect(body.verdict).toBe("not ready");
    expect(body.exitCode).toBe(2);
    expect(body.checks[0].command).toBe("npm test");
    expect(body.checks[0].hint).toBe("fix the test");
    expect(body.project.packageManager).toBe("npm");
  });
});

describe("formatHtml", () => {
  it("escapes text and stays self contained", () => {
    const html = formatHtml(
      report(
        [
          check({
            check: "test",
            status: "fail",
            detail: "exit 1",
            excerpt: "<script>alert(1)</script>",
            hint: "fix & rerun",
          }),
        ],
        "not ready",
        2,
      ),
    );
    expect(html).toContain("<style>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("fix &amp; rerun");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("http://");
    expect(html).not.toContain("https://");
    expect(html).toContain("command: npm test");
    expect(html).toContain("not ready");
  });
});
