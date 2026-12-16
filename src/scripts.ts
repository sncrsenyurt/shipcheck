import type { CommandCheck, Project } from "./detect.js";
import { runCommand } from "./exec.js";
import { hintFor } from "./hints.js";
import { skipped, type CheckResult } from "./result.js";
import { maskText } from "./secrets.js";

const SCRIPT_CHECKS: CommandCheck[] = ["build", "test", "lint", "typecheck"];

export async function runScriptChecks(project: Project, timeoutMs: number): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  for (const check of SCRIPT_CHECKS) {
    results.push(await runScriptCheck(project, check, timeoutMs));
  }
  return results;
}

export async function runScriptCheck(project: Project, check: CommandCheck, timeoutMs: number): Promise<CheckResult> {
  const found = project.commands.find((item) => item.check === check);
  if (!found) return skipped(check, `no ${check} command`);

  const ran = await runCommand(found.command, project.root, timeoutMs);
  const excerpt = maskText(ran.excerpt);
  if (ran.timedOut) {
    return {
      check,
      status: "fail",
      durationMs: ran.durationMs,
      exitCode: ran.exitCode,
      command: found.command,
      excerpt,
      hint: hintFor(check, true),
      detail: "timed out",
    };
  }
  if (ran.exitCode === 0) {
    return {
      check,
      status: "pass",
      durationMs: ran.durationMs,
      exitCode: 0,
      command: found.command,
      excerpt,
      hint: null,
      detail: "",
    };
  }
  const exitCode = ran.exitCode;
  return {
    check,
    status: "fail",
    durationMs: ran.durationMs,
    exitCode,
    command: found.command,
    excerpt,
    hint: hintFor(check, false),
    detail: exitCode === null ? "could not run" : `exit ${exitCode}`,
  };
}
