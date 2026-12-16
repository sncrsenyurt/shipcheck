import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { maskText, maskValue, runSecrets, scanFiles } from "../src/secrets.js";

const TOKEN = "ghp_EXAMPLEEXAMPLEEXAMPLEEXAMPLEaaaa";
const AWS = "AKIAIOSFODNN7EXAMPLE";

function gitRepo(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "shipcheck-"));
  execFileSync("git", ["init"], { cwd: dir, stdio: "ignore" });
  execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: dir });
  execFileSync("git", ["config", "user.name", "test"], { cwd: dir });
  return dir;
}

function commit(dir: string, name: string, body: string) {
  writeFileSync(path.join(dir, name), body);
  execFileSync("git", ["add", name], { cwd: dir });
  execFileSync("git", ["-c", "commit.gpgsign=false", "commit", "-m", "save"], { cwd: dir, stdio: "ignore" });
}

describe("secrets", () => {
  it("masks the value and does not keep the full token", () => {
    expect(maskValue(TOKEN)).toBe("ghp_...aa");
    expect(maskValue(TOKEN)).not.toContain("EXAMPLEEXAMPLE");
    const masked = maskText(`token ${TOKEN} end`);
    expect(masked).not.toContain(TOKEN);
    expect(masked).toContain("ghp_...aa");
    expect(maskValue("-----BEGIN OPENSSH PRIVATE KEY-----")).toBe("-----BEGIN PRIVATE KEY-----");
  });

  it("reports file and line for a tracked secret and an untracked one", () => {
    const dir = gitRepo();
    commit(dir, "config.js", `const token = "${TOKEN}";\n`);
    writeFileSync(path.join(dir, "extra.env"), `AWS_KEY=${AWS}\n`);
    const result = runSecrets(dir);
    expect(result.status).toBe("fail");
    expect(result.detail).toBe("2 findings");
    expect(result.excerpt).toContain("config.js:1");
    expect(result.excerpt).toContain("github token");
    expect(result.excerpt).toContain("extra.env:1");
    expect(result.excerpt).toContain("aws access key");
    expect(result.excerpt).not.toContain(TOKEN);
    expect(result.excerpt).not.toContain(AWS);
  });

  it("limits --since to files changed since the ref", () => {
    const dir = gitRepo();
    commit(dir, "old.js", `const token = "${TOKEN}";\n`);
    writeFileSync(path.join(dir, "new.js"), `const key = "${AWS}";\n`);
    const result = runSecrets(dir, "HEAD");
    expect(result.status).toBe("fail");
    expect(result.excerpt).toContain("new.js:1");
    expect(result.excerpt).not.toContain("old.js");
    expect(result.detail).toBe("1 finding");
  });

  it("masks a private key block without copying the body", () => {
    const dir = gitRepo();
    const file = path.join(dir, "id_rsa");
    writeFileSync(file, "-----BEGIN OPENSSH PRIVATE KEY-----\nnot-a-real-key-body\n-----END OPENSSH PRIVATE KEY-----\n");
    const findings = scanFiles(dir, [file]);
    expect(findings).toHaveLength(1);
    expect(findings[0].kind).toBe("private key");
    expect(findings[0].line).toBe(1);
    expect(findings[0].masked).toBe("-----BEGIN PRIVATE KEY-----");
    expect(findings[0].masked).not.toContain("not-a-real-key-body");
  });

  it("rejects a bad ref", () => {
    const dir = gitRepo();
    commit(dir, "readme.txt", "hello\n");
    const result = runSecrets(dir, "does-not-exist");
    expect(result.status).toBe("fail");
    expect(result.detail.toLowerCase()).toContain("does-not-exist");
  });
});
