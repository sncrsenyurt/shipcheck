import { describe, expect, it } from "vitest";
import { detectProject } from "../src/detect.js";
import { planChecks } from "../src/plan.js";
import { fixture } from "./paths.js";

describe("planChecks", () => {
  it("lists every check when the node scripts are all present", () => {
    const plan = planChecks(detectProject(fixture("node-npm")));
    expect(plan.run).toEqual(["build", "test", "lint", "typecheck", "audit", "secrets", "repo"]);
    expect(plan.skip).toEqual([]);
  });

  it("skips script checks that have no command", () => {
    const plan = planChecks(detectProject(fixture("node-pnpm")));
    expect(plan.run).toEqual(["test", "audit", "secrets", "repo"]);
    expect(plan.skip).toEqual([
      { check: "build", reason: "no build command" },
      { check: "lint", reason: "no lint command" },
      { check: "typecheck", reason: "no typecheck command" },
    ]);
  });

  it("keeps secrets and repo for an unknown project", () => {
    const plan = planChecks(detectProject(fixture("unknown")));
    expect(plan.run).toEqual(["secrets", "repo"]);
    expect(plan.skip.map((item) => item.check)).toEqual(["build", "test", "lint", "typecheck", "audit"]);
    expect(plan.skip.find((item) => item.check === "audit")?.reason).toBe("no package manager");
  });

  it("lets --skip remove a check that would otherwise run", () => {
    const plan = planChecks(detectProject(fixture("node-npm")), undefined, ["secrets", "repo"]);
    expect(plan.run).toEqual(["build", "test", "lint", "typecheck", "audit"]);
    expect(plan.skip).toEqual([
      { check: "secrets", reason: "skipped" },
      { check: "repo", reason: "skipped" },
    ]);
  });

  it("limits the list with --only and still drops a missing command", () => {
    const plan = planChecks(detectProject(fixture("go-app")), ["lint", "secrets"]);
    expect(plan.run).toEqual(["secrets"]);
    expect(plan.skip).toContainEqual({ check: "lint", reason: "no lint command" });
    expect(plan.skip).toContainEqual({ check: "build", reason: "not selected" });
  });

  it("lets --skip win when a check is in both lists", () => {
    const plan = planChecks(detectProject(fixture("node-npm")), ["build", "test"], ["build"]);
    expect(plan.run).toEqual(["test"]);
    expect(plan.skip).toContainEqual({ check: "build", reason: "skipped" });
  });
});
