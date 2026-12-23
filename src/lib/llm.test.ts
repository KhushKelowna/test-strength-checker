import { describe, expect, it } from "vitest";
import { cacheKey, parseCliResult, resolveMode } from "./llm.ts";

describe("cacheKey", () => {
  it("REQ-LLM-002: changes with every part, and parts cannot run together", () => {
    const key = cacheKey({ model: "m", systemPrompt: "ab", prompt: "c" });
    expect(cacheKey({ model: "m", systemPrompt: "ab", prompt: "c" })).toBe(key);
    expect(cacheKey({ model: "m", systemPrompt: "a", prompt: "bc" })).not.toBe(key);
  });
});

describe("resolveMode", () => {
  it("REQ-LLM-001: refuses an API key", () => expect(() => resolveMode({ ANTHROPIC_API_KEY: "x" })).toThrow(/unset the key/));
  it("REQ-LLM-002: replays unless told to go live", () => {
    expect(resolveMode({})).toBe("replay");
    expect(resolveMode({ CHECKER_MODE: "live" })).toBe("live");
    expect(() => resolveMode({ CHECKER_MODE: "yes" })).toThrow(/replay or live/);
  });
});

describe("parseCliResult", () => {
  it("returns the answer and explains failures", () => {
    expect(parseCliResult(JSON.stringify({ is_error: false, result: "hi", cost: 1 }))).toBe("hi");
    expect(() => parseCliResult(JSON.stringify({ is_error: true, result: "limit reached" }))).toThrow(/limit reached/);
    expect(() => parseCliResult("Not logged in")).toThrow(/Not logged in/);
    expect(() => parseCliResult("{}")).toThrow(/unexpected format/);
  });
});
