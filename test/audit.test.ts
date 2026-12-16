import { describe, expect, it } from "vitest";
import { formatCounts, judgeAudit, parseAuditCounts, runAudit, summarizeAudit } from "../src/audit.js";
import { detectProject } from "../src/detect.js";
import { fixture } from "./paths.js";

const npmJson = JSON.stringify({
  metadata: {
    vulnerabilities: { info: 0, low: 1, moderate: 2, high: 0, critical: 1, total: 4 },
  },
});

const yarnLines = [
  JSON.stringify({ type: "auditAdvisory", data: { advisory: { severity: "low", module_name: "leftpad" } } }),
  JSON.stringify({ type: "auditAdvisory", data: { advisory: { severity: "high", module_name: "minimist" } } }),
].join("\n");

describe("audit", () => {
  it("reads npm and yarn advisory counts", () => {
    expect(parseAuditCounts(npmJson)).toEqual({ low: 1, moderate: 2, high: 0, critical: 1 });
    expect(parseAuditCounts(yarnLines)).toEqual({ low: 1, moderate: 0, high: 1, critical: 0 });
    expect(formatCounts(parseAuditCounts(npmJson))).toBe("1 critical, 2 moderate, 1 low");
    const named = JSON.stringify({
      vulnerabilities: { minimist: { severity: "critical" } },
    });
    expect(summarizeAudit(named)).toBe("minimist  critical");
    expect(summarizeAudit(yarnLines)).toBe("leftpad  low\nminimist  high");
  });

  it("fails at the threshold and warns below it", () => {
    const counts = parseAuditCounts(npmJson);
    expect(judgeAudit(counts, "moderate")).toBe("fail");
    expect(judgeAudit({ low: 3, moderate: 0, high: 0, critical: 0 }, "high")).toBe("warn");
    expect(judgeAudit({ low: 0, moderate: 0, high: 0, critical: 0 }, "low")).toBe("pass");
  });

  it("skips when the audit tool is not installed", async () => {
    const python = await runAudit(detectProject(fixture("python-requirements")), 5000);
    const go = await runAudit(detectProject(fixture("go-app")), 5000);
    expect(python.status).toBe("skip");
    expect(python.detail).toBe("pip-audit is not installed");
    expect(go.status).toBe("skip");
    expect(go.detail).toBe("govulncheck is not installed");
  });
});
