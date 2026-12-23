/** Cache keys, run mode and CLI output for model calls (REQ-LLM). Ported from qa-agent-redteam. */
import { createHash } from "node:crypto";
import { z } from "zod";

/** SHA-256 of the model, system prompt and prompt, length-prefixed so fields can't run together. */
export function cacheKey(input: { model: string; systemPrompt: string; prompt: string }): string {
  const hash = createHash("sha256");
  for (const part of [input.model, input.systemPrompt, input.prompt]) hash.update(`${part.length}:${part}\n`);
  return hash.digest("hex");
}

/** Replay is the default. An API key in the environment is refused (REQ-LLM-001, REQ-LLM-002). */
export function resolveMode(env: Readonly<Record<string, string | undefined>>): "replay" | "live" {
  if (env["ANTHROPIC_API_KEY"]) throw new Error("ANTHROPIC_API_KEY is set. This repo runs on CLAUDE_CODE_OAUTH_TOKEN only; unset the key.");
  const mode = env["CHECKER_MODE"] ?? "replay";
  if (mode !== "replay" && mode !== "live") throw new Error(`CHECKER_MODE must be replay or live, not "${mode}"`);
  return mode;
}

const ResultSchema = z.object({ is_error: z.boolean(), result: z.string() });

/** The answer text from `claude -p --output-format json`. */
export function parseCliResult(stdout: string): string {
  let data: unknown;
  try {
    data = JSON.parse(stdout);
  } catch {
    throw new Error(`Claude Code did not answer: ${stdout.trim().slice(0, 300) || "(no output)"}`);
  }
  const parsed = ResultSchema.safeParse(data);
  if (!parsed.success) throw new Error("Claude Code answered in an unexpected format");
  if (parsed.data.is_error) throw new Error(`Claude Code reported an error: ${parsed.data.result.slice(0, 300)}`);
  return parsed.data.result;
}
