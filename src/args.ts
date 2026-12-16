import { isCheckName, type CheckName } from "./checks.js";

export type CliArgs = {
  path: string;
  json: boolean;
  html?: string;
  only?: CheckName[];
  skip?: CheckName[];
  since?: string;
  config?: string;
  help: boolean;
  version: boolean;
};

export type Parsed =
  | { ok: true; args: CliArgs }
  | { ok: false; error: string };

const VALUE_FLAGS = ["--html", "--only", "--skip", "--since", "--config"] as const;

export function parseArgs(argv: string[]): Parsed {
  const args: CliArgs = {
    path: ".",
    json: false,
    help: false,
    version: false,
  };
  const positionals: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--") {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (!token.startsWith("-") || token === "-") {
      positionals.push(token);
      continue;
    }

    const eq = token.indexOf("=");
    const name = eq === -1 ? token : token.slice(0, eq);
    const inline = eq === -1 ? undefined : token.slice(eq + 1);

    if (name === "--help" || name === "--version" || name === "--json") {
      if (inline !== undefined) return fail(`${name} does not take a value`);
      if (name === "--help") args.help = true;
      else if (name === "--version") args.version = true;
      else args.json = true;
      continue;
    }

    if ((VALUE_FLAGS as readonly string[]).includes(name)) {
      let value = inline;
      if (value === undefined) {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("-")) return fail(`${name} needs a value`);
        value = next;
        i++;
      }
      if (value === "") return fail(`${name} needs a value`);

      if (name === "--html") args.html = value;
      else if (name === "--since") args.since = value;
      else if (name === "--config") args.config = value;
      else {
        const key = name === "--only" ? "only" : "skip";
        const parsed = parseCheckList(name, value);
        if (typeof parsed === "string") return fail(parsed);
        args[key] = dedupe([...(args[key] ?? []), ...parsed]);
      }
      continue;
    }

    return fail(`unknown flag: ${name}`);
  }

  if (positionals.length > 1) return fail("only one path expected");
  if (positionals.length === 1) args.path = positionals[0];
  return { ok: true, args };
}

function parseCheckList(flag: string, value: string): CheckName[] | string {
  const parts = value.split(",").map((part) => part.trim()).filter((part) => part.length > 0);
  if (parts.length === 0) return `${flag} needs a value`;
  const checks: CheckName[] = [];
  for (const part of parts) {
    if (!isCheckName(part)) return `unknown check: ${part}`;
    checks.push(part);
  }
  return checks;
}

function dedupe(checks: CheckName[]): CheckName[] {
  const seen = new Set<CheckName>();
  const out: CheckName[] = [];
  for (const check of checks) {
    if (seen.has(check)) continue;
    seen.add(check);
    out.push(check);
  }
  return out;
}

function fail(error: string): Parsed {
  return { ok: false, error };
}
