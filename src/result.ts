import type { CheckName } from "./checks.js";

export type CheckStatus = "pass" | "fail" | "warn" | "skip";

export type CheckResult = {
  check: CheckName;
  status: CheckStatus;
  durationMs: number;
  exitCode: number | null;
  command: string | null;
  excerpt: string;
  hint: string | null;
  detail: string;
};

export function skipped(check: CheckName, detail: string): CheckResult {
  return {
    check,
    status: "skip",
    durationMs: 0,
    exitCode: null,
    command: null,
    excerpt: "",
    hint: null,
    detail,
  };
}
