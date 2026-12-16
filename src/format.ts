import type { ShipReport } from "./run-all.js";
import type { CheckResult } from "./result.js";

export function formatText(report: ShipReport): string {
  const lines: string[] = [];
  lines.push(`path: ${report.project.root}`);
  lines.push(`project: ${report.project.kind}`);
  lines.push(`package manager: ${report.project.packageManager ?? "unknown"}`);
  if (report.project.detail) lines.push(report.project.detail);
  lines.push("");
  lines.push(`${"check".padEnd(12)}${"status".padEnd(8)}${"time".padEnd(9)}detail`);
  for (const result of report.results) {
    lines.push(
      `${result.check.padEnd(12)}${result.status.padEnd(8)}${formatDuration(result.durationMs).padEnd(9)}${result.detail}`,
    );
  }
  lines.push("");
  lines.push(report.verdict);
  for (const result of report.results) {
    if (result.status !== "fail" && result.status !== "warn") continue;
    lines.push("");
    lines.push(result.check);
    if (result.command) lines.push(`  command: ${result.command}`);
    if (result.hint) lines.push(`  hint: ${result.hint}`);
    if (result.excerpt) {
      for (const line of result.excerpt.split("\n")) lines.push(`  ${line}`);
    }
  }
  lines.push("");
  return lines.join("\n");
}

export function formatJson(report: ShipReport): string {
  const body = {
    path: report.project.root,
    project: {
      kind: report.project.kind,
      packageManager: report.project.packageManager,
      detail: report.project.detail,
    },
    verdict: report.verdict,
    exitCode: report.code,
    checks: report.results.map(jsonCheck),
  };
  return `${JSON.stringify(body, null, 2)}\n`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function jsonCheck(result: CheckResult) {
  return {
    check: result.check,
    status: result.status,
    durationMs: result.durationMs,
    exitCode: result.exitCode,
    command: result.command,
    detail: result.detail,
    excerpt: result.excerpt,
    hint: result.hint,
  };
}
