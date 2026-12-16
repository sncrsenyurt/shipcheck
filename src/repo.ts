import { existsSync } from "node:fs";
import path from "node:path";
import { hintFor } from "./hints.js";
import type { CheckResult } from "./result.js";

const READMES = ["README.md", "README", "README.txt", "readme.md"];
const LICENSES = ["LICENSE", "LICENSE.md", "LICENSE.txt", "COPYING"];

export function runRepo(root: string): CheckResult {
  const missing: string[] = [];
  if (!READMES.some((name) => existsSync(path.join(root, name)))) missing.push("README");
  if (!LICENSES.some((name) => existsSync(path.join(root, name)))) missing.push("LICENSE");
  if (missing.length === 0) {
    return {
      check: "repo",
      status: "pass",
      durationMs: 0,
      exitCode: 0,
      command: "shipcheck --only repo",
      excerpt: "",
      hint: null,
      detail: "",
    };
  }
  return {
    check: "repo",
    status: "fail",
    durationMs: 0,
    exitCode: 1,
    command: "shipcheck --only repo",
    excerpt: missing.map((name) => `missing ${name}`).join("\n"),
    hint: hintFor("repo", false),
    detail: `missing ${missing.join(", ")}`,
  };
}
