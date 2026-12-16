import { describe, expect, it } from "vitest";
import { detectProject, type Project } from "../src/detect.js";
import { fixture } from "./paths.js";

function commands(project: Project): Record<string, string> {
  return Object.fromEntries(project.commands.map((item) => [item.check, item.command]));
}

describe("detectProject", () => {
  it("reads an npm project from the lockfile and scripts", () => {
    const project = detectProject(fixture("node-npm"));
    expect(project.kind).toBe("node");
    expect(project.packageManager).toBe("npm");
    expect(project.detail).toBeNull();
    expect(commands(project)).toEqual({
      build: "npm run build",
      test: "npm test",
      lint: "npm run lint",
      typecheck: "npm run typecheck",
    });
  });

  it("reads pnpm and yarn from their lockfiles", () => {
    const pnpm = detectProject(fixture("node-pnpm"));
    const yarn = detectProject(fixture("node-yarn"));
    expect(pnpm.packageManager).toBe("pnpm");
    expect(commands(pnpm)).toEqual({ test: "pnpm test" });
    expect(yarn.packageManager).toBe("yarn");
    expect(commands(yarn)).toEqual({
      build: "yarn run build",
      typecheck: "yarn run type-check",
    });
  });

  it("lets packageManager beat a different lockfile", () => {
    const project = detectProject(fixture("node-pm-field"));
    expect(project.packageManager).toBe("pnpm");
    expect(commands(project)).toEqual({ typecheck: "pnpm run type:check" });
  });

  it("prefers a pnpm lockfile over yarn when both exist", () => {
    const project = detectProject(fixture("node-locks"));
    expect(project.packageManager).toBe("pnpm");
    expect(commands(project).test).toBe("pnpm test");
  });

  it("assumes npm when a package.json has no lockfile", () => {
    const project = detectProject(fixture("node-nolock"));
    expect(project.packageManager).toBe("npm");
    expect(project.detail).toBe("no lockfile");
    expect(commands(project)).toEqual({ build: "npm run build" });
  });

  it("ignores a blank script", () => {
    const project = detectProject(fixture("node-blank"));
    expect(commands(project)).toEqual({ build: "npm run build" });
  });

  it("reports a package.json that is not json", () => {
    const project = detectProject(fixture("node-badjson"));
    expect(project.kind).toBe("node");
    expect(project.packageManager).toBeNull();
    expect(project.commands).toEqual([]);
    expect(project.detail).toBe("package.json could not be parsed");
  });

  it("reads poetry, pip, and uv projects", () => {
    const poetry = detectProject(fixture("python-poetry"));
    const pip = detectProject(fixture("python-requirements"));
    const uv = detectProject(fixture("python-uv"));
    expect(poetry.kind).toBe("python");
    expect(poetry.packageManager).toBe("poetry");
    expect(commands(poetry)).toEqual({
      build: "python -m build",
      test: "pytest",
      lint: "ruff check .",
      typecheck: "mypy .",
    });
    expect(pip.packageManager).toBe("pip");
    expect(commands(pip)).toEqual({
      test: "pytest",
      lint: "flake8",
    });
    expect(uv.packageManager).toBe("uv");
    expect(commands(uv)).toEqual({ typecheck: "pyright" });
  });

  it("notices flake8 and pyright from config files", () => {
    const project = detectProject(fixture("python-flake8"));
    expect(project.packageManager).toBe("pip");
    expect(commands(project)).toEqual({
      lint: "flake8",
      typecheck: "pyright",
    });
  });

  it("keeps poetry when a requirements file is also present", () => {
    const project = detectProject(fixture("python-poetry"));
    expect(project.packageManager).toBe("poetry");
    expect(project.detail).toBeNull();
  });

  it("lists go build and test, and lint only with a golangci config", () => {
    const plain = detectProject(fixture("go-app"));
    const linted = detectProject(fixture("go-lint"));
    expect(plain.kind).toBe("go");
    expect(plain.packageManager).toBe("go");
    expect(commands(plain)).toEqual({
      build: "go build ./...",
      test: "go test ./...",
    });
    expect(commands(linted).lint).toBe("golangci-lint run");
  });

  it("prefers node and names the other project files", () => {
    const project = detectProject(fixture("mixed"));
    expect(project.kind).toBe("node");
    expect(project.packageManager).toBe("npm");
    expect(project.detail).toBe("also found requirements.txt, go.mod");
    expect(commands(project).test).toBe("npm test");
  });

  it("names go.mod when a python project also has one", () => {
    const project = detectProject(fixture("python-go"));
    expect(project.kind).toBe("python");
    expect(project.detail).toBe("also found go.mod");
  });

  it("says when the folder is not a known project", () => {
    const project = detectProject(fixture("unknown"));
    expect(project.kind).toBe("unknown");
    expect(project.packageManager).toBeNull();
    expect(project.commands).toEqual([]);
    expect(project.detail).toBe("no package.json, pyproject.toml, requirements.txt, or go.mod");
  });
});
