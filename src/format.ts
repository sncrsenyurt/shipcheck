import path from "node:path";
import type { ShipReport } from "./run-all.js";
import type { CheckResult } from "./result.js";

export function formatText(report: ShipReport): string {
  const lines: string[] = [];
  lines.push(`path: ${shownRoot(report.project.root)}`);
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
      for (const line of shortenPaths(result.excerpt, report.project.root).split("\n")) lines.push(`  ${line}`);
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

export function formatHtml(report: ShipReport): string {
  const tone = report.verdict === "ready" ? "ready" : report.verdict === "ready with warnings" ? "warnings" : "blocked";
  const rows = report.results
    .map(
      (result) => `<tr>
        <td>${esc(result.check)}</td>
        <td class="${esc(result.status)}">${esc(result.status)}</td>
        <td>${esc(formatDuration(result.durationMs))}</td>
        <td>${esc(result.detail)}</td>
      </tr>`,
    )
    .join("\n");
  const notes = report.results
    .filter((result) => result.status === "fail" || result.status === "warn")
    .map((result) => {
      const command = result.command ? `<p>command: ${esc(result.command)}</p>` : "";
      const hint = result.hint ? `<p>${esc(result.hint)}</p>` : "";
      const excerpt = result.excerpt ? `<pre>${esc(shortenPaths(result.excerpt, report.project.root))}</pre>` : "";
      return `<section><h2>${esc(result.check)}</h2>${command}${hint}${excerpt}</section>`;
    })
    .join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>shipcheck ${esc(report.verdict)}</title>
<style>
body { font: 15px/1.45 ui-sans-serif, system-ui, sans-serif; margin: 32px; color: #222; background: #f4f2ec; }
h1 { font-size: 22px; margin: 0 0 8px; }
.meta { color: #555; margin-bottom: 12px; }
.verdict { display: inline-block; padding: 4px 10px; font-weight: 650; }
.ready { background: #d9efe0; color: #145c32; }
.warnings { background: #f8e7c3; color: #6d4b00; }
.blocked { background: #f4d4d4; color: #8d1d1d; }
table { border-collapse: collapse; width: 100%; background: #fff; margin: 16px 0 20px; }
th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e6e1d6; }
th { font-size: 12px; color: #666; }
.pass { color: #1d6b3a; }
.fail { color: #9d1c1c; }
.warn { color: #8a5a00; }
.skip { color: #666; }
section { background: #fff; padding: 12px 14px; margin: 12px 0; }
pre { white-space: pre-wrap; font: 13px/1.4 ui-monospace, monospace; margin: 8px 0 0; }
</style>
</head>
<body>
<h1>shipcheck</h1>
<p class="meta">${esc(shownRoot(report.project.root))} · ${esc(report.project.kind)} · ${esc(report.project.packageManager ?? "unknown")}</p>
<p class="verdict ${tone}">${esc(report.verdict)}</p>
<table>
<thead><tr><th>check</th><th>status</th><th>time</th><th>detail</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
${notes}
</body>
</html>
`;
}

function shownRoot(root: string): string {
  const relative = path.relative(process.cwd(), root);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return root;
  return relative === "" ? "." : relative;
}

function shortenPaths(text: string, root: string): string {
  const shown = shownRoot(root);
  if (shown === root) return text;
  return text.split(root + path.sep).join(shown === "." ? "" : shown + path.sep);
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
