import { describe, expect, it } from "vitest";
import { parseArgs } from "../src/args.js";

describe("parseArgs", () => {
  it("defaults the path to the current directory", () => {
    const parsed = parseArgs([]);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.args.path).toBe(".");
    expect(parsed.args.json).toBe(false);
    expect(parsed.args.help).toBe(false);
    expect(parsed.args.version).toBe(false);
  });

  it("takes one positional path", () => {
    const parsed = parseArgs(["apps/web"]);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.args.path).toBe("apps/web");
  });

  it("rejects a second path", () => {
    const parsed = parseArgs(["apps/web", "other"]);
    expect(parsed).toEqual({ ok: false, error: "only one path expected" });
  });

  it("accepts a path before or after flags", () => {
    const before = parseArgs(["apps/web", "--json"]);
    const after = parseArgs(["--json", "apps/web"]);
    expect(before.ok && before.args.path).toBe("apps/web");
    expect(after.ok && after.args.json).toBe(true);
    expect(after.ok && after.args.path).toBe("apps/web");
  });

  it("reads --html, --since, and --config with a space or an equals sign", () => {
    const spaced = parseArgs(["--html", "out/report.html", "--since", "HEAD~3", "--config", "shipcheck.json"]);
    const eq = parseArgs(["--html=out/report.html", "--since=HEAD", "--config=shipcheck.json"]);
    expect(spaced.ok).toBe(true);
    expect(eq.ok).toBe(true);
    if (!spaced.ok || !eq.ok) return;
    expect(spaced.args.html).toBe("out/report.html");
    expect(spaced.args.since).toBe("HEAD~3");
    expect(spaced.args.config).toBe("shipcheck.json");
    expect(eq.args.html).toBe("out/report.html");
  });

  it("rejects a missing value", () => {
    expect(parseArgs(["--html"])).toEqual({ ok: false, error: "--html needs a value" });
    expect(parseArgs(["--since"])).toEqual({ ok: false, error: "--since needs a value" });
    expect(parseArgs(["--config", "--json"])).toEqual({ ok: false, error: "--config needs a value" });
    expect(parseArgs(["--only"])).toEqual({ ok: false, error: "--only needs a value" });
    expect(parseArgs(["--skip="])).toEqual({ ok: false, error: "--skip needs a value" });
    expect(parseArgs(["--only", ","])).toEqual({ ok: false, error: "--only needs a value" });
  });

  it("parses --only and --skip lists and merges repeats", () => {
    const parsed = parseArgs(["--only", "build, test", "--only=audit", "--skip", "secrets,repo"]);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.args.only).toEqual(["build", "test", "audit"]);
    expect(parsed.args.skip).toEqual(["secrets", "repo"]);
  });

  it("drops a repeated check name", () => {
    const parsed = parseArgs(["--skip", "repo,repo", "--skip", "repo"]);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.args.skip).toEqual(["repo"]);
  });

  it("rejects an unknown check name", () => {
    expect(parseArgs(["--only", "build,deploy"])).toEqual({ ok: false, error: "unknown check: deploy" });
    expect(parseArgs(["--skip", "Build"])).toEqual({ ok: false, error: "unknown check: Build" });
  });

  it("sets help, version, and json", () => {
    const parsed = parseArgs(["--help", "--version", "--json"]);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.args.help).toBe(true);
    expect(parsed.args.version).toBe(true);
    expect(parsed.args.json).toBe(true);
  });

  it("rejects values on boolean flags", () => {
    expect(parseArgs(["--json=true"])).toEqual({ ok: false, error: "--json does not take a value" });
    expect(parseArgs(["--help=1"])).toEqual({ ok: false, error: "--help does not take a value" });
  });

  it("rejects unknown flags", () => {
    expect(parseArgs(["--verbose"])).toEqual({ ok: false, error: "unknown flag: --verbose" });
    expect(parseArgs(["-h"])).toEqual({ ok: false, error: "unknown flag: -h" });
    expect(parseArgs(["--html=out", "--nope"])).toEqual({ ok: false, error: "unknown flag: --nope" });
  });

  it("treats tokens after -- as paths", () => {
    const parsed = parseArgs(["--", "--json"]);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.args.path).toBe("--json");
    expect(parsed.args.json).toBe(false);
  });
});
