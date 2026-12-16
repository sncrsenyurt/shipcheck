import { execFileSync } from "node:child_process";
import type { PackageManager, Project } from "./detect.js";
import { runCommand } from "./exec.js";
import { hintFor } from "./hints.js";
import { skipped, type CheckResult } from "./result.js";
import { maskText } from "./secrets.js";

export type Severity = "low" | "moderate" | "high" | "critical";

const RANK: Record<Severity, number> = {
  low: 1,
  moderate: 2,
  high: 3,
  critical: 4,
};

export type AuditCounts = Record<Severity, number>;

export function emptyCounts(): AuditCounts {
  return { low: 0, moderate: 0, high: 0, critical: 0 };
}

export function auditTool(manager: PackageManager): { bin: string; command: string } | null {
  switch (manager) {
    case "npm":
      return { bin: "npm", command: "npm audit --json" };
    case "pnpm":
      return { bin: "pnpm", command: "pnpm audit --json" };
    case "yarn":
      return { bin: "yarn", command: "yarn audit --json" };
    case "pip":
    case "poetry":
    case "uv":
      return { bin: "pip-audit", command: "pip-audit --progress-spinner off" };
    case "go":
      return { bin: "govulncheck", command: "govulncheck ./..." };
    default:
      return null;
  }
}

export function hasBin(name: string): boolean {
  try {
    execFileSync("which", [name], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function parseAuditCounts(raw: string): AuditCounts {
  const counts = emptyCounts();
  const text = raw.trim();
  if (!text) return counts;

  const whole = parseObject(text);
  if (whole && takeCounts(counts, whole)) return counts;

  for (const line of text.split("\n")) {
    const obj = parseObject(line.trim());
    if (!obj) continue;
    const data = obj.data;
    if (!data || typeof data !== "object") continue;
    const advisory = (data as { advisory?: { severity?: string } }).advisory;
    const severity = advisory?.severity?.toLowerCase();
    if (severity && severity in counts) counts[severity as Severity] += 1;
  }
  return counts;
}

export function judgeAudit(counts: AuditCounts, failOn: Severity): "pass" | "warn" | "fail" {
  const floor = RANK[failOn];
  let below = false;
  let hit = false;
  for (const key of Object.keys(counts) as Severity[]) {
    if (counts[key] <= 0) continue;
    if (RANK[key] >= floor) hit = true;
    else below = true;
  }
  if (hit) return "fail";
  if (below) return "warn";
  return "pass";
}

export function formatCounts(counts: AuditCounts): string {
  const parts: string[] = [];
  for (const key of ["critical", "high", "moderate", "low"] as Severity[]) {
    if (counts[key] > 0) parts.push(`${counts[key]} ${key}`);
  }
  return parts.join(", ");
}

export async function runAudit(project: Project, timeoutMs: number, failOn: Severity = "moderate"): Promise<CheckResult> {
  if (!project.packageManager) return skipped("audit", "no package manager");
  const tool = auditTool(project.packageManager);
  if (!tool) return skipped("audit", "no audit tool for this project");
  if (!hasBin(tool.bin)) return skipped("audit", `${tool.bin} is not installed`);

  const ran = await runCommand(tool.command, project.root, timeoutMs);
  const excerpt = maskText(ran.excerpt);
  if (ran.timedOut) {
    return {
      check: "audit",
      status: "fail",
      durationMs: ran.durationMs,
      exitCode: ran.exitCode,
      command: tool.command,
      excerpt,
      hint: hintFor("audit", true),
      detail: "timed out",
    };
  }

  const counts = parseAuditCounts(ran.output);
  const summary = summarizeAudit(ran.output);
  const shown = maskText(summary || excerpt);
  const total = counts.low + counts.moderate + counts.high + counts.critical;
  if (total === 0 && ran.exitCode !== 0) {
    return {
      check: "audit",
      status: "fail",
      durationMs: ran.durationMs,
      exitCode: ran.exitCode,
      command: tool.command,
      excerpt: shown,
      hint: hintFor("audit", false),
      detail: ran.exitCode === null ? "could not run" : `exit ${ran.exitCode}`,
    };
  }

  const judged = total === 0 ? "pass" : judgeAudit(counts, failOn);
  return {
    check: "audit",
    status: judged,
    durationMs: ran.durationMs,
    exitCode: ran.exitCode,
    command: tool.command,
    excerpt: judged === "pass" ? "" : shown,
    hint: judged === "pass" ? null : hintFor("audit", false),
    detail: judged === "pass" ? "" : formatCounts(counts),
  };
}

export function summarizeAudit(raw: string): string {
  const lines: string[] = [];
  const whole = parseObject(raw.trim());
  if (whole) {
    const vulns = whole.vulnerabilities;
    if (vulns && typeof vulns === "object" && !Array.isArray(vulns)) {
      for (const [name, info] of Object.entries(vulns)) {
        if (!info || typeof info !== "object") continue;
        const severity = (info as { severity?: string }).severity;
        if (!severity) continue;
        lines.push(`${name}  ${severity}`);
      }
    }
  }
  if (lines.length > 0) return lines.slice(0, 12).join("\n");
  for (const line of raw.split("\n")) {
    const obj = parseObject(line.trim());
    const advisory = (obj?.data as { advisory?: { module_name?: string; severity?: string } } | undefined)?.advisory;
    if (advisory?.module_name && advisory.severity) lines.push(`${advisory.module_name}  ${advisory.severity}`);
  }
  return lines.slice(0, 12).join("\n");
}

function parseObject(text: string): Record<string, unknown> | null {
  if (!text.startsWith("{")) return null;
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function takeCounts(counts: AuditCounts, obj: Record<string, unknown>): boolean {
  const metadata = obj.metadata;
  if (metadata && typeof metadata === "object") {
    const vulns = (metadata as { vulnerabilities?: Record<string, unknown> }).vulnerabilities;
    if (vulns) {
      for (const key of Object.keys(counts) as Severity[]) {
        const value = vulns[key];
        if (typeof value === "number") counts[key] = value;
      }
      return true;
    }
  }
  const advisories = obj.advisories;
  if (advisories && typeof advisories === "object") {
    const list = Array.isArray(advisories) ? advisories : Object.values(advisories);
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const severity = String((item as { severity?: string }).severity || "").toLowerCase();
      if (severity in counts) counts[severity as Severity] += 1;
    }
    return true;
  }
  return false;
}
