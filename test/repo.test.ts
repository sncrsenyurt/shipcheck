import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runRepo } from "../src/repo.js";

function emptyDir(): string {
  return mkdtempSync(path.join(tmpdir(), "shipcheck-repo-"));
}

describe("runRepo", () => {
  it("fails when the readme or license is missing", () => {
    const dir = emptyDir();
    writeFileSync(path.join(dir, "README.md"), "hi\n");
    const result = runRepo(dir);
    expect(result.status).toBe("fail");
    expect(result.detail).toBe("missing LICENSE");
    expect(result.hint).toContain("missing");
  });

  it("passes when both files exist", () => {
    const dir = emptyDir();
    writeFileSync(path.join(dir, "README.md"), "hi\n");
    writeFileSync(path.join(dir, "LICENSE"), "MIT\n");
    expect(runRepo(dir).status).toBe("pass");
  });
});
