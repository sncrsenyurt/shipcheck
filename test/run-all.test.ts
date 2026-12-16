import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runProject } from "../src/run-all.js";
import { fixture } from "./paths.js";

function gitRepo(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "shipcheck-run-"));
  execFileSync("git", ["init"], { cwd: dir, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "test"], { cwd: dir });
  return dir;
}

describe("runProject", () => {
  it("fails a project whose test command exits non-zero", async () => {
    const ran = await runProject(fixture("run-fail"), { only: ["test"] });
    expect(ran.ok).toBe(true);
    if (!ran.ok) return;
    expect(ran.report.verdict).toBe("not ready");
    expect(ran.report.code).toBe(2);
    expect(ran.report.results.find((item) => item.check === "test")?.status).toBe("fail");
    expect(ran.report.results.find((item) => item.check === "lint")?.status).toBe("skip");
  });

  it("treats a warned check as ready with warnings", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "shipcheck-warn-"));
    writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "warn-me", scripts: { test: "node -e \"process.exit(1)\"" } }),
    );
    writeFileSync(path.join(dir, "package-lock.json"), JSON.stringify({ name: "warn-me", lockfileVersion: 3, packages: {} }));
    writeFileSync(path.join(dir, "shipcheck.config.json"), JSON.stringify({ only: ["test"], warn: ["test"] }));
    const ran = await runProject(dir);
    expect(ran.ok).toBe(true);
    if (!ran.ok) return;
    expect(ran.report.configFile).toContain("shipcheck.config.json");
    expect(ran.report.verdict).toBe("ready with warnings");
    expect(ran.report.code).toBe(0);
    expect(ran.report.results.find((item) => item.check === "test")?.status).toBe("warn");
  });

  it("uses --since to ignore an unchanged secret", async () => {
    const dir = gitRepo();
    writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "since" }));
    writeFileSync(path.join(dir, "old.js"), "const token = \"ghp_EXAMPLEEXAMPLEEXAMPLEEXAMPLEaaaa\";\n");
    execFileSync("git", ["add", "package.json", "old.js"], { cwd: dir });
    execFileSync("git", ["-c", "commit.gpgsign=false", "commit", "-m", "save"], { cwd: dir, stdio: "ignore" });
    writeFileSync(path.join(dir, "new.js"), "const key = \"AKIAIOSFODNN7EXAMPLE\";\n");
    const since = await runProject(dir, { only: ["secrets"], since: "HEAD" });
    const all = await runProject(dir, { only: ["secrets"] });
    expect(since.ok).toBe(true);
    expect(all.ok).toBe(true);
    if (!since.ok || !all.ok) return;
    expect(since.report.results.find((item) => item.check === "secrets")?.excerpt).toContain("new.js");
    expect(since.report.results.find((item) => item.check === "secrets")?.excerpt).not.toContain("old.js");
    expect(all.report.results.find((item) => item.check === "secrets")?.detail).toBe("2 findings");
    expect(since.report.code).toBe(2);
  });

  it("returns a command error for a bad config or a bad ref", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "shipcheck-bad-"));
    writeFileSync(path.join(dir, "shipcheck.config.json"), "{");
    const badConfig = await runProject(dir);
    expect(badConfig.ok).toBe(false);
    const badRef = await runProject(fixture("run-ok"), { only: ["secrets"], since: "not-a-real-ref" });
    expect(badRef.ok).toBe(false);
  });
});
