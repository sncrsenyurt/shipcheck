#!/usr/bin/env node
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs, type CliArgs } from "./args.js";
import { detectProject, type Project } from "./detect.js";
import { planChecks, type Plan } from "./plan.js";

const HELP = `shipcheck [path]

List the release checks for a project. Nothing is run yet.

  path               folder to look at (default .)
  --json             print json
  --html <file>      html report path, recorded only
  --only <a,b>       checks to keep
  --skip <a,b>       checks to leave out
  --since <ref>      git ref, recorded only
  --config <file>    config path, recorded only
  --help             show this
  --version          print the version

checks: build, test, lint, typecheck, audit, secrets, repo

a bad command exits 1. a listing exits 0.
`;

export type Io = {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
};

const consoleIo: Io = {
  stdout(text) {
    process.stdout.write(text);
  },
  stderr(text) {
    process.stderr.write(text);
  },
};

export function version(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const raw = readFileSync(path.join(here, "..", "package.json"), "utf8");
  const pkg = JSON.parse(raw) as { version: string };
  return pkg.version;
}

export function run(argv: string[], io: Io = consoleIo): number {
  const parsed = parseArgs(argv);
  if (!parsed.ok) {
    io.stderr(`shipcheck: ${parsed.error}\n`);
    return 1;
  }

  const args = parsed.args;
  if (args.help) {
    io.stdout(HELP);
    return 0;
  }
  if (args.version) {
    io.stdout(`${version()}\n`);
    return 0;
  }

  const root = path.resolve(args.path);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    const problem = existsSync(root) ? "not a directory" : "path not found";
    io.stderr(`shipcheck: ${problem}: ${args.path}\n`);
    return 1;
  }

  if (args.config) {
    const configPath = path.resolve(args.config);
    if (!existsSync(configPath) || !statSync(configPath).isFile()) {
      io.stderr(`shipcheck: config not found: ${args.config}\n`);
      return 1;
    }
  }

  const project = detectProject(root);
  const plan = planChecks(project, args.only, args.skip);
  io.stdout(args.json ? formatJson(project, plan, args) : formatText(project, plan, args));
  return 0;
}

function formatText(project: Project, plan: Plan, args: CliArgs): string {
  const lines: string[] = [];
  lines.push(`path: ${project.root}`);
  lines.push(`project: ${project.kind}`);
  lines.push(`package manager: ${project.packageManager ?? "unknown"}`);
  if (project.detail) lines.push(project.detail);
  if (args.since) lines.push(`since: ${args.since}`);
  if (args.config) lines.push(`config: ${args.config}`);
  if (args.html) lines.push(`html: ${args.html}`);
  lines.push("");
  lines.push("commands:");
  if (project.commands.length === 0) {
    lines.push("  none");
  } else {
    for (const item of project.commands) {
      lines.push(`  ${item.check.padEnd(10)} ${item.command}`);
    }
  }
  lines.push("");
  lines.push("would run:");
  if (plan.run.length === 0) lines.push("  none");
  else {
    for (const check of plan.run) lines.push(`  ${check}`);
  }
  lines.push("");
  lines.push("would skip:");
  if (plan.skip.length === 0) lines.push("  none");
  else {
    for (const item of plan.skip) lines.push(`  ${item.check.padEnd(10)} ${item.reason}`);
  }
  lines.push("");
  return lines.join("\n");
}

function formatJson(project: Project, plan: Plan, args: CliArgs): string {
  const body = {
    path: project.root,
    project: {
      kind: project.kind,
      packageManager: project.packageManager,
      detail: project.detail,
      commands: project.commands,
    },
    options: {
      html: args.html ?? null,
      since: args.since ?? null,
      config: args.config ?? null,
      only: args.only ?? null,
      skip: args.skip ?? null,
    },
    run: plan.run,
    skip: plan.skip,
  };
  return `${JSON.stringify(body, null, 2)}\n`;
}

function invokedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(path.resolve(entry)).href;
}

if (invokedDirectly()) {
  process.exit(run(process.argv.slice(2)));
}
