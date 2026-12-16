import { describe, expect, it } from "vitest";
import { runCommand } from "../src/exec.js";

describe("runCommand", () => {
  it("keeps a short excerpt from a passing command", async () => {
    const ran = await runCommand("node -e \"console.log('built ok')\"", process.cwd(), 8000);
    expect(ran.exitCode).toBe(0);
    expect(ran.timedOut).toBe(false);
    expect(ran.durationMs).toBeGreaterThan(0);
    expect(ran.excerpt).toContain("built ok");
  });

  it("records a non-zero exit", async () => {
    const ran = await runCommand("node -e \"console.error('expected 1 got 0'); process.exit(3)\"", process.cwd(), 8000);
    expect(ran.exitCode).toBe(3);
    expect(ran.excerpt).toContain("expected 1 got 0");
  });

  it("kills a command that overruns the timeout", async () => {
    const ran = await runCommand("node -e \"setTimeout(() => {}, 20000)\"", process.cwd(), 300);
    expect(ran.timedOut).toBe(true);
    expect(ran.durationMs).toBeLessThan(5000);
  });
});
