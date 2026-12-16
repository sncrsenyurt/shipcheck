import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";

describe("parseConfig", () => {
  it("reads checks, warnings, timeouts, and the audit threshold", () => {
    const parsed = parseConfig(
      JSON.stringify({
        only: ["build", "test"],
        skip: ["lint"],
        warn: ["audit"],
        timeoutSec: 30,
        timeouts: { test: 90 },
        audit: { failOn: "high" },
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.config.only).toEqual(["build", "test"]);
    expect(parsed.config.skip).toEqual(["lint"]);
    expect(parsed.config.warn).toEqual(["audit"]);
    expect(parsed.config.timeoutSec).toBe(30);
    expect(parsed.config.timeouts.test).toBe(90);
    expect(parsed.config.auditFailOn).toBe("high");
  });

  it("rejects bad json, unknown checks, and a bad threshold", () => {
    expect(parseConfig("{")).toEqual({ ok: false, error: "config is not valid json" });
    expect(parseConfig(JSON.stringify({ only: ["deploy"] })).ok).toBe(false);
    expect(parseConfig(JSON.stringify({ audit: { failOn: "huge" } })).ok).toBe(false);
    expect(parseConfig(JSON.stringify({ timeoutSec: 0 })).ok).toBe(false);
  });
});
