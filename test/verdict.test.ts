import { describe, expect, it } from "vitest";
import { skipped, type CheckResult } from "../src/result.js";
import { applyWarnings, decide } from "../src/verdict.js";

function item(partial: Partial<CheckResult> & Pick<CheckResult, "check" | "status">): CheckResult {
  return {
    durationMs: 1,
    exitCode: partial.status === "pass" ? 0 : 1,
    command: null,
    excerpt: "",
    hint: null,
    detail: "",
    ...partial,
  };
}

describe("decide", () => {
  it("is ready when nothing failed", () => {
    const outcome = decide([item({ check: "build", status: "pass" }), skipped("lint", "no lint command")]);
    expect(outcome).toEqual({ verdict: "ready", code: 0 });
  });

  it("is ready with warnings when the only problems are warnings", () => {
    const outcome = decide([item({ check: "audit", status: "warn" }), item({ check: "test", status: "pass" })]);
    expect(outcome).toEqual({ verdict: "ready with warnings", code: 0 });
  });

  it("is not ready when a check failed", () => {
    const outcome = decide([item({ check: "test", status: "fail" }), item({ check: "audit", status: "warn" })]);
    expect(outcome).toEqual({ verdict: "not ready", code: 2 });
  });

  it("turns a configured failure into a warning", () => {
    const results = applyWarnings([item({ check: "lint", status: "fail" }), item({ check: "test", status: "fail" })], ["lint"]);
    expect(results.map((result) => result.status)).toEqual(["warn", "fail"]);
    expect(decide(results).verdict).toBe("not ready");
    expect(decide(applyWarnings(results, ["test"])).verdict).toBe("ready with warnings");
  });
});
