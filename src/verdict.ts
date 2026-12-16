import type { CheckName } from "./checks.js";
import type { CheckResult } from "./result.js";

export type VerdictName = "ready" | "ready with warnings" | "not ready";

export function decide(results: CheckResult[]): { verdict: VerdictName; code: 0 | 2 } {
  let warnings = false;
  for (const result of results) {
    if (result.status === "fail") return { verdict: "not ready", code: 2 };
    if (result.status === "warn") warnings = true;
  }
  if (warnings) return { verdict: "ready with warnings", code: 0 };
  return { verdict: "ready", code: 0 };
}

export function applyWarnings(results: CheckResult[], warn: CheckName[]): CheckResult[] {
  const listed = new Set(warn);
  return results.map((result) => {
    if (result.status !== "fail" || !listed.has(result.check)) return result;
    return { ...result, status: "warn" };
  });
}
