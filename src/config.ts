import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Severity } from "./audit.js";
import { isCheckName, type CheckName } from "./checks.js";

export type ShipConfig = {
  only: CheckName[] | null;
  skip: CheckName[];
  warn: CheckName[];
  timeoutSec: number;
  timeouts: Partial<Record<CheckName, number>>;
  auditFailOn: Severity;
};

const SEVERITIES = new Set(["low", "moderate", "high", "critical"]);

export function defaultConfig(): ShipConfig {
  return {
    only: null,
    skip: [],
    warn: [],
    timeoutSec: 120,
    timeouts: {},
    auditFailOn: "moderate",
  };
}

export function parseConfig(raw: string): { ok: true; config: ShipConfig } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: "config is not valid json" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, error: "config must be an object" };
  }
  const obj = data as Record<string, unknown>;
  const config = defaultConfig();

  if (obj.only !== undefined) {
    const only = readChecks(obj.only, "only");
    if (typeof only === "string") return { ok: false, error: only };
    config.only = only;
  }
  if (obj.skip !== undefined) {
    const skip = readChecks(obj.skip, "skip");
    if (typeof skip === "string") return { ok: false, error: skip };
    config.skip = skip;
  }
  if (obj.warn !== undefined) {
    const warn = readChecks(obj.warn, "warn");
    if (typeof warn === "string") return { ok: false, error: warn };
    config.warn = warn;
  }
  if (obj.timeoutSec !== undefined) {
    if (typeof obj.timeoutSec !== "number" || !(obj.timeoutSec > 0)) {
      return { ok: false, error: "timeoutSec must be a positive number" };
    }
    config.timeoutSec = obj.timeoutSec;
  }
  if (obj.timeouts !== undefined) {
    const timeouts = readTimeouts(obj.timeouts);
    if (typeof timeouts === "string") return { ok: false, error: timeouts };
    config.timeouts = timeouts;
  }
  if (obj.audit !== undefined) {
    if (!obj.audit || typeof obj.audit !== "object" || Array.isArray(obj.audit)) {
      return { ok: false, error: "audit must be an object" };
    }
    const failOn = (obj.audit as { failOn?: unknown }).failOn;
    if (failOn !== undefined) {
      if (typeof failOn !== "string" || !SEVERITIES.has(failOn)) {
        return { ok: false, error: "audit.failOn must be low, moderate, high, or critical" };
      }
      config.auditFailOn = failOn as Severity;
    }
  }
  return { ok: true, config };
}

export function loadConfigFile(file: string): { ok: true; config: ShipConfig } | { ok: false; error: string } {
  let raw: string;
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    return { ok: false, error: `config not found: ${file}` };
  }
  const parsed = parseConfig(raw);
  if (!parsed.ok) return { ok: false, error: `${parsed.error} (${file})` };
  return parsed;
}

export function configForProject(
  root: string,
  explicit?: string,
): { ok: true; config: ShipConfig; file: string | null } | { ok: false; error: string } {
  if (explicit) {
    const loaded = loadConfigFile(explicit);
    if (!loaded.ok) return loaded;
    return { ok: true, config: loaded.config, file: explicit };
  }
  const found = path.join(root, "shipcheck.config.json");
  if (!existsSync(found)) return { ok: true, config: defaultConfig(), file: null };
  const loaded = loadConfigFile(found);
  if (!loaded.ok) return loaded;
  return { ok: true, config: loaded.config, file: found };
}

export function timeoutMs(config: ShipConfig, check: CheckName): number {
  const seconds = config.timeouts[check] ?? config.timeoutSec;
  return Math.round(seconds * 1000);
}

function readChecks(value: unknown, label: string): CheckName[] | string {
  if (!Array.isArray(value)) return `${label} must be a list`;
  const out: CheckName[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !isCheckName(item)) return `unknown check: ${String(item)}`;
    out.push(item);
  }
  return out;
}

function readTimeouts(value: unknown): Partial<Record<CheckName, number>> | string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "timeouts must be an object";
  const out: Partial<Record<CheckName, number>> = {};
  for (const [key, seconds] of Object.entries(value)) {
    if (!isCheckName(key)) return `unknown check: ${key}`;
    if (typeof seconds !== "number" || !(seconds > 0)) return `timeouts.${key} must be a positive number`;
    out[key] = seconds;
  }
  return out;
}
