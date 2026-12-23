/** File and process helpers shared by the scripts. */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { MeasurementSchema, type Measurement } from "../src/lib/mutants.ts";
import { parseTargets, type Target } from "../src/lib/targets.ts";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const targetDir = (name: string) => join(ROOT, ".cache", "targets", name);
export const resultsDir = (name: string) => join(ROOT, "results", name);

export async function loadTargets(): Promise<Target[]> {
  return parseTargets(parse(await readFile(join(ROOT, "targets.yaml"), "utf8")));
}

export interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

/** Runs a command without a shell. Target code never sees the Claude token. */
export function run(command: string, args: string[], options: { cwd: string; timeoutMs?: number; env?: NodeJS.ProcessEnv; echo?: boolean; input?: string }): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const env = options.env ?? targetEnv();
    // Its own process group, so a hung test run is stopped with all its workers.
    const child = spawn(command, args, { cwd: options.cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: true });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = options.timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          if (child.pid) process.kill(-child.pid, "SIGKILL");
        }, options.timeoutMs)
      : undefined;
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
      if (options.echo) process.stdout.write(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
      if (options.echo) process.stderr.write(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(options.input ?? "");
  });
}

/** The environment for a target's install and tests: ours, without any secret. */
export function targetEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !/TOKEN|SECRET|PASSWORD|API_KEY/i.test(key)));
}

export async function must(command: string, args: string[], cwd: string, echo = false): Promise<string> {
  const result = await run(command, args, { cwd, echo });
  if (result.code !== 0) throw new Error(`${command} ${args.join(" ")} failed (${result.code}):\n${(result.stderr || result.stdout).slice(-2000)}`);
  return result.stdout;
}

/** The target's checkout, after checking it is at the pinned commit (REQ-TGT-004). */
export async function checkedOut(target: Target): Promise<string> {
  const dir = targetDir(target.name);
  if (!existsSync(join(dir, ".git"))) throw new Error(`${target.name} is not set up. Run npm run target:setup -- ${target.name}`);
  const head = (await must("git", ["rev-parse", "HEAD"], dir)).trim();
  if (head !== target.commit) throw new Error(`${target.name} is at ${head.slice(0, 7)}, not the pinned ${target.commit.slice(0, 7)}. Run npm run target:setup -- ${target.name}`);
  return dir;
}

export async function writeJson(path: string, data: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(data, null, 2)}\n`);
}

export async function readMeasurement(path: string): Promise<Measurement> {
  return MeasurementSchema.parse(JSON.parse(await readFile(path, "utf8")));
}

export function main(work: () => Promise<void>): void {
  work().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
