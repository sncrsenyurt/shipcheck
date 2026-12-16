import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { hintFor } from "./hints.js";
import type { CheckResult } from "./result.js";

export type Finding = {
  file: string;
  line: number;
  kind: string;
  masked: string;
};

const RULES: { kind: string; source: string; flags: string }[] = [
  { kind: "private key", source: "-----BEGIN (?:RSA |OPENSSH |EC |DSA |PGP )?PRIVATE KEY-----", flags: "" },
  { kind: "aws access key", source: "\\bAKIA[0-9A-Z]{16}\\b", flags: "" },
  { kind: "github token", source: "\\bghp_[A-Za-z0-9]{20,}\\b", flags: "" },
  { kind: "github token", source: "\\bgithub_pat_[A-Za-z0-9_]{20,}\\b", flags: "" },
  { kind: "slack token", source: "\\bxox[baprs]-[A-Za-z0-9-]{10,}", flags: "" },
  { kind: "npm token", source: "\\bnpm_[A-Za-z0-9]{36,}\\b", flags: "" },
  {
    kind: "credential",
    source: "(?:api[_-]?key|secret|token|password)\\s*[:=]\\s*['\"][^'\"\\s]{8,}['\"]",
    flags: "i",
  },
];

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "vendor", "coverage"]);
const MAX_BYTES = 500_000;
const MAX_FINDINGS = 40;

export function maskValue(value: string): string {
  const compact = value.replace(/\s+/g, " ").trim();
  if (compact.includes("PRIVATE KEY")) return "-----BEGIN PRIVATE KEY-----";
  if (compact.length <= 8) return `${compact.slice(0, 2)}...`;
  return `${compact.slice(0, 4)}...${compact.slice(-2)}`;
}

export function maskText(text: string): string {
  let out = text;
  for (const rule of RULES) {
    const re = new RegExp(rule.source, rule.flags.includes("g") ? rule.flags : `${rule.flags}g`);
    out = out.replace(re, (match) => maskValue(match));
  }
  return out;
}

export function listProjectFiles(root: string, since?: string): { files: string[]; error: string | null } {
  if (!insideGit(root)) {
    if (since) return { files: [], error: `not a git repo, cannot use --since ${since}` };
    return { files: walk(root), error: null };
  }
  if (since) {
    const diff = git(root, ["diff", "--name-only", "--relative", since, "--", "."]);
    if (!diff.ok) return { files: [], error: diff.err || `bad ref ${since}` };
    const extra = git(root, ["ls-files", "--others", "--exclude-standard", "--", "."]);
    return { files: existingFiles(root, [...lines(diff.out), ...lines(extra.out)]), error: null };
  }
  const tracked = git(root, ["ls-files", "--", "."]);
  if (!tracked.ok) return { files: walk(root), error: null };
  const extra = git(root, ["ls-files", "--others", "--exclude-standard", "--", "."]);
  return { files: existingFiles(root, [...lines(tracked.out), ...lines(extra.out)]), error: null };
}

export function scanFiles(root: string, files: string[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of files) {
    if (findings.length >= MAX_FINDINGS) break;
    let buf: Buffer;
    try {
      const info = statSync(file);
      if (!info.isFile() || info.size > MAX_BYTES) continue;
      buf = readFileSync(file);
    } catch {
      continue;
    }
    if (buf.subarray(0, 8000).includes(0)) continue;
    const rel = path.relative(root, file);
    const body = buf.toString("utf8").split("\n");
    for (let i = 0; i < body.length; i++) {
      if (findings.length >= MAX_FINDINGS) break;
      const found = matchLine(body[i]);
      if (!found) continue;
      findings.push({ file: rel, line: i + 1, kind: found.kind, masked: maskValue(found.value) });
    }
  }
  return findings;
}

export function runSecrets(root: string, since?: string): CheckResult {
  const started = Date.now();
  const listed = listProjectFiles(root, since);
  if (listed.error) {
    return {
      check: "secrets",
      status: "fail",
      durationMs: Date.now() - started,
      exitCode: 1,
      command: "shipcheck --only secrets",
      excerpt: listed.error,
      hint: null,
      detail: listed.error,
    };
  }
  const findings = scanFiles(root, listed.files);
  const durationMs = Date.now() - started;
  if (findings.length === 0) {
    return {
      check: "secrets",
      status: "pass",
      durationMs,
      exitCode: 0,
      command: "shipcheck --only secrets",
      excerpt: "",
      hint: null,
      detail: "",
    };
  }
  return {
    check: "secrets",
    status: "fail",
    durationMs,
    exitCode: 1,
    command: "shipcheck --only secrets",
    excerpt: findings.map((item) => `${item.file}:${item.line}  ${item.kind}  ${item.masked}`).join("\n"),
    hint: hintFor("secrets", false),
    detail: findings.length === 1 ? "1 finding" : `${findings.length} findings`,
  };
}

function matchLine(line: string): { kind: string; value: string } | null {
  for (const rule of RULES) {
    const re = new RegExp(rule.source, rule.flags);
    const match = re.exec(line);
    if (!match) continue;
    return { kind: rule.kind, value: match[0] };
  }
  return null;
}

function insideGit(root: string): boolean {
  const result = git(root, ["rev-parse", "--is-inside-work-tree"]);
  return result.ok && result.out.trim() === "true";
}

function git(cwd: string, args: string[]): { ok: boolean; out: string; err: string } {
  try {
    const out = execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ok: true, out, err: "" };
  } catch (error) {
    const failed = error as { stderr?: string | Buffer; stdout?: string | Buffer };
    const err = Buffer.isBuffer(failed.stderr) ? failed.stderr.toString("utf8") : failed.stderr || "";
    const out = Buffer.isBuffer(failed.stdout) ? failed.stdout.toString("utf8") : failed.stdout || "";
    return { ok: false, out, err: err.trim() };
  }
}

function lines(text: string): string[] {
  return text.split("\n").map((line) => line.trim()).filter((line) => line.length > 0);
}

function existingFiles(root: string, names: string[]): string[] {
  const seen = new Set<string>();
  const files: string[] = [];
  for (const name of names) {
    if (name.startsWith("../") || path.isAbsolute(name)) continue;
    const full = path.resolve(root, name);
    if (seen.has(full)) continue;
    seen.add(full);
    if (!pathInside(root, full)) continue;
    try {
      if (statSync(full).isFile()) files.push(full);
    } catch {
      // deleted in the working tree
    }
  }
  return files;
}

function pathInside(root: string, file: string): boolean {
  const rel = path.relative(root, file);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function walk(dir: string): string[] {
  const files: string[] = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}
