#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "./args.js";
import { formatHtml, formatJson, formatText } from "./format.js";
import { runProject } from "./run-all.js";

const HELP = `shipcheck [path]

Run the release checks and say whether the project is ready.

  path               folder to look at (default .)
  --json             print a json record
  --html <file>      write an html report
  --only <a,b>       checks to keep
  --skip <a,b>       checks to leave out
  --since <ref>      limit the secret scan to changes since ref
  --config <file>    config file (default: shipcheck.config.json when present)
  --help             show this
  --version          print the version

checks: build, test, lint, typecheck, audit, secrets, repo

exit 0 is ready, including ready with warnings. exit 2 is not ready. exit 1 is a bad command.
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

export async function run(argv: string[], io: Io = consoleIo): Promise<number> {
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

  const ran = await runProject(root, {
    only: args.only,
    skip: args.skip,
    since: args.since,
    config: args.config ? path.resolve(args.config) : undefined,
  });
  if (!ran.ok) {
    io.stderr(`shipcheck: ${ran.error}\n`);
    return 1;
  }

  if (args.html) {
    const file = path.resolve(args.html);
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, formatHtml(ran.report));
    } catch {
      io.stderr(`shipcheck: could not write ${args.html}\n`);
      return 1;
    }
  }

  io.stdout(args.json ? formatJson(ran.report) : formatText(ran.report));
  return ran.report.code;
}

function invokedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(path.resolve(entry)).href;
}

if (invokedDirectly()) {
  run(process.argv.slice(2)).then((code) => {
    process.exit(code);
  });
}
