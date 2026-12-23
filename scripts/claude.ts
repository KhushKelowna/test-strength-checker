/** Asks Claude through the Claude Code CLI, or replays the recorded answer from cache/llm/ (REQ-LLM). */
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { cacheKey, parseCliResult, resolveMode } from "../src/lib/llm.ts";
import { ROOT, run } from "./io.ts";

const CACHE_DIR = process.env["CHECKER_CACHE_DIR"] ?? join(ROOT, "cache", "llm");
const CachedSchema = z.object({ key: z.string(), model: z.string(), createdAt: z.string(), text: z.string() });

export async function ask(input: { model: string; systemPrompt: string; prompt: string }): Promise<string> {
  const key = cacheKey(input);
  const file = join(CACHE_DIR, `${key}.json`);
  const mode = resolveMode(process.env);
  const recorded = await readFile(file, "utf8").catch(() => null);
  if (recorded !== null) return CachedSchema.parse(JSON.parse(recorded)).text;
  if (mode === "replay") throw new Error(`No recorded answer (${key.slice(0, 12)}). The prompt or the code changed: label the pull request "strengthen-live" to ask Claude.`);

  // An empty folder and no tools: Claude sees only the prompt.
  const cwd = await mkdtemp(join(tmpdir(), "strength-"));
  try {
    const args = ["-p", "--output-format", "json", "--model", input.model, "--system-prompt", input.systemPrompt, "--tools", "", "--strict-mcp-config", "--no-session-persistence"];
    const result = await run(process.env["CLAUDE_BIN"] ?? "claude", args, { cwd, env: process.env, input: input.prompt, timeoutMs: 900_000 });
    if (result.timedOut) throw new Error("Claude did not answer within 15 minutes");
    if (result.code !== 0 && !result.stdout.trim()) throw new Error(`Claude Code failed: ${result.stderr.trim().slice(0, 300)}`);
    const text = parseCliResult(result.stdout);
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(file, `${JSON.stringify({ key, model: input.model, createdAt: new Date().toISOString(), text }, null, 2)}\n`);
    return text;
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
