import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type ProjectKind = "node" | "python" | "go" | "unknown";

export type PackageManager = "npm" | "pnpm" | "yarn" | "pip" | "poetry" | "uv" | "go";

export type CommandCheck = "build" | "test" | "lint" | "typecheck";

export type ProjectCommand = {
  check: CommandCheck;
  command: string;
};

export type Project = {
  kind: ProjectKind;
  root: string;
  packageManager: PackageManager | null;
  commands: ProjectCommand[];
  detail: string | null;
};

type NodeManifest = {
  scripts?: Record<string, unknown>;
  packageManager?: unknown;
};

export function detectProject(dir: string): Project {
  const root = path.resolve(dir);
  if (exists(root, "package.json")) return detectNode(root);
  if (exists(root, "pyproject.toml") || exists(root, "requirements.txt")) return detectPython(root);
  if (exists(root, "go.mod")) return detectGo(root);
  return {
    kind: "unknown",
    root,
    packageManager: null,
    commands: [],
    detail: "no package.json, pyproject.toml, requirements.txt, or go.mod",
  };
}

function detectNode(root: string): Project {
  const raw = readText(root, "package.json");
  let manifest: NodeManifest | null = null;
  let broken = false;
  if (raw === null) broken = true;
  else {
    try {
      const parsed: unknown = JSON.parse(raw.replace(/^\uFEFF/, ""));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) broken = true;
      else manifest = parsed as NodeManifest;
    } catch {
      broken = true;
    }
  }

  const fromFiles = nodeManager(root, manifest?.packageManager);
  let packageManager = fromFiles;
  let note: string | null = null;
  if (broken) {
    packageManager = fromFiles;
    note = raw === null ? "package.json could not be read" : "package.json could not be parsed";
  } else if (!fromFiles) {
    packageManager = "npm";
    note = "no lockfile";
  }

  const scripts = manifest?.scripts ?? {};
  const commands: ProjectCommand[] = [];
  const pm = packageManager ?? "npm";
  if (!broken && scriptValue(scripts.build)) commands.push({ check: "build", command: `${pm} run build` });
  if (!broken && scriptValue(scripts.test)) commands.push({ check: "test", command: `${pm} test` });
  if (!broken && scriptValue(scripts.lint)) commands.push({ check: "lint", command: `${pm} run lint` });
  const typeName = ["typecheck", "type-check", "type:check"].find((name) => scriptValue(scripts[name]));
  if (!broken && typeName) commands.push({ check: "typecheck", command: `${pm} run ${typeName}` });

  return {
    kind: "node",
    root,
    packageManager,
    commands,
    detail: joinDetail([note, alsoFound(root, "node")]),
  };
}

function nodeManager(root: string, field: unknown): PackageManager | null {
  if (typeof field === "string") {
    const name = field.trim().split("@")[0];
    if (name === "npm" || name === "pnpm" || name === "yarn") return name;
  }
  if (exists(root, "pnpm-lock.yaml")) return "pnpm";
  if (exists(root, "yarn.lock")) return "yarn";
  if (exists(root, "package-lock.json") || exists(root, "npm-shrinkwrap.json")) return "npm";
  return null;
}

function detectPython(root: string): Project {
  const pyproject = readText(root, "pyproject.toml") ?? "";
  const requirements = readText(root, "requirements.txt") ?? "";
  const blob = `${pyproject}\n${requirements}`;

  let packageManager: PackageManager = "pip";
  if (exists(root, "uv.lock") || section(pyproject, "tool.uv")) packageManager = "uv";
  else if (exists(root, "poetry.lock") || section(pyproject, "tool.poetry")) packageManager = "poetry";

  const commands: ProjectCommand[] = [];
  if (section(pyproject, "build-system")) commands.push({ check: "build", command: "python -m build" });
  if (section(pyproject, "tool.pytest") || listed(blob, "pytest") || exists(root, "pytest.ini")) {
    commands.push({ check: "test", command: "pytest" });
  }
  if (section(pyproject, "tool.ruff") || listed(blob, "ruff")) {
    commands.push({ check: "lint", command: "ruff check ." });
  } else if (section(pyproject, "tool.flake8") || listed(blob, "flake8") || exists(root, ".flake8")) {
    commands.push({ check: "lint", command: "flake8" });
  }
  if (section(pyproject, "tool.mypy") || listed(blob, "mypy")) {
    commands.push({ check: "typecheck", command: "mypy ." });
  } else if (section(pyproject, "tool.pyright") || listed(blob, "pyright") || exists(root, "pyrightconfig.json")) {
    commands.push({ check: "typecheck", command: "pyright" });
  }

  return {
    kind: "python",
    root,
    packageManager,
    commands,
    detail: alsoFound(root, "python"),
  };
}

function detectGo(root: string): Project {
  const commands: ProjectCommand[] = [
    { check: "build", command: "go build ./..." },
    { check: "test", command: "go test ./..." },
  ];
  if (exists(root, ".golangci.yml") || exists(root, ".golangci.yaml")) {
    commands.push({ check: "lint", command: "golangci-lint run" });
  }
  return {
    kind: "go",
    root,
    packageManager: "go",
    commands,
    detail: alsoFound(root, "go"),
  };
}

function scriptValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function listed(text: string, name: string): boolean {
  const line = new RegExp(`(^|\\n)\\s*(?:["']${name}["']|${name})\\s*(?:[=<>!~\\[]|$)`, "i");
  const quoted = new RegExp(`["']${name}(?:\\[[^\\]]*\\])?\\s*(?:[=<>!~,]|["'])`, "i");
  return line.test(text) || quoted.test(text);
}

function section(text: string, name: string): boolean {
  const prefix = `[${name}`;
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith(prefix)) continue;
    const next = trimmed[prefix.length];
    if (next === "]" || next === ".") return true;
  }
  return false;
}

function alsoFound(root: string, kind: ProjectKind): string | null {
  const names: string[] = [];
  if (kind !== "node" && exists(root, "package.json")) names.push("package.json");
  if (kind !== "python" && exists(root, "pyproject.toml")) names.push("pyproject.toml");
  if (kind !== "python" && exists(root, "requirements.txt")) names.push("requirements.txt");
  if (kind !== "go" && exists(root, "go.mod")) names.push("go.mod");
  if (names.length === 0) return null;
  return `also found ${names.join(", ")}`;
}

function joinDetail(parts: Array<string | null>): string | null {
  const kept: string[] = [];
  for (const part of parts) {
    if (part) kept.push(part);
  }
  if (kept.length === 0) return null;
  return kept.join("; ");
}

function exists(root: string, name: string): boolean {
  return existsSync(path.join(root, name));
}

function readText(root: string, name: string): string | null {
  if (!exists(root, name)) return null;
  try {
    return readFileSync(path.join(root, name), "utf8").replace(/\r\n/g, "\n");
  } catch {
    return null;
  }
}
