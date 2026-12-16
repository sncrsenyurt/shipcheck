import path from "node:path";
import { describe, expect, it } from "vitest";
import { run } from "../src/cli.js";
import { fixture } from "./paths.js";

function capture(argv: string[]) {
  let out = "";
  let err = "";
  const code = run(argv, {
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
  it("prints help and ignores the path", () => {
    const result = capture(["--help", "missing"]);
    expect(result.code).toBe(0);
    expect(result.err).toBe("");
    expect(result.out).toContain("--html");
    expect(result.out).toContain("--only");
    expect(result.out).toContain("--since");
    expect(result.out).toContain("--config");
  });

  it("prints the version", () => {
    const result = capture(["--version"]);
    expect(result.code).toBe(0);
    expect(result.out).toBe("0.1.0\n");
  });

  it("exits 1 on an unknown flag", () => {
    const result = capture(["--dry-run"]);
    expect(result.code).toBe(1);
    expect(result.out).toBe("");
    expect(result.err).toBe("shipcheck: unknown flag: --dry-run\n");
  });

  it("exits 1 when the path is missing or not a directory", () => {
    const missing = capture([fixture("no-such")]);
    const file = capture([path.join(fixture("unknown"), "notes.txt")]);
    expect(missing.code).toBe(1);
    expect(missing.err).toContain("path not found");
    expect(file.code).toBe(1);
    expect(file.err).toContain("not a directory");
  });

  it("exits 1 when --config does not point at a file", () => {
    const result = capture([fixture("node-npm"), "--config", "missing-config.json"]);
    expect(result.code).toBe(1);
    expect(result.err).toBe("shipcheck: config not found: missing-config.json\n");
  });

  it("lists checks for a node project without running them", () => {
    const result = capture([fixture("node-npm"), "--since", "HEAD", "--html", "out.html"]);
    expect(result.code).toBe(0);
    expect(result.out).toContain("project: node");
    expect(result.out).toContain("package manager: npm");
    expect(result.out).toContain("build      npm run build");
    expect(result.out).toContain("since: HEAD");
    expect(result.out).toContain("html: out.html");
    expect(result.out).toContain("would run:\n  build\n  test\n  lint\n  typecheck\n  audit\n  secrets\n  repo\n");
    expect(result.out).not.toContain("running");
  });

  it("prints json for an unknown project", () => {
    const result = capture(["--json", fixture("unknown")]);
    expect(result.code).toBe(0);
    const body = JSON.parse(result.out);
    expect(body.project.kind).toBe("unknown");
    expect(body.project.detail).toContain("no package.json");
    expect(body.run).toEqual(["secrets", "repo"]);
    expect(body.options.json).toBeUndefined();
  });

  it("records a config file that exists and applies --only", () => {
    const config = path.join(fixture("unknown"), "notes.txt");
    const result = capture([fixture("go-lint"), "--config", config, "--only", "lint,audit", "--json"]);
    expect(result.code).toBe(0);
    const body = JSON.parse(result.out);
    expect(body.options.config).toBe(config);
    expect(body.run).toEqual(["lint", "audit"]);
    expect(body.project.commands).toContainEqual({ check: "lint", command: "golangci-lint run" });
  });
});
