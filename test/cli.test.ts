import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { run } from "../src/cli.js";
import { fixture } from "./paths.js";

async function capture(argv: string[]) {
  let out = "";
  let err = "";
  const code = await run(argv, {
    stdout(text) {
      out += text;
    },
    stderr(text) {
      err += text;
    },
  });
  return { code, out, err };
}

describe("run", () => {
  it("prints help and ignores the path", async () => {
    const result = await capture(["--help", "missing"]);
    expect(result.code).toBe(0);
    expect(result.err).toBe("");
    expect(result.out).toContain("--html");
    expect(result.out).toContain("--only");
    expect(result.out).toContain("--since");
    expect(result.out).toContain("--config");
  });

  it("prints the version", async () => {
    const result = await capture(["--version"]);
    expect(result.code).toBe(0);
    expect(result.out).toBe("0.1.0\n");
  });

  it("exits 1 on an unknown flag", async () => {
    const result = await capture(["--dry-run"]);
    expect(result.code).toBe(1);
    expect(result.out).toBe("");
    expect(result.err).toBe("shipcheck: unknown flag: --dry-run\n");
  });

  it("exits 1 when the path is missing or not a directory", async () => {
    const missing = await capture([fixture("no-such")]);
    const file = await capture([path.join(fixture("unknown"), "notes.txt")]);
    expect(missing.code).toBe(1);
    expect(missing.err).toContain("path not found");
    expect(file.code).toBe(1);
    expect(file.err).toContain("not a directory");
  });

  it("exits 1 when --config does not point at a file", async () => {
    const result = await capture([fixture("node-npm"), "--config", "missing-config.json"]);
    expect(result.code).toBe(1);
    expect(result.err).toBe("shipcheck: config not found: missing-config.json\n");
  });

  it("prints a table and exits 0 when the selected checks pass", async () => {
    const result = await capture([fixture("run-ok"), "--only", "build"]);
    expect(result.code).toBe(0);
    expect(result.out).toContain("project: node");
    expect(result.out).toContain("build       pass");
    expect(result.out).toContain("\nready\n");
  });

  it("exits 2 and records the failing command as json", async () => {
    const result = await capture([fixture("run-fail"), "--only", "test", "--json"]);
    expect(result.code).toBe(2);
    const body = JSON.parse(result.out);
    expect(body.verdict).toBe("not ready");
    expect(body.exitCode).toBe(2);
    const test = body.checks.find((item: { check: string }) => item.check === "test");
    expect(test.status).toBe("fail");
    expect(test.command).toBe("npm test");
    expect(test.hint).toContain("test");
    expect(test.excerpt).toContain("expected 1 got 0");
  });

  it("writes the html report next to the console table", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "shipcheck-html-"));
    const html = path.join(dir, "nested", "report.html");
    const result = await capture([fixture("unknown"), "--only", "repo", "--html", html]);
    expect(result.code).toBe(2);
    expect(result.out).toContain("not ready");
    const page = readFileSync(html, "utf8");
    expect(page).toContain("<style>");
    expect(page).toContain("missing README");
    expect(page).not.toContain("https://");
  });
});
