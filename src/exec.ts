import { spawn } from "node:child_process";

export type CommandRun = {
  command: string;
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  output: string;
  excerpt: string;
};

const OUTPUT_CAP = 2_000_000;

export function runCommand(command: string, cwd: string, timeoutMs: number): Promise<CommandRun> {
  return new Promise((resolve) => {
    const started = Date.now();
    let output = "";
    let settled = false;
    let killed = false;

    const child = spawn(command, {
      cwd,
      shell: true,
      detached: true,
      env: {
        ...process.env,
        npm_config_update_notifier: "false",
        NO_UPDATE_NOTIFIER: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    const take = (chunk: Buffer) => {
      output += chunk.toString("utf8");
      if (output.length > OUTPUT_CAP) output = output.slice(-OUTPUT_CAP);
    };
    child.stdout?.on("data", take);
    child.stderr?.on("data", take);

    const timer = setTimeout(() => {
      killed = true;
      killTree(child.pid);
    }, timeoutMs);

    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const cleaned = output.replace(/\u001b\[[0-9;]*m/g, "").replace(/\r\n/g, "\n");
      resolve({
        command,
        exitCode,
        timedOut: killed,
        durationMs: Date.now() - started,
        output: cleaned,
        excerpt: usefulExcerpt(cleaned),
      });
    };

    child.on("error", () => finish(null));
    child.on("close", (code) => finish(code));
  });
}

function killTree(pid: number | undefined) {
  if (!pid) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // already gone
    }
  }
}

export function usefulExcerpt(raw: string): string {
  const text = raw.replace(/\u001b\[[0-9;]*m/g, "").replace(/\r\n/g, "\n").trim();
  if (!text) return "";
  const kept: string[] = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || noise(trimmed)) continue;
    kept.push(trimmed);
  }
  const signal = kept.filter(signalLine);
  const chosen = signal.length > 0 ? signal : kept;
  let excerpt = chosen.slice(0, 6).join("\n");
  if (excerpt.length > 500) excerpt = excerpt.slice(0, 500);
  return excerpt;
}

function noise(line: string): boolean {
  if (line.startsWith("TAP version")) return true;
  if (line.startsWith("#")) return true;
  if (line.startsWith("at ")) return true;
  if (line.startsWith("Node.js v")) return true;
  if (line === "..." || line === "---") return true;
  if (/^\d+\.\.\d+$/.test(line)) return true;
  if (line.startsWith("duration_ms")) return true;
  if (line.startsWith("type:")) return true;
  if (line.startsWith("failureType:")) return true;
  if (line.startsWith("code:")) return true;
  if (line.startsWith("name:")) return true;
  if (line.startsWith("operator:")) return true;
  if (line.startsWith("stack:")) return true;
  if (line.startsWith("Test.") || line.startsWith("TestContext.") || line.startsWith("startSubtest")) return true;
  if (/^> \S+@\S+/.test(line)) return true;
  if (/^> (node|tsc|npm|npx)\b/.test(line)) return true;
  if (/^~+$/.test(line) || /^\^+$/.test(line)) return true;
  if (/^\d+ \|/.test(line)) return true;
  if (/^\d+ /.test(line) && !line.includes("error")) return true;
  return false;
}

function signalLine(line: string): boolean {
  if (/error TS\d+/.test(line)) return true;
  if (/^Found \d+ error/.test(line)) return true;
  if (/SyntaxError/.test(line)) return true;
  if (/^not ok\b/.test(line)) return true;
  if (/^error:/i.test(line)) return true;
  if (/^expected:/i.test(line)) return true;
  if (/^actual:/i.test(line)) return true;
  if (/^location:/i.test(line)) return true;
  if (/:\d+:\d+/.test(line)) return true;
  return false;
}
