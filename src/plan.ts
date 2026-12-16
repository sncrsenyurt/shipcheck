import { CHECK_NAMES, type CheckName } from "./checks.js";
import type { CommandCheck, Project } from "./detect.js";

export type Skip = {
  check: CheckName;
  reason: string;
};

export type Plan = {
  run: CheckName[];
  skip: Skip[];
};

export function planChecks(project: Project, only?: CheckName[], skip?: CheckName[]): Plan {
  const present = new Set(project.commands.map((item) => item.check));
  const run: CheckName[] = [];
  const skipped: Skip[] = [];

  for (const check of CHECK_NAMES) {
    if (only && !only.includes(check)) {
      skipped.push({ check, reason: "not selected" });
      continue;
    }
    if (skip && skip.includes(check)) {
      skipped.push({ check, reason: "skipped" });
      continue;
    }
    if (needsCommand(check) && !present.has(check)) {
      skipped.push({ check, reason: `no ${check} command` });
      continue;
    }
    if (check === "audit" && !project.packageManager) {
      skipped.push({ check, reason: "no package manager" });
      continue;
    }
    run.push(check);
  }

  return { run, skip: skipped };
}

function needsCommand(check: CheckName): check is CommandCheck {
  return check === "build" || check === "test" || check === "lint" || check === "typecheck";
}
