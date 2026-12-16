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
        excerpt: tail(cleaned),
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

function tail(raw: string): string {
  const text = raw.trim();
  if (!text) return "";
  const lines = text.split("\n").slice(-24);
  let excerpt = lines.join("\n");
  if (excerpt.length > 1200) excerpt = excerpt.slice(-1200);
  return excerpt;
}
