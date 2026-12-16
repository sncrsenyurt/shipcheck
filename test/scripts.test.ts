import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { detectProject } from "../src/detect.js";
import { runScriptCheck, runScriptChecks } from "../src/scripts.js";
import { fixture } from "./paths.js";

function goAvailable(): boolean {
  try {
    execFileSync("go", ["version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("runScriptChecks", () => {
  it("runs the node scripts and keeps the exit status", async () => {
    const project = detectProject(fixture("run-ok"));
    const results = await runScriptChecks(project, 15000);
    expect(results.map((item) => [item.check, item.status, item.exitCode])).toEqual([
      ["build", "pass", 0],
      ["test", "pass", 0],
      ["lint", "pass", 0],
      ["typecheck", "pass", 0],
    ]);
    const test = results[1];
    expect(test.command).toBe("npm test");
    expect(test.excerpt).toContain("tests passed");
    expect(test.durationMs).toBeGreaterThan(0);
    expect(test.hint).toBeNull();
  });

  it("records a failing test excerpt and a hint", async () => {
    const project = detectProject(fixture("run-fail"));
    const results = await runScriptChecks(project, 15000);
    const test = results.find((item) => item.check === "test");
    const lint = results.find((item) => item.check === "lint");
    expect(test?.status).toBe("fail");
    expect(test?.exitCode).toBe(1);
    expect(test?.detail).toBe("exit 1");
    expect(test?.excerpt).toContain("expected 1 got 0");
    expect(test?.hint).toContain("test");
    expect(test?.command).toBe("npm test");
    expect(lint?.status).toBe("skip");
    expect(lint?.detail).toBe("no lint command");
  });

  it.skipIf(!goAvailable())("runs go build and go test", async () => {
    const previousProxy = process.env.GOPROXY;
    const previousSum = process.env.GOSUMDB;
    process.env.GOPROXY = "off";
    process.env.GOSUMDB = "off";
    try {
      const project = detectProject(fixture("run-go"));
      const build = await runScriptCheck(project, "build", 90000);
      const test = await runScriptCheck(project, "test", 90000);
      expect(build.status).toBe("pass");
      expect(build.command).toBe("go build ./...");
      expect(test.status).toBe("pass");
      expect(test.command).toBe("go test ./...");
    } finally {
      if (previousProxy === undefined) delete process.env.GOPROXY;
      else process.env.GOPROXY = previousProxy;
      if (previousSum === undefined) delete process.env.GOSUMDB;
      else process.env.GOSUMDB = previousSum;
    }
  }, 180_000);
});
