import type { CheckName } from "./checks.js";
import { CHECK_NAMES } from "./checks.js";
import { configForProject, timeoutMs, type ShipConfig } from "./config.js";
import { detectProject, type Project } from "./detect.js";
import { planChecks } from "./plan.js";
import { runRepo } from "./repo.js";
import { skipped, type CheckResult } from "./result.js";
import { runAudit } from "./audit.js";
import { runScriptCheck } from "./scripts.js";
import { listProjectFiles, runSecrets } from "./secrets.js";
import { applyWarnings, decide, type VerdictName } from "./verdict.js";

export type ShipReport = {
  project: Project;
  configFile: string | null;
  results: CheckResult[];
  verdict: VerdictName;
  code: 0 | 2;
};

export type RunOptions = {
  only?: CheckName[];
  skip?: CheckName[];
  since?: string;
  config?: string;
};

export async function runProject(
  root: string,
  options: RunOptions = {},
): Promise<{ ok: true; report: ShipReport } | { ok: false; error: string }> {
  const loaded = configForProject(root, options.config);
  if (!loaded.ok) return loaded;

  const project = detectProject(root);
  if (options.since) {
    const probe = listProjectFiles(project.root, options.since);
    if (probe.error) return { ok: false, error: probe.error };
  }

  const config = loaded.config;
  const only = options.only ?? config.only ?? undefined;
  const skip = unique([...(config.skip ?? []), ...(options.skip ?? [])]);
  const plan = planChecks(project, only, skip.length > 0 ? skip : undefined);
  const skipReason = new Map(plan.skip.map((item) => [item.check, item.reason]));

  const results: CheckResult[] = [];
  for (const check of CHECK_NAMES) {
    if (!plan.run.includes(check)) {
      results.push(skipped(check, skipReason.get(check) ?? "skipped"));
      continue;
    }
    results.push(await runOne(project, check, config, options.since));
  }

  const warned = applyWarnings(results, config.warn);
  const outcome = decide(warned);
  return {
    ok: true,
    report: {
      project,
      configFile: loaded.file,
      results: warned,
      verdict: outcome.verdict,
      code: outcome.code,
    },
  };
}

async function runOne(project: Project, check: CheckName, config: ShipConfig, since?: string): Promise<CheckResult> {
  const limit = timeoutMs(config, check);
  if (check === "build" || check === "test" || check === "lint" || check === "typecheck") {
    return runScriptCheck(project, check, limit);
  }
  if (check === "audit") return runAudit(project, limit, config.auditFailOn);
  if (check === "secrets") return runSecrets(project.root, since);
  return runRepo(project.root);
}

function unique(checks: CheckName[]): CheckName[] {
  const seen = new Set<CheckName>();
  const out: CheckName[] = [];
  for (const check of checks) {
    if (seen.has(check)) continue;
    seen.add(check);
    out.push(check);
  }
  return out;
}
